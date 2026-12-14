# PyLens AI — Capstone Project Overview

**Project Title:** PyLens AI – Intelligent Python Code Quality & Risk Analyzer  
**Base Attribution:** Derived and extended from **CodeGuard AI** (`shahan-code/codeguard-ai`) with explicit permission from the original repository author.

---

## 1. Executive Summary

PyLens AI is a full-stack web application that evaluates Python source code statically—without executing untrusted code—and combines deterministic software quality metrics, security pattern scanning, machine-learning defect-risk estimation, revision comparison, and schema-validated LLM explanations into a single light-theme engineering dashboard.

---

## 2. Core Capabilities Implemented

- **Deterministic Quality Engine:** Computes 5 weighted sub-scores (`maintainability`, `complexity`, `security`, `readability`, `structure`) from Python `ast` and Radon metrics (`backend/app/services/quality_score.py`).
- **ML Defect Risk Estimation:** Uses a reproducible scikit-learn `LogisticRegression` model (`backend/app/ml/risk_model.py`) trained on normalized code-quality features to classify risk into `LOW`, `MEDIUM`, `HIGH`, or `CRITICAL` with per-feature contributions.
- **Before/After Revision Comparison:** Authenticated users can compare any two completed analyses in their own history (`GET /api/analysis/compare` and `/compare`) to quantify quality score changes, risk deltas, smell/security reductions, and sub-score improvements.
- **Safe `.py` File Upload & Static Inspection:** Both frontend (`/analyze`) and backend (`POST /api/analysis/upload`) validate `.py` file extensions, UTF-8 encoding, and maximum payload size before static AST parsing.
- **Validated AI Explanations & Usage/Cost Telemetry:**
  - `backend/app/services/llm_service.py` enforces Pydantic validation (`LLMExplanationPayload`) on structured JSON output and verifies that no nonexistent findings or line numbers are fabricated.
  - Any malformed response, empty explanation, or provider failure automatically falls back to deterministic templates without disrupting the analysis pipeline.
  - `backend/app/services/llm_usage_service.py` persists `LLMUsageLog` records (user, analysis, provider, model, extracted token counts, latency, env-configured USD cost, status, and errors) without inventing unavailable token counts or prices.
- **Branded PDF Reporting:** `backend/app/services/pdf_service.py` generates PyLens AI PDF reports containing executive scores, sub-scores, metrics, smells, security findings, prioritized recommendations, AI explanation, and timestamps.

---

## 3. Internship Capstone Requirements Matrix

| Capstone Requirement | Implementation in PyLens AI | Primary Source File(s) |
|---|---|---|
| **1. API Endpoints** | FastAPI REST endpoints for auth, analysis submission, `.py` upload, comparison, status polling, LLM usage telemetry, and PDF export | `backend/app/routers/auth_router.py`, `backend/app/routers/analysis_router.py` |
| **2. Database** | SQLAlchemy ORM models (`User`, `Analysis`, `AnalysisCache`, `LLMUsageLog`) backed by SQLite (default) or PostgreSQL | `backend/app/models.py`, `backend/app/database.py` |
| **3. Authentication** | PBKDF2-HMAC-SHA256 password hashing + HS256 JWT bearer authentication + strict per-user record isolation | `backend/app/auth.py` |
| **4. Background Jobs** | Non-blocking `202 Accepted` submission with background thread execution (`QUEUED → RUNNING → COMPLETED/FAILED`) | `backend/app/services/analysis_service.py` |
| **5. PDF Reporting** | ReportLab generator producing branded PyLens AI reports | `backend/app/services/pdf_service.py` |
| **6. Caching** | SHA-256 content-addressed caching (`analysis_version:language:code`) | `backend/app/services/cache_service.py` |
| **7. LLM Integration** | OpenAI/Groq-compatible `/chat/completions` client with Pydantic schema validation, anti-hallucination checks, deterministic fallback, and persistent token/cost logging | `backend/app/services/llm_service.py`, `backend/app/services/llm_usage_service.py` |

---

## 4. Security & Verification Summary

- **No Code Execution:** Uploaded or pasted Python source is parsed exclusively via `ast.parse` and regex rules.
- **User Isolation:** Every analysis, comparison, PDF export, and LLM usage log query filters by `user_id == current_user.id`.
- **Secret Hygiene:** JWT secret, API keys, and optional token pricing rates are loaded solely from environment variables (`backend/.env`).
- **Automated Testing:** Tested with `pytest` (unit + API integration tests covering analyzers, ML model, auth isolation, LLM validation/fallback, token/cost logging, comparison isolation, and `.py` upload validation) and verified via Next.js ESLint + production build.
