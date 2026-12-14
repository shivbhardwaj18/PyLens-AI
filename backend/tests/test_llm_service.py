import json
from types import SimpleNamespace

import pytest

from app.database import SessionLocal
from app.models import LLMUsageLog
from app.services import llm_service
from app.services.llm_usage_service import calculate_cost_usd, extract_token_usage


SAMPLE_SMELLS = [
    {"title": "Long function", "severity": "MEDIUM", "line": 12},
]
SAMPLE_SECURITY = [
    {"issue": "Use of eval()", "severity": "HIGH", "line": 24},
]
SAMPLE_METRICS = {
    "loc": 35,
    "avg_complexity": 4.2,
    "max_complexity": 9,
    "max_nesting_depth": 3,
}


def test_validate_llm_response_accepts_valid_payload():
    raw = json.dumps(
        {
            "explanation": "Code quality is lowered by a long function at line 12 and unsafe eval() at line 24.",
            "referenced_findings": ["Long function", "Use of eval()"],
        }
    )
    payload = llm_service.validate_llm_response(raw, SAMPLE_SMELLS, SAMPLE_SECURITY)
    assert "unsafe eval()" in payload.explanation
    assert len(payload.referenced_findings) == 2


def test_validate_llm_response_rejects_empty_or_invalid_schema():
    with pytest.raises(ValueError):
        llm_service.validate_llm_response("", SAMPLE_SMELLS, SAMPLE_SECURITY)

    with pytest.raises(ValueError):
        llm_service.validate_llm_response('{"explanation": "   "}', SAMPLE_SMELLS, SAMPLE_SECURITY)

    with pytest.raises(ValueError):
        llm_service.validate_llm_response("Plain unformatted text", SAMPLE_SMELLS, SAMPLE_SECURITY)


def test_validate_llm_response_rejects_invented_lines_and_findings():
    invented_line = json.dumps(
        {
            "explanation": "There is a critical bug on line 999 that hurts quality.",
            "referenced_findings": ["Long function"],
        }
    )
    with pytest.raises(ValueError, match="invented line"):
        llm_service.validate_llm_response(invented_line, SAMPLE_SMELLS, SAMPLE_SECURITY)

    invented_finding = json.dumps(
        {
            "explanation": "Quality is impacted by the detected issues.",
            "referenced_findings": ["Nonexistent Buffer Overflow"],
        }
    )
    with pytest.raises(ValueError, match="unknown finding"):
        llm_service.validate_llm_response(invented_finding, SAMPLE_SMELLS, SAMPLE_SECURITY)


def test_extract_token_usage_from_provider_response():
    data = {
        "usage": {
            "prompt_tokens": 120,
            "completion_tokens": 45,
            "total_tokens": 165,
        }
    }
    usage = extract_token_usage(data)
    assert usage == {
        "input_tokens": 120,
        "output_tokens": 45,
        "total_tokens": 165,
        "token_usage_available": True,
    }


def test_extract_token_usage_unavailable_when_missing():
    usage = extract_token_usage({"choices": []})
    assert usage["input_tokens"] is None
    assert usage["output_tokens"] is None
    assert usage["total_tokens"] is None
    assert usage["token_usage_available"] is False


def test_cost_calculation_with_and_without_pricing(monkeypatch):
    monkeypatch.delenv("LLM_INPUT_COST_PER_1K_USD", raising=False)
    monkeypatch.delenv("LLM_OUTPUT_COST_PER_1K_USD", raising=False)
    cost, pricing_available = calculate_cost_usd(500, 200)
    assert cost is None
    assert pricing_available is False

    monkeypatch.setenv("LLM_INPUT_COST_PER_1K_USD", "0.001")
    monkeypatch.setenv("LLM_OUTPUT_COST_PER_1K_USD", "0.002")
    cost2, pricing_available2 = calculate_cost_usd(1000, 500)
    assert pricing_available2 is True
    assert cost2 == pytest.approx(0.002)

    cost3, pricing_available3 = calculate_cost_usd(None, None)
    assert cost3 is None
    assert pricing_available3 is True


def test_llm_usage_logging_and_invalid_output_fallback(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "test-key")
    monkeypatch.setenv("OPENAI_BASE_URL", "https://api.groq.com/openai/v1")
    monkeypatch.setenv("OPENAI_MODEL", "llama-3.1-8b-instant")
    monkeypatch.setenv("LLM_INPUT_COST_PER_1K_USD", "0.0005")
    monkeypatch.setenv("LLM_OUTPUT_COST_PER_1K_USD", "0.0010")

    def fake_post_valid(*args, **kwargs):
        payload = {
            "model": "llama-3.1-8b-instant",
            "choices": [
                {
                    "message": {
                        "content": json.dumps(
                            {
                                "explanation": "The score reflects the long function on line 12 and unsafe eval() on line 24.",
                                "referenced_findings": ["Long function", "Use of eval()"],
                            }
                        )
                    }
                }
            ],
            "usage": {"prompt_tokens": 200, "completion_tokens": 50, "total_tokens": 250},
        }
        return SimpleNamespace(raise_for_status=lambda: None, json=lambda: payload)

    monkeypatch.setattr(llm_service.httpx, "post", fake_post_valid)
    db = SessionLocal()
    try:
        res_ok = llm_service.generate_explanation(
            62.5, "MEDIUM", SAMPLE_METRICS, SAMPLE_SMELLS, SAMPLE_SECURITY, db=db
        )
        assert res_ok["source"] == "llm"
        assert "long function" in res_ok["text"].lower()

        latest_ok = db.query(LLMUsageLog).order_by(LLMUsageLog.created_at.desc()).first()
        assert latest_ok is not None
        assert latest_ok.provider == "groq"
        assert latest_ok.model_name == "llama-3.1-8b-instant"
        assert latest_ok.input_tokens == 200
        assert latest_ok.output_tokens == 50
        assert latest_ok.total_tokens == 250
        assert latest_ok.estimated_cost_usd == pytest.approx(0.00015)
        assert latest_ok.request_status == "SUCCESS"

        # Now return invalid output (invented line 888) -> must fall back deterministically
        def fake_post_invalid(*args, **kwargs):
            payload = {
                "model": "llama-3.1-8b-instant",
                "choices": [
                    {
                        "message": {
                            "content": json.dumps(
                                {
                                    "explanation": "There is an invented bug on line 888.",
                                    "referenced_findings": [],
                                }
                            )
                        }
                    }
                ],
                "usage": {"prompt_tokens": 100, "completion_tokens": 20, "total_tokens": 120},
            }
            return SimpleNamespace(raise_for_status=lambda: None, json=lambda: payload)

        monkeypatch.setattr(llm_service.httpx, "post", fake_post_invalid)
        res_fb = llm_service.generate_explanation(
            62.5, "MEDIUM", SAMPLE_METRICS, SAMPLE_SMELLS, SAMPLE_SECURITY, db=db
        )
        assert res_fb["source"] == "deterministic"
        assert "62.5/100" in res_fb["text"]

        latest_fb = db.query(LLMUsageLog).order_by(LLMUsageLog.created_at.desc()).first()
        assert latest_fb is not None
        assert latest_fb.request_status == "FALLBACK_INVALID_OUTPUT"
        assert "888" in (latest_fb.error_details or "")
    finally:
        db.close()
