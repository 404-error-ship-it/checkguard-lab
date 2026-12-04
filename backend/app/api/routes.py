"""Thin FastAPI routes delegating all logic to domain services and repositories."""

import json
from dataclasses import asdict
from typing import Literal, Optional

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.algorithms.registry import default_registry
from app.analytics.bulk_runner import ExperimentEngine
from app.api.code_trace import resolve_code_trace
from app.api.schemas import (
    AlgorithmInfoSchema,
    AlgorithmsListResponse,
    AnalyticsResponse,
    BulkExperimentRequest,
    BulkExperimentResponse,
    CalculationStepSchema,
    CheckDigitRequest,
    CheckDigitResponse,
    CodeTraceResponse,
    ErrorTypeInfoSchema,
    ExhaustiveExperimentRequest,
    ExhaustiveExperimentResponse,
    ExperimentListResponse,
    ExperimentSummaryItem,
    GenerateRequest,
    GenerateResponse,
    SimulateRequest,
    SimulateResponse,
    ValidateRequest,
    ValidateResponse,
)
from app.database.database import get_db
from app.database.models import ExperimentRecord
from app.database.repository import (
    compute_stored_analytics,
    get_experiment_or_404,
    get_report_or_404,
    list_experiments,
    save_bulk_experiment,
    save_exhaustive_experiment,
)
from app.generators.number_generator import NumberGenerator
from app.simulator.error_simulator import ErrorSimulator
from app.simulator.models import ErrorType
from app.validators.validator import NumberValidator

router = APIRouter(tags=["check-digit-lab"])

_validator = NumberValidator(registry=default_registry)
_generator = NumberGenerator(registry=default_registry, validator=_validator)
_simulator = ErrorSimulator(validator=_validator)
_engine = ExperimentEngine(
    registry=default_registry,
    validator=_validator,
    generator=_generator,
    simulator=_simulator,
)

_ERROR_TYPE_METADATA = [
    ErrorTypeInfoSchema(
        key=ErrorType.SINGLE_SUBSTITUTION.value,
        label="Single Substitution",
        description="Replace one digit at a chosen or random position with a different digit.",
    ),
    ErrorTypeInfoSchema(
        key=ErrorType.DOUBLE_SUBSTITUTION.value,
        label="Double Substitution",
        description="Replace two distinct digits simultaneously with different digits.",
    ),
    ErrorTypeInfoSchema(
        key=ErrorType.ADJACENT_TRANSPOSITION.value,
        label="Adjacent Transposition",
        description="Swap two neighboring unequal digits (identical swaps are skipped as no-ops).",
    ),
    ErrorTypeInfoSchema(
        key=ErrorType.MISSING_DIGIT.value,
        label="Missing Digit (Deletion)",
        description="Omit one digit from the identifier, reducing its length by 1.",
    ),
    ErrorTypeInfoSchema(
        key=ErrorType.EXTRA_DIGIT.value,
        label="Extra Digit (Insertion)",
        description="Insert an extra digit into the identifier, increasing its length by 1.",
    ),
]


def _serialize_experiment(rec: ExperimentRecord) -> ExperimentSummaryItem:
    return ExperimentSummaryItem(
        id=rec.id,
        experiment_type=rec.experiment_type,
        algorithm=rec.algorithm,
        seed=rec.seed,
        sample_count=rec.sample_count,
        number_length=rec.number_length,
        parameters=json.loads(rec.parameters_json),
        summary=json.loads(rec.summary_json),
        per_error_type=json.loads(rec.per_error_type_json),
        created_at=rec.created_at,
    )


@router.get("/algorithms", response_model=AlgorithmsListResponse, summary="List supported algorithms")
def get_algorithms() -> AlgorithmsListResponse:
    algos = [
        AlgorithmInfoSchema(
            key=a.key,
            name=a.name,
            description=a.description,
            min_length=a.min_length,
            max_length=a.max_length,
            fixed_length=a.fixed_length,
            default_length=a.default_length,
            known_weaknesses=list(a.known_weaknesses),
        )
        for a in default_registry.list_algorithms()
    ]
    return AlgorithmsListResponse(algorithms=algos, error_types=_ERROR_TYPE_METADATA)


@router.post("/validate", response_model=ValidateResponse, summary="Validate a check-digit number")
def validate_endpoint(req: ValidateRequest) -> ValidateResponse:
    res = _validator.validate(req.algorithm, req.number)
    return ValidateResponse(
        is_valid=res.is_valid,
        algorithm=res.algorithm,
        length=res.length,
        detected_by=res.detected_by,
        error_code=res.error_code,
        error_message=res.error_message,
        actual_check_digit=res.actual_check_digit,
        expected_check_digit=res.expected_check_digit,
        total_sum=res.total_sum,
        remainder=res.remainder,
        steps=[CalculationStepSchema(**asdict(s)) for s in res.steps],
        explanation=res.explanation,
    )


@router.post("/check-digit", response_model=CheckDigitResponse, summary="Calculate check digit for payload")
def check_digit_endpoint(req: CheckDigitRequest) -> CheckDigitResponse:
    res = _validator.compute_check_digit(req.algorithm, req.payload)
    return CheckDigitResponse(
        algorithm=res.algorithm,
        payload_length=res.payload_length,
        check_digit=res.check_digit,
        complete_number=res.complete_number,
        total_sum=res.total_sum,
        steps=[CalculationStepSchema(**asdict(s)) for s in res.steps],
        explanation=res.explanation,
    )


@router.post("/generate", response_model=GenerateResponse, summary="Generate synthetic valid numbers")
def generate_endpoint(req: GenerateRequest) -> GenerateResponse:
    numbers = _generator.generate(
        algorithm_key=req.algorithm,
        count=req.count,
        length=req.length,
        seed=req.seed,
    )
    algo = default_registry.get(req.algorithm)
    return GenerateResponse(
        algorithm=algo.key,
        count=len(numbers),
        length=len(numbers[0]),
        seed=req.seed,
        numbers=numbers,
    )


@router.post("/simulate", response_model=SimulateResponse, summary="Simulate a transcription error")
def simulate_endpoint(req: SimulateRequest) -> SimulateResponse:
    res = _simulator.simulate(
        algorithm_key=req.algorithm,
        original_number=req.original_number,
        error_type=req.error_type,
        seed=req.seed,
        position=req.position,
        replacement_digit=req.replacement_digit,
    )
    return SimulateResponse(
        algorithm=res.algorithm,
        error_type=res.error_type.value,
        original_number=res.original_number,
        mutated_number=res.mutated_number,
        skipped=res.skipped,
        skip_reason=res.skip_reason,
        detected=res.detected,
        detected_by=res.detected_by,
        positions_affected=res.positions_affected,
        change_summary=res.change_summary,
        explanation=res.explanation,
    )


@router.post(
    "/experiments/bulk",
    response_model=BulkExperimentResponse,
    summary="Run and persist a reproducible bulk experiment",
)
def run_bulk_experiment_endpoint(
    req: BulkExperimentRequest,
    db: Session = Depends(get_db),
) -> BulkExperimentResponse:
    res = _engine.run_bulk(
        algorithm_key=req.algorithm,
        sample_count=req.sample_count,
        length=req.length,
        error_types=req.error_types,
        seed=req.seed,
    )
    saved = save_bulk_experiment(db, res)
    return BulkExperimentResponse(
        experiment_id=saved.id,
        **res.to_dict(),
    )


@router.post(
    "/experiments/exhaustive",
    response_model=ExhaustiveExperimentResponse,
    summary="Run and persist exhaustive single-substitution and transposition checks",
)
def run_exhaustive_experiment_endpoint(
    req: ExhaustiveExperimentRequest,
    db: Session = Depends(get_db),
) -> ExhaustiveExperimentResponse:
    res = _engine.run_exhaustive(
        algorithm_key=req.algorithm,
        number=req.number,
    )
    saved = save_exhaustive_experiment(db, res)
    return ExhaustiveExperimentResponse(
        experiment_id=saved.id,
        **res.to_dict(),
    )


@router.get("/experiments", response_model=ExperimentListResponse, summary="List persisted experiments")
def list_experiments_endpoint(
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> ExperimentListResponse:
    records = list_experiments(db, limit=limit, offset=offset)
    return ExperimentListResponse(
        experiments=[_serialize_experiment(r) for r in records],
        count=len(records),
    )


@router.get(
    "/experiments/{experiment_id}",
    response_model=ExperimentSummaryItem,
    summary="Get a persisted experiment by ID",
)
def get_experiment_endpoint(
    experiment_id: str,
    db: Session = Depends(get_db),
) -> ExperimentSummaryItem:
    return _serialize_experiment(get_experiment_or_404(db, experiment_id))


@router.get("/analytics", response_model=AnalyticsResponse, summary="Aggregate analytics across stored runs")
def get_analytics_endpoint(
    algorithm: Optional[str] = Query(default=None, max_length=32),
    db: Session = Depends(get_db),
) -> AnalyticsResponse:
    data = compute_stored_analytics(db, algorithm=algorithm)
    return AnalyticsResponse(**data)


@router.get("/reports/{experiment_id}", summary="Download experiment report in JSON or CSV")
def get_report_endpoint(
    experiment_id: str,
    format: Literal["json", "csv"] = Query(default="json"),
    db: Session = Depends(get_db),
) -> Response:
    report = get_report_or_404(db, experiment_id)
    if format == "csv":
        return Response(
            content=report.report_csv,
            media_type="text/csv",
            headers={
                "Content-Disposition": f'attachment; filename="report-{report.experiment_id}.csv"'
            },
        )
    return Response(
        content=report.report_json,
        media_type="application/json",
        headers={
            "Content-Disposition": f'inline; filename="report-{report.experiment_id}.json"'
        },
    )


@router.get(
    "/code-trace",
    response_model=CodeTraceResponse,
    summary="Inspect live backend Python source for an executed operation",
)
def get_code_trace_endpoint(
    operation: str = Query(default="validate", min_length=1, max_length=32),
    algorithm: Optional[str] = Query(default="luhn", max_length=32),
) -> CodeTraceResponse:
    return CodeTraceResponse(**resolve_code_trace(operation=operation, algorithm=algorithm))
