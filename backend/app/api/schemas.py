"""Pydantic request and response schemas with OpenAPI examples and strict limits."""

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class CalculationStepSchema(BaseModel):
    position: int
    digit: int
    weight: int
    raw_product: int
    adjusted_value: int
    running_total: int
    note: str


class AlgorithmInfoSchema(BaseModel):
    key: str
    name: str
    description: str
    min_length: int
    max_length: Optional[int]
    fixed_length: Optional[int]
    default_length: int
    known_weaknesses: List[str]


class ErrorTypeInfoSchema(BaseModel):
    key: str
    label: str
    description: str


class AlgorithmsListResponse(BaseModel):
    algorithms: List[AlgorithmInfoSchema]
    error_types: List[ErrorTypeInfoSchema]


class ValidateRequest(BaseModel):
    algorithm: str = Field(..., min_length=1, max_length=32)
    number: str = Field(..., max_length=128)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {"algorithm": "luhn", "number": "79927398713"},
                {"algorithm": "ean13", "number": "4006381333931"},
            ]
        }
    )


class ValidateResponse(BaseModel):
    is_valid: bool
    algorithm: str
    length: int
    detected_by: Optional[str]
    error_code: Optional[str]
    error_message: Optional[str]
    actual_check_digit: Optional[str]
    expected_check_digit: Optional[str]
    total_sum: Optional[int]
    remainder: Optional[int]
    steps: List[CalculationStepSchema]
    explanation: str


class CheckDigitRequest(BaseModel):
    algorithm: str = Field(..., min_length=1, max_length=32)
    payload: str = Field(..., max_length=128)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {"algorithm": "luhn", "payload": "7992739871"},
                {"algorithm": "ean13", "payload": "400638133393"},
            ]
        }
    )


class CheckDigitResponse(BaseModel):
    algorithm: str
    payload_length: int
    check_digit: str
    complete_number: str
    total_sum: int
    steps: List[CalculationStepSchema]
    explanation: str


class GenerateRequest(BaseModel):
    algorithm: str = Field(..., min_length=1, max_length=32)
    count: int = Field(default=10, ge=1, le=20000)
    length: Optional[int] = Field(default=None, ge=2, le=64)
    seed: Optional[int] = Field(default=None, ge=0, le=2_147_483_647)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {"algorithm": "luhn", "count": 5, "length": 16, "seed": 42},
                {"algorithm": "ean13", "count": 5, "seed": 42},
            ]
        }
    )


class GenerateResponse(BaseModel):
    algorithm: str
    count: int
    length: int
    seed: Optional[int]
    numbers: List[str]


class SimulateRequest(BaseModel):
    algorithm: str = Field(..., min_length=1, max_length=32)
    original_number: str = Field(..., min_length=2, max_length=128)
    error_type: str = Field(..., min_length=1, max_length=40)
    position: Optional[int] = Field(default=None, ge=0, le=128)
    replacement_digit: Optional[str] = Field(default=None, min_length=1, max_length=1)
    seed: Optional[int] = Field(default=None, ge=0, le=2_147_483_647)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "algorithm": "luhn",
                    "original_number": "79927398713",
                    "error_type": "single_substitution",
                    "position": 3,
                    "replacement_digit": "8",
                },
                {
                    "algorithm": "ean13",
                    "original_number": "4006381333931",
                    "error_type": "adjacent_transposition",
                    "position": 4,
                },
            ]
        }
    )


class SimulateResponse(BaseModel):
    algorithm: str
    error_type: str
    original_number: str
    mutated_number: str
    skipped: bool
    skip_reason: Optional[str]
    detected: Optional[bool]
    detected_by: Optional[str]
    positions_affected: List[int]
    change_summary: str
    explanation: str


class BulkExperimentRequest(BaseModel):
    algorithm: str = Field(..., min_length=1, max_length=32)
    sample_count: int = Field(default=500, ge=1, le=10000)
    length: Optional[int] = Field(default=None, ge=2, le=64)
    error_types: Optional[List[str]] = Field(default=None, max_length=10)
    seed: int = Field(default=42, ge=0, le=2_147_483_647)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "algorithm": "luhn",
                    "sample_count": 500,
                    "length": 16,
                    "seed": 42,
                },
                {
                    "algorithm": "ean13",
                    "sample_count": 500,
                    "seed": 42,
                },
            ]
        }
    )


class ErrorTypeStatsSchema(BaseModel):
    algorithm: str
    error_type: str
    attempted_trials: int
    skipped_noop: int
    effective_trials: int
    detected_total: int
    detected_by_check_digit: int
    detected_by_length_check: int
    undetected: int
    detection_rate: float
    check_digit_detection_rate: float
    length_check_detection_rate: float
    ci_95_low: float
    ci_95_high: float


class BulkExperimentResponse(BaseModel):
    experiment_id: str
    algorithm: str
    seed: int
    sample_count: int
    number_length: int
    error_types: List[str]
    per_error_type: List[ErrorTypeStatsSchema]
    overall: Dict[str, Any]
    sample_digest: str


class ExhaustiveExperimentRequest(BaseModel):
    algorithm: str = Field(..., min_length=1, max_length=32)
    number: str = Field(..., min_length=2, max_length=64)

    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {"algorithm": "luhn", "number": "79927398713"},
                {"algorithm": "ean13", "number": "4006381333931"},
            ]
        }
    )


class UndetectedCaseSchema(BaseModel):
    error_type: str
    positions: List[int]
    original_digits: str
    mutated_digits: str
    reason: str


class ExhaustiveExperimentResponse(BaseModel):
    experiment_id: str
    algorithm: str
    number_length: int
    single_substitution: ErrorTypeStatsSchema
    adjacent_transposition: ErrorTypeStatsSchema
    undetected_transpositions: List[UndetectedCaseSchema]
    undetected_substitutions: List[UndetectedCaseSchema]


class ExperimentSummaryItem(BaseModel):
    id: str
    experiment_type: str
    algorithm: str
    seed: Optional[int]
    sample_count: int
    number_length: int
    parameters: Dict[str, Any]
    summary: Dict[str, Any]
    per_error_type: List[ErrorTypeStatsSchema]
    created_at: datetime


class ExperimentListResponse(BaseModel):
    experiments: List[ExperimentSummaryItem]
    count: int


class AnalyticsResponse(BaseModel):
    total_experiments: int
    algorithm_filter: Optional[str]
    by_algorithm_and_error_type: List[Dict[str, Any]]
    report_formats: List[Literal["json", "csv"]] = ["json", "csv"]


class CodePipelineStageSchema(BaseModel):
    stage: str
    summary: str
    lines: List[int]


class CodeTraceResponse(BaseModel):
    operation: str
    algorithm: str
    module_path: str
    symbol: str
    start_line: int
    end_line: int
    highlight_lines: List[int]
    source: str
    pipeline_stages: List[CodePipelineStageSchema]
