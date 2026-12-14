# PyLens AI – Intelligent Python Code Quality & Risk Analyzer

PyLens AI is a full-stack Python code quality, static security, and defect-risk analysis platform. It transforms fragmented linting and manual code review into one unified workspace with deterministic quality scoring, explainable ML risk prediction, before/after revision comparison, validated AI explanations, persistent LLM usage/cost logging, and downloadable PDF reports.

> **Attribution & License Notice:** PyLens AI is derived from and builds upon **CodeGuard AI** (`shahan-code/codeguard-ai`), modified and redistributed with permission from the original repository author under the agreed terms. All original core attribution is preserved.

---

## Problem & Solution

Developers often discover complexity bottlenecks, code smells, and risky patterns late in code review or production. PyLens AI runs a single static analysis pipeline (never executing analyzed code) and delivers:

1. **Overall Code Quality Score (0–100)** + **5 Quality Sub-Scores** (`Maintainability`, `Complexity`, `Security`, `Readability`, `Structure`)
2. **Code Smells & Security Pattern Findings** with severity levels and line numbers
3. **Function-Level Risk Table** pinpointing high-complexity or oversized functions
4. **Explainable ML Defect Risk (`LOW` / `MEDIUM` / `HIGH` / `CRITICAL`)** powered by scikit-learn `LogisticRegression`
5. **Before/After Comparison** to track quality, risk, smell, and security deltas across revisions
6. **Pydantic-Validated AI Explanation** (optional OpenAI/Groq-compatible endpoint with automatic deterministic fallback and persistent token/cost logging)
7. **Branded PyLens AI PDF Reports** via ReportLab

> **Framing Note:** PyLens AI estimates *Predicted Defect Risk* from measurable static code-quality signals using a synthetic-data ML model; it does not claim to predict bugs with certainty or replace a comprehensive security audit.

---

## Architecture

```
┌──────────────────────────────────────────────────────────┐
│                  Next.js 14 Light-Theme UI               │
│ Overview │ Analyze Code │ Compare │ History │ Reports │ Settings
└─────────────────────────────┬────────────────────────────┘
                              │ REST + JWT Bearer
                              ▼
┌──────────────────────────────────────────────────────────┐
│                     FastAPI Backend                      │
│  /api/auth/*   │   /api/analysis/* (upload, compare, pdf)│
└─────────────────────────────┬────────────────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
  Code Metrics          Code Smells        Security Patterns
  (ast + Radon)         (ast rules)         (ast + regex)
        │                     │                     │
        └─────────────────────┼─────────────────────┘
                              ▼
                Deterministic Quality Score
                              │
                              ▼
             scikit-learn Explainable Risk Model
                              │
                              ▼
     Pydantic-Validated LLM Explanation + Usage/Cost Logger
        (OpenAI / Groq / OpenRouter + Deterministic Fallback)
                              │
                              ▼
               SQLite (default) / PostgreSQL
```

---

## Technology Stack

- **Frontend:** Next.js 14 (App Router), TypeScript, Tailwind CSS (light theme design system), Recharts
- **Backend:** FastAPI, SQLAlchemy, Pydantic v2, PyJWT, HTTPX, python-multipart
- **Static Analysis & ML:** Python `ast`, Radon, scikit-learn (`LogisticRegression`), NumPy
- **PDF Reporting:** ReportLab
- **Database:** SQLite by default (`backend/pylens.db`), PostgreSQL-ready via `DATABASE_URL`
- **Testing:** pytest (backend) + ESLint & Next.js production build (frontend)

---

## Main Features

- **Modern Light-Theme Workspace:** Clean off-white canvas, white cards, dark navy typography, indigo accents, and 6-tab navigation (`Overview`, `Analyze Code`, `Compare Results`, `Analysis History`, `Reports`, `Settings`).
- **Interactive Dashboard:** Real database metrics (total analyses, average quality score, high-risk count, detected findings), quality trend chart, risk distribution chart, and recent activity.
- **Analyze Code Workspace:** Paste Python code or upload `.py` files (extension and max-size validated, never executed) plus built-in risky/clean sample loaders.
- **Before/After Comparison:** Compare any two completed analyses owned by the authenticated user across overall score, defect risk, smell count, security finding count, and all 5 sub-scores.
- **LLM Response Validation & Usage Logging:** Enforces Pydantic validation (`LLMExplanationPayload`) and verifies referenced findings/line numbers against real static findings; logs provider, model, token usage (strictly from provider response), latency, configured USD cost, and status in `llm_usage_logs`.
- **SHA-256 Caching & Background Execution:** Non-blocking `202 Accepted` analysis jobs with status polling and instant cache hits on identical code.
- **Branded PDF Reports:** Exportable PyLens AI PDF summaries containing scores, metrics, findings, recommendations, and AI explanation.

---

## Seven Internship Capstone Concepts Mapping

| # | Capstone Concept | Implementation & Source Location |
|---|---|---|
| 1 | **API Endpoints** | [auth_router.py](backend/app/routers/auth_router.py), [analysis_router.py](backend/app/routers/analysis_router.py) |
| 2 | **Database** | [models.py](backend/app/models.py) (`User`, `Analysis`, `AnalysisCache`, `LLMUsageLog`), [database.py](backend/app/database.py) |
| 3 | **Authentication** | [auth.py](backend/app/auth.py) (JWT HS256 + PBKDF2-HMAC-SHA256 password hashing) |
| 4 | **Background Jobs** | [analysis_service.py](backend/app/services/analysis_service.py) (`execute_analysis_job` thread + `QUEUED`/`RUNNING`/`COMPLETED`/`FAILED` status polling) |
| 5 | **PDF Reporting** | [pdf_service.py](backend/app/services/pdf_service.py) (ReportLab branded PDF generator) |
| 6 | **Caching** | [cache_service.py](backend/app/services/cache_service.py) (SHA-256 `analysis_version:language:code` deduplication) |
| 7 | **LLM & ML Integration** | [llm_service.py](backend/app/services/llm_service.py) (Pydantic-validated OpenAI/Groq explanation + deterministic fallback), [llm_usage_service.py](backend/app/services/llm_usage_service.py) (token & cost logging), [risk_model.py](backend/app/ml/risk_model.py) |

---

## API Documentation

All `/api/analysis*` endpoints require `Authorization: Bearer <token>` and enforce per-user ownership isolation.

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/auth/register` | Register account and issue JWT |
| `POST` | `/api/auth/login` | Authenticate user and issue JWT |
| `POST` | `/api/analysis` | Submit Python code snippet (`202 Accepted`) |
| `POST` | `/api/analysis/upload` | Upload `.py` file with extension/size validation (`202 Accepted`) |
| `GET` | `/api/analysis` | List authenticated user's analysis history |
| `GET` | `/api/analysis/compare?before_id=...&after_id=...` | Compare two completed analyses belonging to the user |
| `GET` | `/api/analysis/llm-usage` | Retrieve persisted AI usage logs and totals for the user |
| `GET` | `/api/analysis/{id}` | Retrieve full analysis detail |
| `GET` | `/api/analysis/{id}/status` | Poll background job status |
| `GET` | `/api/analysis/{id}/report` | Download branded PyLens AI PDF report |
| `GET` | `/health` | Service health check |

Interactive OpenAPI docs are available at `http://localhost:8000/docs` when the backend is running.

---

## Installation & Environment Configuration

### 1. Backend Setup

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Example `backend/.env` configuration (works out of the box with no API key using deterministic fallback, or plug in Groq/OpenAI):

```env
DATABASE_URL=sqlite:///./pylens.db
JWT_SECRET=change-me-to-a-long-random-string
JWT_EXPIRE_MINUTES=1440

LLM_PROVIDER=openai-compatible
OPENAI_API_KEY=
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4o-mini

# Optional Groq example:
# LLM_PROVIDER=groq
# OPENAI_API_KEY=gsk_your_groq_key
# OPENAI_BASE_URL=https://api.groq.com/openai/v1
# OPENAI_MODEL=llama-3.1-8b-instant

# Optional USD cost per 1,000 tokens (leave blank if unavailable)
LLM_INPUT_COST_PER_1K_USD=
LLM_OUTPUT_COST_PER_1K_USD=

MAX_CODE_LENGTH_CHARS=50000
MAX_UPLOAD_SIZE_BYTES=262144
```

Start backend:
```bash
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend Setup

```bash
cd frontend
npm install
cp .env.local.example .env.local
npm run dev
```

Open **http://localhost:3000**.

---

## Testing

### Backend (pytest)

```bash
cd backend
.venv\Scripts\pytest.exe -q   # or pytest -q
```

Covers AST metrics, complexity, smell detection, security pattern scanning, deterministic quality scoring, ML risk classification, SHA-256 caching, JWT auth & user isolation, background job lifecycle, PDF generation, Pydantic LLM response validation, token/cost logging, invalid LLM fallback, before/after comparison + access restrictions, and `.py` file upload validation.

### Frontend (lint & production build)

```bash
cd frontend
npm run lint
npm run build
```

---

## Sample Demonstration Workflow

1. Register or sign in on `/login` or `/register`.
2. Open **Analyze Code** (`/analyze`), click **Load risky sample** (or upload a `.py` file), and click **Analyze code**.
3. Watch the background job transition `QUEUED → RUNNING → COMPLETED` and inspect quality score, risk badge, 5 sub-scores, metrics, smells, security findings, function risk, and AI explanation.
4. Click **Download PDF report** to export `pylens-report-<id>.pdf`.
5. Return to **Analyze Code**, load the **clean sample**, and run a second analysis.
6. Open **Compare Results** (`/compare`), select the risky run as *Before* and the clean run as *After*, and inspect the quality improvement deltas.
7. Visit **Overview** (`/dashboard`), **Analysis History** (`/history`), **Reports** (`/reports`), and **Settings** (`/settings`) to review charts, downloadable reports, and persisted AI usage logs.

---

## Screenshots

### Overview Dashboard (`/dashboard`)
![PyLens AI Overview Dashboard](docs/screenshots/overview-dashboard.png)

### Analyze Code Workspace (`/analyze`)
![PyLens AI Analyze Code Workspace](docs/screenshots/analyze-code.png)

### Analysis Results (`/analysis/[id]`)
![PyLens AI Analysis Results](docs/screenshots/analysis-results.png)

### Before / After Comparison (`/compare`)
![PyLens AI Before After Comparison](docs/screenshots/compare-results.png)

### Settings & AI Usage Logs (`/settings`)
![PyLens AI Settings and AI Usage Logs](docs/screenshots/settings-llm-usage.png)
