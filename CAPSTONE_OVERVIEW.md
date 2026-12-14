# PyLens AI — Capstone Project Overview

**Project Name:** PyLens AI – Intelligent Python Code Quality & Risk Analyzer  
**Author:** Shiv Bhardwaj  
**Tech Stack:** FastAPI · Next.js 14 · TypeScript · Tailwind CSS · SQLAlchemy · SQLite · scikit-learn · ReportLab  
**Base Attribution:** Derived and extended from **CodeGuard AI** (`shahan-code/codeguard-ai`) with permission from the original repository author.

---

## 1. Problem & Solution

Engineering teams and student developers frequently discover code complexity bottlenecks, maintainability issues, and security anti-patterns late in manual code reviews or production. Traditional linters scatter disconnected warnings across separate CLI utilities without summarizing overall health or verifying whether refactoring actually reduced risk.

**PyLens AI** unifies static analysis, quality scoring, ML defect-risk prediction, revision comparison, validated AI explanations, and PDF reporting inside a single light-theme web application—analyzing Python code purely statically (`ast.parse` + Radon + regex) without ever executing untrusted code.

---

## 2. Core Engineering Contributions

| Area | What Was Built |
|---|---|
| **Light-Theme Studio & 6-Tab Navigation** | Clean off-white/navy/indigo UI across `Overview`, `Analyze Code`, `Compare Results`, `Analysis History`, `Reports`, and `Settings`. |
| **Before / After Comparison** | `GET /api/analysis/compare` & `/compare` compute quality score, defect risk, smell count, security finding, and 5 sub-score deltas with strict per-user isolation. |
| **Safe `.py` File Upload** | Client + server (`POST /api/analysis/upload`) validation enforcing `.py` extension, UTF-8 encoding, and 256 KB max size without executing code. |
| **Pydantic LLM Validation & Anti-Hallucination** | `LLMExplanationPayload` validates structured JSON output and rejects invented line numbers or unknown findings—automatically triggering deterministic fallback on invalid responses or API failures. |
| **Persistent AI Usage & Cost Logging** | `LLMUsageLog` records user, analysis, provider, model, actual provider-reported token counts, latency, env-configured USD cost, and status—recording unavailable fields honestly as `null`. |
| **Branded PDF Reports** | Redesigned ReportLab reports (`pylens-report-<id>.pdf`) with executive summary, sub-scores, metrics, smells, security findings, recommendations, and AI review notes. |

---

## 3. Seven Internship Capstone Concepts Matrix

| # | Requirement | Implementation | Primary Files |
|---|---|---|---|
| 1 | **API Endpoints** | FastAPI REST endpoints for auth, snippet & upload analysis, comparison, LLM usage logs, status polling, and PDF export | `backend/app/routers/auth_router.py`, `backend/app/routers/analysis_router.py` |
| 2 | **Database** | SQLAlchemy ORM (`User`, `Analysis`, `AnalysisCache`, `LLMUsageLog`) on SQLite (zero-config) or PostgreSQL | `backend/app/models.py`, `backend/app/database.py` |
| 3 | **Authentication** | PBKDF2-HMAC-SHA256 password hashing + HS256 JWT bearer auth with user-level query isolation | `backend/app/auth.py` |
| 4 | **Background Jobs** | Non-blocking `202 Accepted` execution (`QUEUED → RUNNING → COMPLETED/FAILED`) with frontend polling | `backend/app/services/analysis_service.py` |
| 5 | **PDF Reporting** | ReportLab branded PDF report generator | `backend/app/services/pdf_service.py` |
| 6 | **Caching** | SHA-256 content-addressed caching (`analysis_version:language:code`) | `backend/app/services/cache_service.py` |
| 7 | **LLM & ML Integration** | Pydantic-validated OpenAI/Groq explanation + deterministic fallback + usage/cost logging + scikit-learn risk model | `backend/app/services/llm_service.py`, `backend/app/services/llm_usage_service.py`, `backend/app/ml/risk_model.py` |

---

## 4. Verification Summary

- **Backend (`pytest`):** **52 passed** — covering AST metrics, code smells, security patterns, deterministic quality scoring, synthetic-data ML risk model, JWT auth & user isolation, SHA-256 caching, PDF export, Pydantic LLM response validation, token/cost extraction, invalid LLM fallback, before/after comparison isolation, and `.py` file upload validation.
- **Frontend (`next lint` & `next build`):** Zero ESLint warnings/errors; production bundle compiled across all 12 static and dynamic routes.
- **Live Browser Walkthrough:** End-to-end verified in headless browser across registration, risky/clean analysis, comparison, dashboard charts, and AI usage settings.
