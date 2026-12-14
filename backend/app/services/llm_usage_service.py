"""
Persistent AI usage and cost logging service.

Records provider, model, token counts (extracted strictly from actual
provider responses), response latency, configured USD cost estimates, and
request status. Never invents token counts or prices.
"""
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from app.config import get_llm_pricing
from app.models import LLMUsageLog


def _as_optional_int(value: Any) -> Optional[int]:
    if isinstance(value, bool):
        return None
    if isinstance(value, int) and value >= 0:
        return value
    return None


def extract_token_usage(data: Any) -> Dict[str, Any]:
    """
    Extract token counts strictly from an OpenAI-compatible provider response.
    Returns None for any unavailable fields — never invents token counts.
    """
    if not isinstance(data, dict):
        return {
            "input_tokens": None,
            "output_tokens": None,
            "total_tokens": None,
            "token_usage_available": False,
        }

    usage = data.get("usage")
    if not isinstance(usage, dict):
        return {
            "input_tokens": None,
            "output_tokens": None,
            "total_tokens": None,
            "token_usage_available": False,
        }

    input_tokens = _as_optional_int(usage.get("prompt_tokens"))
    if input_tokens is None:
        input_tokens = _as_optional_int(usage.get("input_tokens"))

    output_tokens = _as_optional_int(usage.get("completion_tokens"))
    if output_tokens is None:
        output_tokens = _as_optional_int(usage.get("output_tokens"))

    total_tokens = _as_optional_int(usage.get("total_tokens"))
    if total_tokens is None and input_tokens is not None and output_tokens is not None:
        total_tokens = input_tokens + output_tokens

    available = any(v is not None for v in (input_tokens, output_tokens, total_tokens))
    return {
        "input_tokens": input_tokens,
        "output_tokens": output_tokens,
        "total_tokens": total_tokens,
        "token_usage_available": available,
    }


def calculate_cost_usd(
    input_tokens: Optional[int],
    output_tokens: Optional[int],
    input_cost_per_1k: Optional[float] = None,
    output_cost_per_1k: Optional[float] = None,
) -> Tuple[Optional[float], bool]:
    """
    Calculate estimated USD cost using configured per-1K token pricing.

    Returns (estimated_cost_usd, pricing_available).
    If pricing is not configured, returns (None, False).
    If pricing is configured but token counts are unavailable, returns (None, True).
    """
    if input_cost_per_1k is None or output_cost_per_1k is None:
        cfg_in, cfg_out = get_llm_pricing()
        if input_cost_per_1k is None:
            input_cost_per_1k = cfg_in
        if output_cost_per_1k is None:
            output_cost_per_1k = cfg_out

    if input_cost_per_1k is None or output_cost_per_1k is None:
        return None, False

    if input_tokens is None or output_tokens is None:
        return None, True

    cost = (input_tokens / 1000.0) * input_cost_per_1k + (output_tokens / 1000.0) * output_cost_per_1k
    return round(cost, 8), True


def record_llm_usage(
    db: Optional[Session],
    *,
    user_id: Optional[str],
    analysis_id: Optional[str],
    provider: str,
    model_name: str,
    input_tokens: Optional[int],
    output_tokens: Optional[int],
    total_tokens: Optional[int],
    token_usage_available: bool,
    response_time_ms: Optional[float],
    estimated_cost_usd: Optional[float],
    pricing_available: bool,
    request_status: str,
    error_details: Optional[str] = None,
) -> Optional[LLMUsageLog]:
    """Persist an LLM usage log entry safely without breaking callers."""
    if db is None:
        return None

    try:
        entry = LLMUsageLog(
            user_id=user_id,
            analysis_id=analysis_id,
            provider=provider,
            model_name=model_name,
            input_tokens=input_tokens,
            output_tokens=output_tokens,
            total_tokens=total_tokens,
            token_usage_available=1 if token_usage_available else 0,
            response_time_ms=round(response_time_ms, 2) if response_time_ms is not None else None,
            estimated_cost_usd=estimated_cost_usd,
            pricing_available=1 if pricing_available else 0,
            request_status=request_status,
            error_details=error_details[:1000] if error_details else None,
        )
        db.add(entry)
        db.commit()
        db.refresh(entry)
        return entry
    except Exception:
        try:
            db.rollback()
        except Exception:
            pass
        return None


def get_user_llm_usage_summary(db: Session, user_id: str, limit: int = 25) -> Dict[str, Any]:
    """Return persisted LLM usage logs and real aggregated metrics for a user."""
    logs: List[LLMUsageLog] = (
        db.query(LLMUsageLog)
        .filter(LLMUsageLog.user_id == user_id)
        .order_by(LLMUsageLog.created_at.desc())
        .all()
    )

    cfg_in, cfg_out = get_llm_pricing()
    pricing_configured = cfg_in is not None and cfg_out is not None

    known_input = [log.input_tokens for log in logs if log.input_tokens is not None]
    known_output = [log.output_tokens for log in logs if log.output_tokens is not None]
    known_total = [log.total_tokens for log in logs if log.total_tokens is not None]
    known_costs = [log.estimated_cost_usd for log in logs if log.estimated_cost_usd is not None]

    return {
        "total_requests": len(logs),
        "successful_requests": sum(1 for log in logs if log.request_status == "SUCCESS"),
        "fallback_requests": sum(1 for log in logs if log.request_status.startswith("FALLBACK")),
        "failed_requests": sum(1 for log in logs if log.request_status == "FAILED"),
        "total_input_tokens": sum(known_input) if known_input else None,
        "total_output_tokens": sum(known_output) if known_output else None,
        "total_tokens": sum(known_total) if known_total else None,
        "total_estimated_cost_usd": round(sum(known_costs), 8) if known_costs else None,
        "pricing_configured": pricing_configured,
        "logs": logs[:limit],
    }
