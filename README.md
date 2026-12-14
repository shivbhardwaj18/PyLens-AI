<div align="center">

# PyLens AI

### Intelligent Python Code Quality & Risk Analyzer

[![Python](https://img.shields.io/badge/Python-3.10%2B-3776AB?style=flat-square&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/Next.js-14-000000?style=flat-square&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![scikit-learn](https://img.shields.io/badge/scikit--learn-ML%20Risk-F7931E?style=flat-square&logo=scikitlearn&logoColor=white)](https://scikit-learn.org/)
[![Tests](https://img.shields.io/badge/pytest-52%20passed-16a34a?style=flat-square)](#testing)

*Static AST quality scoring, security pattern detection, explainable ML defect risk, before/after comparison, validated AI explanations, and branded PDF reports — in one clean light-theme workspace.*

</div>

---

## Why PyLens AI?

| Traditional Static Tools | PyLens AI Workspace |
|---|---|
| Fragmented CLI outputs across separate linters and security tools | One unified workspace with quality score, smells, security patterns, and function risk |
| No clear way to see if refactoring actually helped | **Before / After Comparison** tracking exact deltas across quality, risk, and 5 sub-scores |
| Unverified or hallucinated LLM summaries | **Pydantic-validated AI explanations** checked against real findings with deterministic fallback |
| No visibility into LLM token usage or cost | Persistent **AI usage & cost audit logs** in SQLite/PostgreSQL |

> **Engineering Note:** PyLens AI analyzes Python source statically (`ast.parse` + Radon + regex) and **never executes** pasted or uploaded code. Defect risk is estimated from static quality signals using a reproducible scikit-learn model trained on synthetic feature data and does not replace a full security audit.

---

## Visual Tour

### Overview Dashboard (`/dashboard`)
Real-time KPIs from the database, quality score trend line, risk distribution chart, and recent activity.

![PyLens AI Overview Dashboard](docs/screenshots/overview-dashboard.png)

| Analyze Code Workspace (`/analyze`) | Analysis Results (`/analysis/[id]`) |
|---|---|
| ![PyLens AI Analyze Code Workspace](docs/screenshots/analyze-code.png) | ![PyLens AI Analysis Results](docs/screenshots/analysis-results.png) |

| Before / After Comparison (`/compare`) | Settings & AI Usage Logs (`/settings`) |
|---|---|
| ![PyLens AI Before After Comparison](docs/screenshots/compare-results.png) | ![PyLens AI Settings and AI Usage Logs](docs/screenshots/settings-llm-usage.png) |

---

## Architecture

```mermaid
flowchart LR
    UI["Next.js 14 Light-Theme UI\nOverview | Analyze | Compare | History | Reports | Settings"] -->|REST + JWT Bearer| API["FastAPI Backend\nAuth & Analysis Routers"]
    API --> Cache{"SHA-256 Cache\nHit?"}
    Cache -->|Yes| DB[("SQLite / PostgreSQL")]
    Cache -->|No| Worker["Background Job\nQUEUED -> RUNNING -> COMPLETED"]
    Worker --> Static["AST + Radon Metrics\nCode Smells & Security Patterns"]
    Static --> Score["Deterministic Quality Score\n5 Weighted Sub-Scores"]
    Static --> ML["scikit-learn Risk Model\nLOW / MEDIUM / HIGH / CRITICAL"]
    Score --> LLM["Pydantic-Validated LLM Layer\nOpenAI / Groq + Deterministic Fallback"]
    ML --> LLM
    LLM --> Usage["LLMUsageLog\nTokens, Latency & Cost"]
    LLM --> DB
    DB --> PDF["ReportLab PDF Generator"]
```

---

## Core Features

- **Modern Light-Theme UI:** Off-white canvas, crisp white cards, dark navy typography, indigo primary accents, and 6-tab navigation (`Overview`, `Analyze Code`, `Compare Results`, `Analysis History`, `Reports`, `Settings`).
- **Deterministic Quality Scoring (0–100):** Weighted scoring across `Maintainability` (25%), `Complexity` (25%), `Security` (20%), `Readability` (15%), and `Structure` (15%).
- **Explainable ML Defect Risk:** `scikit-learn` `LogisticRegression` outputs a 0–100 risk probability, `LOW`/`MEDIUM`/`HIGH`/`CRITICAL` tier, and per-feature risk contributions.
- **Safe `.py` File Upload:** Client and server validation enforces `.py` extension, UTF-8 text encoding, and configurable max payload size (`256 KB` default) without executing uploaded code.
- **Before / After Revision Comparison:** Compare any two completed analyses owned by the authenticated user across quality score, defect risk, smell count, security findings, and sub-score bar charts.
- **Pydantic LLM Validation & Usage Logging:** Validates structured JSON explanations (`LLMExplanationPayload`), rejects fabricated line numbers or nonexistent findings, falls back gracefully to deterministic explanations, and persists token/latency/cost logs in `llm_usage_logs`.
- **Branded PDF Reports:** One-click ReportLab PDF downloads (`pylens-report-<id>.pdf`) with executive summary, sub-scores, metrics, findings, recommendations, and AI explanation.

---

## Seven Internship Capstone Concepts Mapping

| # | Capstone Concept | Implementation | Source Location |
|---|---|---|---|
| 1 | **API Endpoints** | FastAPI REST routers for auth, snippet & file upload analysis, comparison, LLM usage logs, status polling, and PDF download | [auth_router.py](backend/app/routers/auth_router.py), [analysis_router.py](backend/app/routers/analysis_router.py) |
| 2 | **Database** | SQLAlchemy ORM (`User`, `Analysis`, `AnalysisCache`, `LLMUsageLog`) on SQLite or PostgreSQL | [models.py](backend/app/models.py), [database.py](backend/app/database.py) |
| 3 | **Authentication** | PBKDF2-HMAC-SHA256 salted hashing + HS256 JWT bearer auth with strict per-user data isolation | [auth.py](backend/app/auth.py) |
| 4 | **Background Jobs** | Non-blocking `202 Accepted` execution (`QUEUED → RUNNING → COMPLETED/FAILED`) with status polling | [analysis_service.py](backend/app/services/analysis_service.py) |
| 5 | **PDF Reporting** | ReportLab branded report builder with sanitized dynamic text and tables | [pdf_service.py](backend/app/services/pdf_service.py) |
| 6 | **Caching** | SHA-256 content-addressed caching (`analysis_version:language:code`) | [cache_service.py](backend/app/services/cache_service.py) |
| 7 | **LLM & ML Integration** | Pydantic-validated OpenAI/Groq explanation + deterministic fallback + token/cost logging + scikit-learn risk model | [llm_service.py](backend/app/services/llm_service.py), [llm_usage_service.py](backend/app/services/llm_usage_service.py), [risk_model.py](backend/app/ml/risk_model.py) |

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 14 (App Router), TypeScript, Tailwind CSS, Recharts |
| **Backend** | FastAPI, SQLAlchemy, Pydantic v2, PyJWT, HTTPX, python-multipart |
| **Analysis & ML** | Python `ast`, Radon, scikit-learn (`LogisticRegression`), NumPy |
| **Reporting & DB** | ReportLab (PDF), SQLite (default `backend/pylens.db`) / PostgreSQL |
| **Testing** | pytest (52 tests), ESLint, Next.js production build |

---

## API Reference

All `/api/analysis*` endpoints require `Authorization: Bearer <token>` and enforce per-user ownership checks.

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Create user account and return JWT |
| `POST` | `/api/auth/login` | Authenticate user and return JWT |
| `POST` | `/api/analysis` | Submit Python code snippet (`202 Accepted`) |
| `POST` | `/api/analysis/upload` | Upload `.py` file with extension, UTF-8, and size validation (`202 Accepted`) |
| `GET` | `/api/analysis` | List authenticated user's analyses |
| `GET` | `/api/analysis/compare?before_id=...&after_id=...` | Compare two completed analyses owned by the user |
| `GET` | `/api/analysis/llm-usage` | Retrieve persisted AI usage logs and aggregated totals |
| `GET` | `/api/analysis/{id}` | Retrieve full analysis detail |
| `GET` | `/api/analysis/{id}/status` | Poll background job status |
| `GET` | `/api/analysis/{id}/report` | Download branded PyLens AI PDF report |
| `GET` | `/health` | Service health check |

Interactive Swagger documentation is available at `http://localhost:8000/docs`.

---

## Quick Start & Environment Setup

### 1. Backend

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend

```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev
```

Open **http://localhost:3000**.

### Environment Variables (`backend/.env`)

Works with zero configuration (local SQLite + deterministic AI fallback). To enable live LLM explanations (e.g., **Groq** or **OpenAI**):

```env
DATABASE_URL=sqlite:///./pylens.db
JWT_SECRET=change-me-to-a-long-random-string
JWT_EXPIRE_MINUTES=1440

# Optional OpenAI-compatible provider (leave OPENAI_API_KEY blank for deterministic fallback)
LLM_PROVIDER=groq
OPENAI_API_KEY=
OPENAI_BASE_URL=https://api.groq.com/openai/v1
OPENAI_MODEL=llama-3.1-8b-instant

# Optional USD pricing per 1,000 tokens (leave blank to record cost as unavailable)
LLM_INPUT_COST_PER_1K_USD=
LLM_OUTPUT_COST_PER_1K_USD=

MAX_CODE_LENGTH_CHARS=50000
MAX_UPLOAD_SIZE_BYTES=262144
```

---

## Testing

```bash
# Backend (from backend/)
.venv\Scripts\pytest.exe -q    # 52 passed

# Frontend (from frontend/)
npm run lint                   # 0 ESLint warnings/errors
npm run build                  # 12 static/dynamic routes compiled
```

---

## Sample Demonstration Workflow

1. Sign up on `/register` and open **Analyze Code** (`/analyze`).
2. Click **Load risky sample** (or upload a `.py` file) → **Analyze code**.
3. Inspect quality score, defect risk, 5 sub-scores, smells, security findings, function risk, and AI explanation; download the PDF report.
4. Return to **Analyze Code**, click **Load clean sample**, and run a second analysis.
5. Open **Compare Results** (`/compare`) to inspect the quality improvement (`+23.6 pts` on the built-in samples) across every sub-score.
6. Check **Overview** (`/dashboard`), **Analysis History** (`/history`), **Reports** (`/reports`), and **Settings** (`/settings`) for charts, PDF downloads, and persisted LLM usage logs.

---

## Attribution

PyLens AI is derived from and builds upon **CodeGuard AI** (`shahan-code/codeguard-ai`), modified and redistributed with permission from the original repository author under the agreed terms. All original core attribution notices are preserved.
