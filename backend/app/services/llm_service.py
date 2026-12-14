"""
Optional AI explanation layer with Pydantic validation and usage logging.

IMPORTANT (per design): the LLM never calculates the quality score or
defect risk — those come from the deterministic engine and the ML risk
model. The LLM only explains findings that were already computed, in
plain language. Output is validated against a strict Pydantic schema and
checked against actual computed findings/lines. Invalid output or provider
failures trigger the deterministic fallback — the app never crashes or
blocks on the LLM.
"""
import json
import os
import re
import time
from typing import Any, Dict, List, Optional

import httpx
from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

import app.config as app_config
from app.services.llm_usage_service import (
    calculate_cost_usd,
    extract_token_usage,
    record_llm_usage,
)

REQUEST_TIMEOUT_SECONDS = 8
_LINE_MENTION_RE = re.compile(r"\blines?\s+(\d+)\b", re.IGNORECASE)


class LLMExplanationPayload(BaseModel):
    """Structured schema enforced on LLM explanation responses."""

    explanation: str = Field(min_length=10, max_length=2500)
    referenced_findings: List[str] = Field(default_factory=list)

    @field_validator("explanation")
    @classmethod
    def ensure_non_empty_explanation(cls, v: str) -> str:
        cleaned = (v or "").strip()
        if not cleaned:
            raise ValueError("LLM explanation must be non-empty")
        return cleaned


def _deterministic_explanation(
    quality_score: float,
    risk_level: str,
    smells: List[Dict[str, Any]],
    security_findings: List[Dict[str, Any]],
) -> str:
    top_issues = []
    for f in security_findings[:2]:
        top_issues.append(f["issue"])
    for s in smells[:3]:
        top_issues.append(s["title"])

    if not top_issues:
        return (
            f"This code scored {quality_score}/100 with {risk_level} predicted defect risk. "
            "No significant code smells or security patterns were detected."
        )

    issues_text = "; ".join(top_issues[:4])
    return (
        f"This code scored {quality_score}/100 with {risk_level} predicted defect risk, "
        f"mainly due to: {issues_text}. Addressing the highest-severity items first "
        "will have the largest impact on both quality and predicted risk."
    )


def _strip_json_fences(raw_text: str) -> str:
    text = raw_text.strip()
    if text.startswith("```"):
        lines = text.splitlines()
        if len(lines) >= 3 and lines[-1].strip().startswith("```"):
            return "\n".join(lines[1:-1]).strip()
    return text


def validate_llm_response(
    raw_content: str,
    smells: List[Dict[str, Any]],
    security_findings: List[Dict[str, Any]],
) -> LLMExplanationPayload:
    """
    Validate raw LLM JSON output against LLMExplanationPayload and ensure
    it does not invent line numbers or nonexistent findings.
    """
    if not raw_content or not raw_content.strip():
        raise ValueError("Empty LLM response content")

    cleaned = _strip_json_fences(raw_content)
    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as exc:
        raise ValueError(f"LLM response is not valid JSON: {exc}") from exc

    payload = LLMExplanationPayload.model_validate(parsed)

    # Verify no invented line numbers appear in explanation text
    known_lines = {
        int(item["line"])
        for item in (smells + security_findings)
        if item.get("line") is not None
    }
    mentioned_lines = {int(match) for match in _LINE_MENTION_RE.findall(payload.explanation)}
    invented_lines = mentioned_lines - known_lines
    if invented_lines:
        raise ValueError(f"LLM invented line number(s): {sorted(invented_lines)}")

    # Verify any explicitly referenced findings match known smell titles or security issues
    known_titles = [
        str(item.get("title", "")).strip().lower()
        for item in smells
        if item.get("title")
    ] + [
        str(item.get("issue", "")).strip().lower()
        for item in security_findings
        if item.get("issue")
    ]
    for ref in payload.referenced_findings:
        ref_norm = (ref or "").strip().lower()
        if not ref_norm:
            continue
        if not known_titles or not any(
            ref_norm == kt or ref_norm in kt or kt in ref_norm for kt in known_titles
        ):
            raise ValueError(f"LLM referenced unknown finding: {ref}")

    return payload


def _resolve_provider_config() -> tuple[str, str, str, str]:
    api_key = os.getenv("OPENAI_API_KEY", app_config.OPENAI_API_KEY)
    base_url = os.getenv("OPENAI_BASE_URL", app_config.OPENAI_BASE_URL).rstrip("/")
    model = os.getenv("OPENAI_MODEL", app_config.OPENAI_MODEL)
    provider = os.getenv("LLM_PROVIDER", app_config.LLM_PROVIDER)
    if provider == "openai-compatible" and "groq.com" in base_url.lower():
        provider = "groq"
    return provider, api_key, base_url, model


def generate_explanation(
    quality_score: float,
    risk_level: str,
    metrics: Dict[str, Any],
    smells: List[Dict[str, Any]],
    security_findings: List[Dict[str, Any]],
    *,
    user_id: Optional[str] = None,
    analysis_id: Optional[str] = None,
    db: Optional[Session] = None,
) -> Dict[str, Any]:
    """
    Returns {"text": str, "source": "llm" | "deterministic"}.
    Never raises — always returns something usable and logs usage when db is provided.
    """
    fallback_text = _deterministic_explanation(quality_score, risk_level, smells, security_findings)
    provider, api_key, base_url, model = _resolve_provider_config()

    if not api_key:
        record_llm_usage(
            db,
            user_id=user_id,
            analysis_id=analysis_id,
            provider=provider,
            model_name=model,
            input_tokens=None,
            output_tokens=None,
            total_tokens=None,
            token_usage_available=False,
            response_time_ms=None,
            estimated_cost_usd=None,
            pricing_available=False,
            request_status="FALLBACK_NO_API_KEY",
            error_details="OPENAI_API_KEY not configured",
        )
        return {"text": fallback_text, "source": "deterministic"}

    findings_summary = {
        "quality_score": quality_score,
        "risk_level": risk_level,
        "metrics_summary": {
            "loc": metrics.get("loc"),
            "avg_complexity": metrics.get("avg_complexity"),
            "max_complexity": metrics.get("max_complexity"),
            "max_nesting_depth": metrics.get("max_nesting_depth"),
        },
        "top_smells": [
            {"title": s["title"], "severity": s["severity"], "line": s.get("line")}
            for s in smells[:5]
        ],
        "top_security_findings": [
            {"issue": f["issue"], "severity": f["severity"], "line": f.get("line")}
            for f in security_findings[:5]
        ],
    }

    system_prompt = (
        "You are a senior code reviewer. You are given ALREADY-COMPUTED findings "
        "(metrics, code smells, security patterns) for Python code. "
        "Respond ONLY with a valid JSON object matching: "
        '{"explanation": "<2-4 short plain-language sentences>", "referenced_findings": ["<exact title or issue>"]}. '
        "Explain WHY the code received this quality score and risk level using ONLY the findings provided. "
        "Do NOT invent new issues, metrics, or line numbers."
    )

    start_time = time.perf_counter()
    try:
        response = httpx.post(
            f"{base_url}/chat/completions",
            headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
            json={
                "model": model,
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": json.dumps(findings_summary)},
                ],
                "max_tokens": 300,
                "temperature": 0.3,
            },
            timeout=REQUEST_TIMEOUT_SECONDS,
        )
        elapsed_ms = (time.perf_counter() - start_time) * 1000.0
        response.raise_for_status()
        data = response.json()

        usage = extract_token_usage(data)
        cost_usd, pricing_available = calculate_cost_usd(
            usage["input_tokens"], usage["output_tokens"]
        )
        resolved_model = str(data.get("model") or model)

        raw_content = (
            data.get("choices", [{}])[0]
            .get("message", {})
            .get("content", "")
        )
        try:
            validated = validate_llm_response(raw_content, smells, security_findings)
        except Exception as validation_err:
            record_llm_usage(
                db,
                user_id=user_id,
                analysis_id=analysis_id,
                provider=provider,
                model_name=resolved_model,
                input_tokens=usage["input_tokens"],
                output_tokens=usage["output_tokens"],
                total_tokens=usage["total_tokens"],
                token_usage_available=usage["token_usage_available"],
                response_time_ms=elapsed_ms,
                estimated_cost_usd=cost_usd,
                pricing_available=pricing_available,
                request_status="FALLBACK_INVALID_OUTPUT",
                error_details=str(validation_err),
            )
            return {"text": fallback_text, "source": "deterministic"}

        record_llm_usage(
            db,
            user_id=user_id,
            analysis_id=analysis_id,
            provider=provider,
            model_name=resolved_model,
            input_tokens=usage["input_tokens"],
            output_tokens=usage["output_tokens"],
            total_tokens=usage["total_tokens"],
            token_usage_available=usage["token_usage_available"],
            response_time_ms=elapsed_ms,
            estimated_cost_usd=cost_usd,
            pricing_available=pricing_available,
            request_status="SUCCESS",
            error_details=None,
        )
        return {"text": validated.explanation, "source": "llm"}
    except Exception as exc:
        elapsed_ms = (time.perf_counter() - start_time) * 1000.0
        record_llm_usage(
            db,
            user_id=user_id,
            analysis_id=analysis_id,
            provider=provider,
            model_name=model,
            input_tokens=None,
            output_tokens=None,
            total_tokens=None,
            token_usage_available=False,
            response_time_ms=elapsed_ms,
            estimated_cost_usd=None,
            pricing_available=False,
            request_status="FAILED",
            error_details=str(exc),
        )
        # Never let LLM failures break the analysis pipeline.
        return {"text": fallback_text, "source": "deterministic"}
