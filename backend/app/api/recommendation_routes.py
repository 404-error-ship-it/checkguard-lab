"""FastAPI routes for the Algorithm Recommendation Engine."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.database.database import get_db
from app.recommendation.engine import RecommendationEngine
from app.recommendation.schemas import RecommendRequest, RecommendResponse

router = APIRouter(tags=["recommendation"])

_recommendation_engine = RecommendationEngine()


@router.post(
    "/recommend",
    response_model=RecommendResponse,
    summary="Recommend the best-fit check-digit algorithm from measured benchmarks",
)
def recommend_algorithm_endpoint(
    req: RecommendRequest,
    db: Session = Depends(get_db),
) -> RecommendResponse:
    return _recommendation_engine.recommend(req, db=db)
