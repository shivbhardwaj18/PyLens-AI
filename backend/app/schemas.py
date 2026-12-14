from typing import Optional, List, Dict, Any
from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.config import MAX_CODE_LENGTH_CHARS


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class AnalysisCreateRequest(BaseModel):
    code: str
    filename: Optional[str] = "pasted_code.py"
    language: Optional[str] = "python"

    @field_validator("code")
    @classmethod
    def validate_code(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Code cannot be empty")
        if len(v) > MAX_CODE_LENGTH_CHARS:
            raise ValueError(
                f"Code exceeds maximum allowed length of {MAX_CODE_LENGTH_CHARS} characters"
            )
        return v

    @field_validator("language")
    @classmethod
    def validate_language(cls, v: str) -> str:
        if v not in ("python",):
            raise ValueError("Only 'python' is currently supported")
        return v


class AnalysisSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    filename: str
    language: str
    status: str
    quality_score: Optional[float]
    risk_level: Optional[str]
    risk_score: Optional[float] = None
    smell_count: Optional[int] = None
    security_count: Optional[int] = None
    from_cache: bool
    created_at: str


class AnalysisDetail(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    filename: str
    language: str
    status: str
    error_message: Optional[str]
    quality_score: Optional[float]
    risk_level: Optional[str]
    risk_score: Optional[float]
    metrics: Optional[Dict[str, Any]]
    findings: Optional[List[Dict[str, Any]]]
    security_findings: Optional[List[Dict[str, Any]]]
    function_risk: Optional[List[Dict[str, Any]]]
    sub_scores: Optional[Dict[str, Any]]
    recommendations: Optional[List[Dict[str, Any]]]
    ai_explanation: Optional[str]
    from_cache: bool
    source_code: Optional[str]
    created_at: str


class ComparisonSnapshot(BaseModel):
    id: str
    filename: str
    created_at: str
    quality_score: float
    risk_score: float
    risk_level: str
    smell_count: int
    security_count: int
    sub_scores: Dict[str, float]


class AnalysisComparisonResponse(BaseModel):
    before: ComparisonSnapshot
    after: ComparisonSnapshot
    quality_score_diff: float
    risk_score_diff: float
    smell_count_diff: int
    security_count_diff: int
    sub_score_diffs: Dict[str, float]
    outcome: str  # improved, declined, unchanged


class LLMUsageLogItem(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    id: str
    analysis_id: Optional[str]
    provider: str
    model_name: str
    input_tokens: Optional[int]
    output_tokens: Optional[int]
    total_tokens: Optional[int]
    token_usage_available: bool
    response_time_ms: Optional[float]
    estimated_cost_usd: Optional[float]
    pricing_available: bool
    request_status: str
    error_details: Optional[str]
    created_at: str


class LLMUsageSummaryResponse(BaseModel):
    model_config = ConfigDict(protected_namespaces=())

    provider: str
    model_name: str
    api_key_configured: bool
    pricing_configured: bool
    total_requests: int
    successful_requests: int
    fallback_requests: int
    failed_requests: int
    total_input_tokens: Optional[int]
    total_output_tokens: Optional[int]
    total_tokens: Optional[int]
    total_estimated_cost_usd: Optional[float]
    logs: List[LLMUsageLogItem]
