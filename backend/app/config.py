import os
from pathlib import Path
from typing import Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent.parent

DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{BASE_DIR}/pylens.db")

JWT_SECRET = os.getenv("JWT_SECRET", "dev-secret-change-me")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_MINUTES = int(os.getenv("JWT_EXPIRE_MINUTES", "1440"))

LLM_PROVIDER = os.getenv("LLM_PROVIDER", "openai-compatible")
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
OPENAI_BASE_URL = os.getenv("OPENAI_BASE_URL", "https://api.openai.com/v1")
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")

LLM_INPUT_COST_PER_1K_USD = os.getenv("LLM_INPUT_COST_PER_1K_USD", "")
LLM_OUTPUT_COST_PER_1K_USD = os.getenv("LLM_OUTPUT_COST_PER_1K_USD", "")

MAX_CODE_LENGTH_CHARS = int(os.getenv("MAX_CODE_LENGTH_CHARS", "50000"))
MAX_UPLOAD_SIZE_BYTES = int(os.getenv("MAX_UPLOAD_SIZE_BYTES", str(256 * 1024)))

ANALYSIS_VERSION = "1.0.0"


def _parse_optional_float(raw: str) -> Optional[float]:
    cleaned = (raw or "").strip()
    if not cleaned:
        return None
    try:
        value = float(cleaned)
        return value if value >= 0 else None
    except ValueError:
        return None


def get_llm_pricing() -> Tuple[Optional[float], Optional[float]]:
    """Return configured (input_cost_per_1k_usd, output_cost_per_1k_usd) or (None, None)."""
    in_raw = os.getenv("LLM_INPUT_COST_PER_1K_USD", LLM_INPUT_COST_PER_1K_USD)
    out_raw = os.getenv("LLM_OUTPUT_COST_PER_1K_USD", LLM_OUTPUT_COST_PER_1K_USD)
    in_rate = _parse_optional_float(in_raw)
    out_rate = _parse_optional_float(out_raw)
    if in_rate is None or out_rate is None:
        return None, None
    return in_rate, out_rate
