"""Pydantic schemas for the Error Detection Confidence & Metrics Engine API."""

from datetime import datetime
from typing import Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


class ConfidenceIntervalSchema(BaseModel):
    sample_size: int
    successes: int
    rate: float
    rate_pct: float
    ci_low: float
    ci_high: float
    ci_low_pct: float
    ci_high_pct: float
    confidence_level: float
    method: str
    sample_adequacy: str
    warning: Optional[str] = None


class RepresentativeExampleSchema(BaseModel):
    error_category: str
    synthetic_original: str
    synthetic_mutated: str
    detected: bool
    detected_by: Optional[str] = None
    positions_affected: List[int] = Field(default_factory=list)
    change_summary: str


class CategoryErrorAnalysisSchema(BaseModel):
    error_category: str
    total_cases_tested: int
    skipped_noop: int
    effective_cases_tested: int
    cases_detected: int
    cases_detected_by_check_digit: int
    cases_detected_by_length_check: int
    cases_undetected: int
    detection_percentage: float
    undetected_error_percentage: float
    check_digit_detection_percentage: float
    length_check_detection_percentage: float
    confidence_interval: ConfidenceIntervalSchema
    representative_detected_examples: List[RepresentativeExampleSchema] = Field(default_factory=list)
    representative_undetected_examples: List[RepresentativeExampleSchema] = Field(default_factory=list)


class SimulationRecordInput(BaseModel):
    """Optional caller-supplied synthetic simulation record for metrics analysis."""

    error_category: str = Field(..., min_length=1, max_length=40)
    original_number: Optional[str] = Field(default=None, max_length=128)
    mutated_number: Optional[str] = Field(default=None, max_length=128)
    is_original_valid: Optional[bool] = None
    original_rejected: bool = False
    detected: Optional[bool] = None
    detected_by: Optional[str] = Field(default=None, max_length=32)
    skipped: bool = False
    positions_affected: List[int] = Field(default_factory=list)
    change_summary: str = ""
    validation_time_ms: Optional[float] = Field(default=None, ge=0.0)


class MetricsAnalyzeRequest(BaseModel):
    algorithm: Optional[str] = Field(default="luhn", min_length=1, max_length=32)
    experiment_id: Optional[str] = Field(default=None, min_length=1, max_length=64)
    error_categories: Optional[List[str]] = Field(default=None, max_length=10)
    sample_size: int = Field(default=200, ge=1, le=10000)
    number_length: Optional[int] = Field(default=None, ge=2, le=64)
    seed: int = Field(default=42, ge=0, le=2_147_483_647)
    persist: bool = False
    simulation_results: Optional[List[SimulationRecordInput]] = Field(default=None, max_length=20000)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "algorithm": "luhn",
                    "error_categories": [
                        "single_substitution",
                        "adjacent_transposition",
                        "non_adjacent_transposition",
                        "double_substitution",
                        "missing_digit",
                        "extra_digit",
                    ],
                    "sample_size": 300,
                    "number_length": 16,
                    "seed": 42,
                }
            ]
        }
    )


class MetricsAnalyzeResponse(BaseModel):
    algorithm: str
    algorithm_version: str
    source: str
    experiment_id: Optional[str] = None
    sample_size: int
    number_length: Optional[int] = None
    seed: Optional[int] = None
    total_test_cases: int
    total_valid_original_numbers: int
    total_errors_introduced: int
    total_errors_detected: int
    total_errors_undetected: int
    skipped_noop_cases: int
    detection_rate_pct: float
    undetected_error_rate_pct: float
    false_acceptance_rate_pct: float
    false_rejection_rate_pct: float
    overall_confidence_interval: ConfidenceIntervalSchema
    error_detection_rate_by_category: Dict[str, float]
    error_detection_rate_by_algorithm: Dict[str, float]
    per_category_analysis: List[CategoryErrorAnalysisSchema]
    execution_time_ms: float
    avg_validation_time_ms: float
    warnings: List[str]
    disclaimer: str


class SummaryAlgorithmBucket(BaseModel):
    algorithm: str
    experiments_count: int
    total_errors_introduced: int
    total_errors_detected: int
    total_errors_undetected: int
    detection_rate_pct: float
    undetected_error_rate_pct: float
    false_acceptance_rate_pct: float
    confidence_interval: ConfidenceIntervalSchema


class SummaryCategoryBucket(BaseModel):
    algorithm: str
    error_category: str
    experiments_count: int
    effective_trials: int
    detected_total: int
    undetected: int
    detection_rate_pct: float
    undetected_error_rate_pct: float
    confidence_interval: ConfidenceIntervalSchema


class MetricsSummaryResponse(BaseModel):
    total_experiments: int
    algorithm_filter: Optional[str] = None
    last_experiment_at: Optional[datetime] = None
    by_algorithm: List[SummaryAlgorithmBucket]
    by_algorithm_and_category: List[SummaryCategoryBucket]
    warnings: List[str]
    disclaimer: str
