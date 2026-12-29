# Kinesia Backend

Backend repository for **Kinesia**, composed of two services:

- **Core API (`api/`)** — NestJS + TypeORM + PostgreSQL 16 (`http://localhost:3000/api/v1`)
- **Sign Recognition Service (`app/`)** — FastAPI + Python 3.12 (`http://localhost:8000`)

## Project Structure

```text
Kinesia_Backend/
├── api/                         # Core API (NestJS + PostgreSQL)
│   ├── docker/postgres/         # PostgreSQL init script (creates kinesia_test DB)
│   ├── docs/                    # Architecture, data model, and API contracts
│   ├── scripts/                 # Migration helper scripts
│   ├── src/
│   │   ├── cli/                 # Content and storage CLI scripts
│   │   ├── config/              # Environment validation and settings
│   │   ├── database/            # TypeORM data source, migrations, and seeds
│   │   ├── modules/             # auth, users, institutions, classrooms, content,
│   │   │                        # legal, progress, audit, health
│   │   ├── shared/              # Shared ports, adapters, and HTTP filters
│   │   └── main.ts
│   ├── test/                    # Unit, architecture, integration, and e2e tests
│   ├── .env.example             # Core API & PostgreSQL env variables
│   ├── docker-compose.yml       # Local PostgreSQL 16 (port 5433)
│   └── package.json
├── app/                         # Sign Recognition Service (FastAPI + Python)
│   ├── api/v1/                  # /health and /v1/recognize endpoints
│   ├── core/                    # Settings (.env) and X-Internal-API-Key auth
│   ├── ml/                      # Landmark normalization, labels, and predictor
│   ├── schemas/                 # Pydantic request/response schemas
│   └── main.py
├── data/                        # Landmark datasets (JSONL)
├── models/                      # ONNX model artifacts (sign_model.onnx, labels.json)
├── scripts/                     # Data collection and model training scripts
├── tests/                       # Pytest test suite
├── .env.example                 # FastAPI service env variables
├── Dockerfile
├── pyproject.toml
├── requirements.txt
├── requirements-dev.txt
└── requirements-ml.txt
```

## Prerequisites

- **Node.js 22** (`>= 22.12.0`) and **npm**
- **Docker** (running, with Docker Compose)
- **Python 3.12**

## Where Environment & Database Variables Live

- **PostgreSQL & Core API:** [`api/.env.example`](api/.env.example)
  - Database variables (`POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_PORT`, `DATABASE_URL`, `DATABASE_MIGRATION_URL`, `DATABASE_SSL`) are read directly by `api/docker-compose.yml` and NestJS from `api/.env`. Set your own password in `api/.env` and keep `POSTGRES_*` aligned with `DATABASE_URL` and `DATABASE_MIGRATION_URL`.
  - Also contains `JWT_ACCESS_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `EMAIL_PROVIDER=console` (logs emails to terminal), and `STORAGE_*` (default `replace-me` values allow local startup; real Backblaze B2 keys are only needed for uploading/reading media).
- **Sign Recognition Service (FastAPI):** [`.env.example`](.env.example)
  - Contains `APP_NAME`, `APP_ENV`, `CORS_ORIGINS`, `INTERNAL_API_KEY`, `PREDICTOR` (`stub` or `model`), `MODEL_PATH`, `LABELS_PATH`, plus the PostgreSQL reference variables (`POSTGRES_*`, `DATABASE_URL`, `DATABASE_MIGRATION_URL`, `DATABASE_SSL`) and optional `STORAGE_*` variables for video extraction scripts.

## Step-by-Step Setup

### 1. Clone the repository

```bash
git clone <repository-url>
cd Kinesia_Backend
```

### 2. Set up PostgreSQL and start the Core API (`api/`)

```bash
cd api
cp .env.example .env
# Edit api/.env with your local POSTGRES_*, DATABASE_URL, DATABASE_MIGRATION_URL, JWT_ACCESS_SECRET, and ADMIN_* values
npm ci
docker compose up -d --wait
npm run migration:run
npm run seed
npm run start:dev
```

### 3. Set up and start the Sign Recognition Service (new terminal at repo root)

**Windows (PowerShell):**
```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
cp .env.example .env
# Edit .env with your INTERNAL_API_KEY
uvicorn app.main:app --reload
```

**macOS / Linux:**
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env
# Edit .env with your INTERNAL_API_KEY
uvicorn app.main:app --reload
```

*(Only if using `PREDICTOR=model` or training scripts, also run `pip install -r requirements-ml.txt`.)*

### 4. Verify everything is running

- **Core API Health:** `http://localhost:3000/api/v1/health`
- **Core API Swagger:** `http://localhost:3000/api/docs`
- **FastAPI Health:** `http://localhost:8000/health`
- **FastAPI Swagger:** `http://localhost:8000/docs`
- **PostgreSQL:** `localhost:${POSTGRES_PORT}` (read from `api/.env`)
- **Local Admin Login (`POST /api/v1/auth/login`):** uses `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `api/.env`

## Tests

**Core API (`api/`):**
```bash
cd api
npm run lint && npm run typecheck
npm run test:cov
npm run test:e2e
```

**Sign Recognition Service (repo root, `.venv` active):**
```bash
ruff check . && ruff format --check .
pytest --cov=app --cov-report=term-missing
```
