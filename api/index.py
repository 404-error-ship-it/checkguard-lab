"""Vercel serverless entrypoint exposing the FastAPI application."""

import sys
from pathlib import Path

BACKEND_DIR = str(Path(__file__).resolve().parent.parent / "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from app.database.database import init_db  # noqa: E402
from app.main import app  # noqa: E402, F401

init_db()
