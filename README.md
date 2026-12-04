# Check-Digit Error Detection Lab

An interactive laboratory and reproducible benchmarking platform for studying how check-digit algorithms (**Luhn Mod-10**, **EAN-13**, plus extensible registry support) detect or miss human transcription errors.

**Live App:** [https://checkguard-lab.vercel.app](https://checkguard-lab.vercel.app)  
**API Docs (Swagger):** [https://checkguard-lab.vercel.app/docs](https://checkguard-lab.vercel.app/docs)

## Architecture Overview

### Backend (`backend/app/`)
- `config.py` — Typed `pydantic-settings` configuration, resource guardrails (`max_input_length`, `max_bulk_count`, `max_batch_trials`), CORS origins, and database URL.
- `exceptions.py` — Domain exceptions (`UnknownAlgorithmError`, `InvalidInputError`, `ResourceNotFoundError`) and FastAPI JSON error handlers (including sanitized 422 errors and 400 handling for malformed JSON so malformed requests never return 500).
- `logging_config.py` — Structured logging with `RedactSensitiveNumbersFilter` to redact digit sequences of 6+ digits so user-submitted numbers never leak into logs.
- `algorithms/` — Modular check-digit engine (`base.py`, `registry.py`, `luhn.py`, `ean13.py`) returning step-by-step calculation traces without stripping leading zeros.
- `validators/` — Input validation facade (`validator.py`) distinguishing format checks, length checks (`length_check`), and check-digit mismatches (`check_digit`).
- `generators/` — Isolated `random.Random(seed)` synthetic valid identifier generator (`number_generator.py`) that never touches global RNG state.
- `simulator/` — 5-error-type simulation engine (`single_substitution`, `double_substitution`, `adjacent_transposition`, `missing_digit`, `extra_digit`) evaluated strictly through `NumberValidator`, with explicit no-op skipping for identical-digit swaps.
- `analytics/` — Zero-division-safe metrics (`statistics.py`), seeded bulk & exhaustive enumeration runners (`bulk_runner.py`), Smart Error Pattern Analyzer (`pattern_analyzer.py`), and JSON/CSV export (`report_generator.py`).
- `database/` — SQLAlchemy + SQLite persistence (`database.py`, `models.py`, `repository.py`) storing only experiment metadata, aggregate statistics, and reports—**never raw user-entered numbers**.
- `api/` — Thin FastAPI routes (`routes.py`, `pattern_routes.py`, `recommendation_routes.py`, `metrics_routes.py`) and Pydantic schemas (`schemas.py`) with OpenAPI examples.

### Frontend (`frontend/`)
- React + TypeScript + Vite + Tailwind CSS + shadcn/ui-style components + Chart.js (`react-chartjs-2`).
- Contains **zero** validation or check-digit logic: populates algorithms dynamically from `GET /api/v1/algorithms` and delegates all computations to the backend API.

---

## Running Locally

### 1. Backend Setup & Run
```bash
cd backend
python3 -m venv .venv        # or: uv venv .venv --python 3.12
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
- Health check: `http://localhost:8000/api/v1/health`
- Interactive OpenAPI docs: `http://localhost:8000/docs`

### 2. Backend Tests & Coverage
```bash
cd backend
.venv/bin/pytest -q
.venv/bin/pytest --cov=app --cov-report=term-missing
```

### 3. Frontend Setup & Run
```bash
cd frontend
npm install
npm run dev
```
The Vite dev server runs on `http://localhost:5173` and proxies `/api` to `http://localhost:8000` (or uses `VITE_API_BASE_URL`).

### 4. Running with Docker Compose
```bash
docker compose up --build -d
```
- Frontend UI (Nginx + `/api` proxy): `http://localhost:3000`
- Backend API & OpenAPI docs: `http://localhost:8000/docs`
- SQLite data persists in the `lab_data` Docker volume (`/app/data/check_digit_lab.db`).
- Stop containers: `docker compose down`

### 5. Deploying on Vercel
This repository includes [vercel.json](vercel.json) configured with **Vercel Services** to deploy the Vite React frontend (`frontend/`) alongside the FastAPI Python backend (`backend/`, entrypoint `app/main.py`). When `VERCEL=1` is set, SQLite automatically uses `/tmp/check_digit_lab.db` (ephemeral per serverless instance); set `CDL_DATABASE_URL` if you connect an external database.

### 6. End-to-End Demo Script
```bash
cd /path/to/project
backend/.venv/bin/python scripts/demo_e2e.py
```

---

## Smart Error Pattern Analyzer

Evaluates simulated or persisted experiment results across five core human transcription error categories (`single_substitution`, `double_substitution`, `adjacent_transposition`, `missing_digit`, `extra_digit`), computes detection vs. missed-error metrics in the backend, compares **Luhn** against **EAN-13** per category, and generates deterministic rule-based insights without external AI APIs.

### API Endpoints

- **`GET /api/v1/patterns/summary?limit=50`**
  Aggregates stored experiments from SQLite, returning per-category counts (`total_tested`, `errors_detected`, `errors_passed`, `detection_percentage`, `missed_percentage`), Luhn vs. EAN-13 head-to-head comparison (`winner`, `delta_pct`), overall winner, and rule-based `insights`. Returns `status: "empty"` safely when no runs exist.

- **`POST /api/v1/patterns/analyze`**
  Runs deterministic head-to-head simulations across `["luhn", "ean13"]` via `ExperimentEngine` (or analyzes supplied `outcomes`) and returns the full pattern report:
  ```json
  {
    "algorithms": ["luhn", "ean13"],
    "sample_count": 200,
    "number_length": 13,
    "seed": 42,
    "persist": true
  }
  ```

---

## Limitations & Scope Notes
- **Mod-10 Blind Spots**: Both Luhn and EAN-13 use base-10 arithmetic, so neither catches every multi-digit error (~90% on random double substitutions) and both have structural adjacent-transposition blind spots (`09 <-> 90` for Luhn; pairs differing by `5` for EAN-13).
- **Length Check vs Check-Digit Rate**: On fixed-length codes like EAN-13, missing/extra digit errors are caught 100% by `length_check` before check-digit arithmetic runs. Analytics report `check_digit_detection_rate` and `length_check_detection_rate` separately.
- **Privacy Guarantee**: Submitted numbers are processed in-memory and never persisted to SQLite or logged (6+ digit sequences are masked in logs). Exhaustive experiments store only the number length and aggregate pair counts.
- **Concurrency & Scale**: Default SQLite persistence is tuned for local single-node laboratory runs; batch sizes are bounded (`max_bulk_count=20000`, `max_batch_trials=50000`) to keep request latency predictable.
