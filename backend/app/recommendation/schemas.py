"""Pydantic schemas for the Algorithm Recommendation Engine."""

from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class RecommendRequest(BaseModel):
    identifier_format: str = Field(default="numeric", min_length=1, max_length=40)
    number_length: Optional[int] = Field(default=None, ge=1, le=128)
    error_categories: Optional[List[str]] = Field(default=None, max_length=10)
    importance_weights: Dict[str, float] = Field(default_factory=dict)
    min_detection_rate: float = Field(default=0.0, ge=0.0, le=1.0)
    per_category_min_rates: Dict[str, float] = Field(default_factory=dict)
    max_avg_validation_ms: Optional[float] = Field(default=None, gt=0.0)
    benchmark_size: int = Field(default=200, ge=1, le=10000)
    seed: int = Field(default=42, ge=0, le=2_147_483_647)
    use_stored_benchmarks: bool = True
    persist_benchmarks: bool = True

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "identifier_format": "numeric",
                    "number_length": 13,
                    "error_categories": [
                        "single_substitution",
                        "adjacent_transposition",
                        "non_adjacent_transposition",
                        "double_substitution",
                        "missing_digit",
                        "extra_digit",
                    ],
                    "importance_weights": {
                        "single_substitution": 5,
                        "adjacent_transposition": 4,
                        "double_substitution": 3,
                        "missing_digit": 2,
                    },
                    "min_detection_rate": 0.9,
                    "benchmark_size": 200,
                    "seed": 42,
                }
            ]
        }
    )


class CategoryScoreDetail(BaseModel):
    error_category: str
    detection_rate: float
    detection_rate_pct: float
    effective_trials: int
    weight: float
    normalized_weight: float
    weighted_contribution: float
    ci_95_low: float
    ci_95_high: float


class AlgorithmCompatibilitySchema(BaseModel):
    algorithm: str
    algorithm_name: str
    algorithm_version: str
    compatible: bool
    resolved_length: Optional[int] = None
    reason: str


class AlgorithmRecommendationCandidate(BaseModel):
    algorithm: str
    algorithm_name: str
    algorithm_version: str
    rank: Optional[int] = None
    compatible: bool
    compatibility_reason: str
    resolved_length: int
    meets_requirements: bool
    unmet_reasons: List[str] = Field(default_factory=list)
    weighted_score: float
    overall_detection_rate: float
    overall_detection_rate_pct: float
    detection_rate_by_category: Dict[str, CategoryScoreDetail]
    weight_contributions: Dict[str, float]
    benchmark_sample_size: int
    benchmark_source: Literal["stored", "fresh_simulation"]
    experiment_id: Optional[str] = None
    execution_time_ms: float
    avg_validation_time_ms: float
    limitations: List[str] = Field(default_factory=list)


class RecommendationConfidenceSchema(BaseModel):
    level: Literal["high", "moderate", "low", "insufficient"]
    benchmark_coverage: float
    total_effective_trials: int
    min_category_trials: int
    minimum_required_trials_per_category: int
    note: str


class BenchmarkMetadataSchema(BaseModel):
    seed: int
    requested_benchmark_size: int
    error_categories: List[str]
    importance_weights: Dict[str, float]
    stored_benchmarks_reused: int
    total_execution_time_ms: float


class RecommendResponse(BaseModel):
    status: Literal[
        "recommended",
        "no_compatible_algorithm",
        "requirements_not_met",
        "insufficient_evidence",
    ]
    recommended_algorithm: Optional[str] = None
    recommended_algorithm_name: Optional[str] = None
    overall_detection_score: Optional[float] = None
    ranked_algorithms: List[AlgorithmRecommendationCandidate] = Field(default_factory=list)
    incompatible_algorithms: List[AlgorithmCompatibilitySchema] = Field(default_factory=list)
    explanation: str
    weight_impact_summary: str
    algorithm_limitations: List[str] = Field(default_factory=list)
    recommendation_confidence: RecommendationConfidenceSchema
    benchmark_metadata: BenchmarkMetadataSchema
    disclaimer: str
