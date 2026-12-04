"""FastAPI routes and Pydantic schemas for the Smart Error Pattern Analyzer."""

from typing import Dict, List, Literal, Optional

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.analytics.pattern_analyzer import SmartPatternAnalyzer, TrialOutcome
from app.database.database import get_db

router = APIRouter(tags=["pattern-analyzer"])
_analyzer = SmartPatternAnalyzer()


class CategoryMetricSchema(BaseModel):
    total_tested: int
    errors_detected: int
    errors_passed: int
    skipped_noop: int
    detection_percentage: float
    missed_percentage: float


class CombinedCategoryStatSchema(CategoryMetricSchema):
    error_type: str
    label: str


class AlgorithmCategoryComparisonSchema(BaseModel):
    error_type: str
    label: str
    luhn: Optional[CategoryMetricSchema] = None
    ean13: Optional[CategoryMetricSchema] = None
    winner: Optional[Literal["luhn", "ean13", "tie"]] = None
    delta_pct: float = 0.0


class SmartInsightSchema(BaseModel):
    kind: Literal["strength", "weakness", "comparison", "recommendation"]
    title: str
    detail: str
    metric_label: str


class TrialOutcomeInput(BaseModel):
    algorithm: str = Field(..., min_length=1, max_length=32)
    error_type: str = Field(..., min_length=1, max_length=64)
    detected: Optional[bool] = None
    skipped: bool = False


class PatternAnalyzeRequest(BaseModel):
    algorithms: Optional[List[str]] = Field(default=None)
    sample_count: int = Field(default=200, ge=1, le=5000)
    number_length: Optional[int] = Field(default=13, ge=2, le=64)
    error_categories: Optional[List[str]] = Field(default=None)
    seed: int = Field(default=42, ge=0, le=2_147_483_647)
    persist: bool = True
    outcomes: Optional[List[TrialOutcomeInput]] = Field(default=None, max_length=50000)


class PatternAnalysisResponse(BaseModel):
    status: Literal["ready", "empty"]
    source: str
    experiments_analyzed: int
    experiment_ids: List[str]
    algorithms_compared: List[str]
    categories: List[CombinedCategoryStatSchema]
    algorithm_comparison: List[AlgorithmCategoryComparisonSchema]
    overall_by_algorithm: Dict[str, CategoryMetricSchema]
    overall_winner: Optional[Literal["luhn", "ean13", "tie"]] = None
    insights: List[SmartInsightSchema]


@router.get(
    "/patterns/summary",
    response_model=PatternAnalysisResponse,
    summary="Analyze stored experiments across error pattern categories with algorithm comparison and insights",
)
def get_pattern_summary_endpoint(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
) -> PatternAnalysisResponse:
    result = _analyzer.summarize_stored_experiments(db=db, limit=limit)
    return PatternAnalysisResponse(**result)


@router.post(
    "/patterns/analyze",
    response_model=PatternAnalysisResponse,
    summary="Run side-by-side error pattern analysis or analyze supplied simulation outcomes",
)
def analyze_patterns_endpoint(
    req: PatternAnalyzeRequest,
    db: Session = Depends(get_db),
) -> PatternAnalysisResponse:
    if req.outcomes is not None:
        outcomes = [
            TrialOutcome(
                algorithm=o.algorithm,
                error_type=o.error_type,
                detected=o.detected,
                skipped=o.skipped,
            )
            for o in req.outcomes
        ]
        result = _analyzer.analyze_outcomes(outcomes=outcomes, categories=req.error_categories)
        return PatternAnalysisResponse(**result)

    result = _analyzer.run_comparison_analysis(
        db=db,
        algorithms=req.algorithms,
        sample_count=req.sample_count,
        number_length=req.number_length,
        categories=req.error_categories,
        seed=req.seed,
        persist=req.persist,
    )
    return PatternAnalysisResponse(**result)
