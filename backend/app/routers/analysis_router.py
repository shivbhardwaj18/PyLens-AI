import datetime
import os
import threading
import time
from collections import defaultdict, deque
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import Response
from sqlalchemy.orm import Session

import app.config as app_config
from app.auth import get_current_user
from app.database import SessionLocal, get_db
from app.models import Analysis, User
from app.schemas import (
    AnalysisComparisonResponse,
    AnalysisCreateRequest,
    AnalysisDetail,
    AnalysisSummary,
    ComparisonSnapshot,
    LLMUsageLogItem,
    LLMUsageSummaryResponse,
)
from app.services.analysis_service import execute_analysis_job
from app.services.cache_service import compute_code_hash, get_cached_result
from app.services.llm_service import _resolve_provider_config
from app.services.llm_usage_service import get_user_llm_usage_summary
from app.services.pdf_service import generate_pdf_report

router = APIRouter(prefix="/api/analysis", tags=["analysis"])

# --- Basic in-memory rate limiting (per user) ---
_RATE_LIMIT_WINDOW_SECONDS = 60
_RATE_LIMIT_MAX_REQUESTS = 20
_rate_buckets: dict[str, deque] = defaultdict(deque)
_rate_lock = threading.Lock()


def _check_rate_limit(user_id: str) -> None:
    now = time.time()
    with _rate_lock:
        bucket = _rate_buckets[user_id]
        while bucket and now - bucket[0] > _RATE_LIMIT_WINDOW_SECONDS:
            bucket.popleft()
        if len(bucket) >= _RATE_LIMIT_MAX_REQUESTS:
            raise HTTPException(status_code=429, detail="Too many analysis requests. Please slow down.")
        bucket.append(now)


def _to_summary(a: Analysis) -> AnalysisSummary:
    completed = a.status == "COMPLETED"
    return AnalysisSummary(
        id=a.id,
        filename=a.filename,
        language=a.language,
        status=a.status,
        quality_score=a.quality_score,
        risk_level=a.risk_level,
        risk_score=a.risk_score,
        smell_count=len(a.findings or []) if completed else None,
        security_count=len(a.security_findings or []) if completed else None,
        from_cache=bool(a.from_cache),
        created_at=a.created_at.isoformat(),
    )


def _to_detail(a: Analysis) -> AnalysisDetail:
    return AnalysisDetail(
        id=a.id,
        filename=a.filename,
        language=a.language,
        status=a.status,
        error_message=a.error_message,
        quality_score=a.quality_score,
        risk_level=a.risk_level,
        risk_score=a.risk_score,
        metrics=a.metrics,
        findings=a.findings,
        security_findings=a.security_findings,
        function_risk=a.function_risk,
        sub_scores=a.sub_scores,
        recommendations=a.recommendations,
        ai_explanation=a.ai_explanation,
        from_cache=bool(a.from_cache),
        source_code=a.source_code,
        created_at=a.created_at.isoformat(),
    )


def _enqueue_or_reuse_analysis(
    code: str,
    filename: str,
    language: str,
    current_user: User,
    db: Session,
) -> AnalysisDetail:
    _check_rate_limit(current_user.id)

    code_hash = compute_code_hash(code, language)
    cached = get_cached_result(db, code_hash)

    analysis = Analysis(
        user_id=current_user.id,
        filename=filename or "pasted_code.py",
        language=language,
        code_hash=code_hash,
        source_code=code,
    )

    if cached:
        analysis.status = "COMPLETED"
        analysis.from_cache = 1
        analysis.metrics = cached["metrics"]
        analysis.findings = cached["findings"]
        analysis.security_findings = cached["security_findings"]
        analysis.function_risk = cached["function_risk"]
        analysis.quality_score = cached["quality_score"]
        analysis.sub_scores = cached["sub_scores"]
        analysis.risk_level = cached["risk_level"]
        analysis.risk_score = cached["risk_score"]
        analysis.recommendations = cached["recommendations"]
        analysis.ai_explanation = cached["ai_explanation"]
        analysis.completed_at = datetime.datetime.utcnow()
        db.add(analysis)
        db.commit()
        db.refresh(analysis)
        return _to_detail(analysis)

    analysis.status = "QUEUED"
    db.add(analysis)
    db.commit()
    db.refresh(analysis)

    # Background job: analyze without blocking the request.
    thread = threading.Thread(
        target=execute_analysis_job,
        args=(analysis.id, code, SessionLocal),
        daemon=True,
    )
    thread.start()

    return _to_detail(analysis)


@router.post("", response_model=AnalysisDetail, status_code=status.HTTP_202_ACCEPTED)
def create_analysis(
    payload: AnalysisCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _enqueue_or_reuse_analysis(
        payload.code,
        payload.filename or "pasted_code.py",
        payload.language or "python",
        current_user,
        db,
    )


@router.post("/upload", response_model=AnalysisDetail, status_code=status.HTTP_202_ACCEPTED)
async def upload_python_file(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    safe_name = Path(file.filename or "").name
    if not safe_name.lower().endswith(".py"):
        raise HTTPException(
            status_code=400,
            detail="Only Python (.py) files are supported.",
        )

    raw_bytes = await file.read()
    max_bytes = int(os.getenv("MAX_UPLOAD_SIZE_BYTES", str(app_config.MAX_UPLOAD_SIZE_BYTES)))
    if len(raw_bytes) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"Uploaded file exceeds maximum allowed size of {max_bytes} bytes.",
        )

    try:
        code = raw_bytes.decode("utf-8")
    except UnicodeDecodeError:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file must be UTF-8 encoded Python source text.",
        )

    if not code.strip():
        raise HTTPException(status_code=400, detail="Uploaded Python file is empty.")

    if len(code) > app_config.MAX_CODE_LENGTH_CHARS:
        raise HTTPException(
            status_code=422,
            detail=f"Code exceeds maximum allowed length of {app_config.MAX_CODE_LENGTH_CHARS} characters.",
        )

    return _enqueue_or_reuse_analysis(code, safe_name, "python", current_user, db)


@router.get("", response_model=list[AnalysisSummary])
def list_analyses(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    analyses = (
        db.query(Analysis)
        .filter(Analysis.user_id == current_user.id)
        .order_by(Analysis.created_at.desc())
        .all()
    )
    return [_to_summary(a) for a in analyses]


@router.get("/compare", response_model=AnalysisComparisonResponse)
def compare_analyses(
    before_id: str = Query(..., min_length=1),
    after_id: str = Query(..., min_length=1),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    before = (
        db.query(Analysis)
        .filter(Analysis.id == before_id, Analysis.user_id == current_user.id)
        .first()
    )
    after = (
        db.query(Analysis)
        .filter(Analysis.id == after_id, Analysis.user_id == current_user.id)
        .first()
    )
    if not before or not after:
        raise HTTPException(status_code=404, detail="One or both analyses were not found")

    if before.status != "COMPLETED" or after.status != "COMPLETED":
        raise HTTPException(status_code=400, detail="Both analyses must be COMPLETED to compare")

    before_sub = {k: float(v) for k, v in (before.sub_scores or {}).items()}
    after_sub = {k: float(v) for k, v in (after.sub_scores or {}).items()}
    all_dims = sorted(set(before_sub.keys()) | set(after_sub.keys()))
    sub_score_diffs = {
        dim: round(after_sub.get(dim, 0.0) - before_sub.get(dim, 0.0), 1)
        for dim in all_dims
    }

    before_smells = len(before.findings or [])
    after_smells = len(after.findings or [])
    before_sec = len(before.security_findings or [])
    after_sec = len(after.security_findings or [])

    before_quality = float(before.quality_score or 0.0)
    after_quality = float(after.quality_score or 0.0)
    before_risk = float(before.risk_score or 0.0)
    after_risk = float(after.risk_score or 0.0)

    quality_diff = round(after_quality - before_quality, 1)
    risk_diff = round(after_risk - before_risk, 1)

    if quality_diff > 0:
        outcome = "improved"
    elif quality_diff < 0:
        outcome = "declined"
    elif risk_diff < 0:
        outcome = "improved"
    elif risk_diff > 0:
        outcome = "declined"
    else:
        outcome = "unchanged"

    return AnalysisComparisonResponse(
        before=ComparisonSnapshot(
            id=before.id,
            filename=before.filename,
            created_at=before.created_at.isoformat(),
            quality_score=before_quality,
            risk_score=before_risk,
            risk_level=before.risk_level or "LOW",
            smell_count=before_smells,
            security_count=before_sec,
            sub_scores=before_sub,
        ),
        after=ComparisonSnapshot(
            id=after.id,
            filename=after.filename,
            created_at=after.created_at.isoformat(),
            quality_score=after_quality,
            risk_score=after_risk,
            risk_level=after.risk_level or "LOW",
            smell_count=after_smells,
            security_count=after_sec,
            sub_scores=after_sub,
        ),
        quality_score_diff=quality_diff,
        risk_score_diff=risk_diff,
        smell_count_diff=after_smells - before_smells,
        security_count_diff=after_sec - before_sec,
        sub_score_diffs=sub_score_diffs,
        outcome=outcome,
    )


@router.get("/llm-usage", response_model=LLMUsageSummaryResponse)
def get_llm_usage(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    summary = get_user_llm_usage_summary(db, current_user.id)
    provider, api_key, _, model = _resolve_provider_config()

    return LLMUsageSummaryResponse(
        provider=provider,
        model_name=model,
        api_key_configured=bool(api_key),
        pricing_configured=summary["pricing_configured"],
        total_requests=summary["total_requests"],
        successful_requests=summary["successful_requests"],
        fallback_requests=summary["fallback_requests"],
        failed_requests=summary["failed_requests"],
        total_input_tokens=summary["total_input_tokens"],
        total_output_tokens=summary["total_output_tokens"],
        total_tokens=summary["total_tokens"],
        total_estimated_cost_usd=summary["total_estimated_cost_usd"],
        logs=[
            LLMUsageLogItem(
                id=log.id,
                analysis_id=log.analysis_id,
                provider=log.provider,
                model_name=log.model_name,
                input_tokens=log.input_tokens,
                output_tokens=log.output_tokens,
                total_tokens=log.total_tokens,
                token_usage_available=bool(log.token_usage_available),
                response_time_ms=log.response_time_ms,
                estimated_cost_usd=log.estimated_cost_usd,
                pricing_available=bool(log.pricing_available),
                request_status=log.request_status,
                error_details=log.error_details,
                created_at=log.created_at.isoformat(),
            )
            for log in summary["logs"]
        ],
    )


@router.get("/{analysis_id}", response_model=AnalysisDetail)
def get_analysis(analysis_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    analysis = db.query(Analysis).filter(Analysis.id == analysis_id, Analysis.user_id == current_user.id).first()
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    return _to_detail(analysis)


@router.get("/{analysis_id}/status")
def get_analysis_status(analysis_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    analysis = db.query(Analysis).filter(Analysis.id == analysis_id, Analysis.user_id == current_user.id).first()
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    return {"id": analysis.id, "status": analysis.status, "error_message": analysis.error_message}


@router.get("/{analysis_id}/report")
def download_report(analysis_id: str, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    analysis = db.query(Analysis).filter(Analysis.id == analysis_id, Analysis.user_id == current_user.id).first()
    if not analysis:
        raise HTTPException(status_code=404, detail="Analysis not found")
    if analysis.status != "COMPLETED":
        raise HTTPException(status_code=400, detail="Analysis is not completed yet")

    pdf_bytes = generate_pdf_report(_to_detail(analysis).model_dump())
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="pylens-report-{analysis.id}.pdf"'},
    )
