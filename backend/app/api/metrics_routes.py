"""FastAPI routes for the Error Detection Confidence & Metrics Engine."""

from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database.database import get_db
from app.metrics.calculator import MetricsEngine
from app.metrics.schemas import (
    MetricsAnalyzeRequest,
    MetricsAnalyzeResponse,
    MetricsSummaryResponse,
)

router = APIRouter(tags=["metrics"])

_metrics_engine = MetricsEngine()


@router.post(
    "/metrics/analyze",
    response_model=MetricsAnalyzeResponse,
    summary="Run or analyze controlled error simulations with statistical confidence intervals",
)
def analyze_metrics_endpoint(
    req: MetricsAnalyzeRequest,
    db: Session = Depends(get_db),
) -> MetricsAnalyzeResponse:
    return _metrics_engine.analyze(req, db=db)


@router.get(
    "/metrics/summary",
    response_model=MetricsSummaryResponse,
    summary="Aggregate statistical metrics and confidence intervals across stored experiments",
)
def metrics_summary_endpoint(
    algorithm: Optional[str] = Query(default=None, max_length=32),
    db: Session = Depends(get_db),
) -> MetricsSummaryResponse:
    return _metrics_engine.summarize_history(db=db, algorithm=algorithm)
