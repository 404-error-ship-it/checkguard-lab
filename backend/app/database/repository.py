"""Repository functions for persisting and querying experiments and reports."""

import json
import uuid
from typing import Any, Dict, List, Optional

from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.algorithms.registry import default_registry
from app.analytics.bulk_runner import BulkExperimentResult, ExhaustiveResult
from app.analytics.report_generator import (
    build_report_payload,
    render_report_csv,
    render_report_json,
)
from app.analytics.statistics import safe_rate, summarize_overall, ErrorTypeStatistics
from app.database.models import ExperimentRecord, ReportRecord
from app.exceptions import ResourceNotFoundError


def save_bulk_experiment(
    db: Session,
    result: BulkExperimentResult,
    algorithm_version: Optional[str] = None,
) -> ExperimentRecord:
    """Persist a bulk experiment and its JSON/CSV reports (zero raw numbers stored)."""
    exp_id = str(uuid.uuid4())
    resolved_version = algorithm_version
    if resolved_version is None and default_registry.has(result.algorithm):
        resolved_version = default_registry.get(result.algorithm).version

    params = {
        "algorithm_version": resolved_version or "1.0.0",
        "seed": result.seed,
        "sample_count": result.sample_count,
        "number_length": result.number_length,
        "error_types": result.error_types,
        "sample_digest": result.sample_digest,
    }
    per_error_list = [s.to_dict() for s in result.per_error_type]

    record = ExperimentRecord(
        id=exp_id,
        experiment_type="bulk",
        algorithm=result.algorithm,
        seed=result.seed,
        sample_count=result.sample_count,
        number_length=result.number_length,
        parameters_json=json.dumps(params),
        summary_json=json.dumps(result.overall),
        per_error_type_json=json.dumps(per_error_list),
    )
    report_payload = build_report_payload(
        experiment_id=exp_id,
        experiment_type="bulk",
        algorithm=result.algorithm,
        parameters=params,
        summary=result.overall,
        per_error_type=per_error_list,
    )
    report_record = ReportRecord(
        experiment_id=exp_id,
        report_json=render_report_json(report_payload),
        report_csv=render_report_csv(report_payload),
    )
    record.report = report_record
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def save_exhaustive_experiment(db: Session, result: ExhaustiveResult) -> ExperimentRecord:
    """Persist an exhaustive experiment without storing any user-entered number."""
    exp_id = str(uuid.uuid4())
    # Never store the user-entered number in parameters or reports.
    params = {
        "number_length": result.number_length,
        "undetected_transposition_pairs": [
            {
                "positions": u.positions,
                "digit_pair": f"{u.original_digits}->{u.mutated_digits}",
            }
            for u in result.undetected_transpositions
        ],
    }
    stats_list: List[ErrorTypeStatistics] = [
        result.single_substitution_stats,
        result.adjacent_transposition_stats,
    ]
    overall = summarize_overall(stats_list)
    per_error_list = [s.to_dict() for s in stats_list]

    record = ExperimentRecord(
        id=exp_id,
        experiment_type="exhaustive",
        algorithm=result.algorithm,
        seed=None,
        sample_count=1,
        number_length=result.number_length,
        parameters_json=json.dumps(params),
        summary_json=json.dumps(overall),
        per_error_type_json=json.dumps(per_error_list),
    )
    report_payload = build_report_payload(
        experiment_id=exp_id,
        experiment_type="exhaustive",
        algorithm=result.algorithm,
        parameters=params,
        summary=overall,
        per_error_type=per_error_list,
    )
    report_record = ReportRecord(
        experiment_id=exp_id,
        report_json=render_report_json(report_payload),
        report_csv=render_report_csv(report_payload),
    )
    record.report = report_record
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def list_experiments(db: Session, limit: int = 50, offset: int = 0) -> List[ExperimentRecord]:
    """Return persisted experiments ordered newest first."""
    return (
        db.query(ExperimentRecord)
        .order_by(desc(ExperimentRecord.created_at))
        .offset(offset)
        .limit(limit)
        .all()
    )


def get_experiment_or_404(db: Session, experiment_id: str) -> ExperimentRecord:
    """Fetch an ExperimentRecord by ID or raise ResourceNotFoundError."""
    record = db.query(ExperimentRecord).filter(ExperimentRecord.id == experiment_id).first()
    if record is None:
        raise ResourceNotFoundError("Experiment", experiment_id)
    return record


def get_report_or_404(db: Session, identifier: str) -> ReportRecord:
    """Fetch a ReportRecord by experiment_id or report id."""
    report = (
        db.query(ReportRecord)
        .filter((ReportRecord.experiment_id == identifier) | (ReportRecord.id == identifier))
        .first()
    )
    if report is None:
        raise ResourceNotFoundError("Report", identifier)
    return report


def compute_stored_analytics(
    db: Session,
    algorithm: Optional[str] = None,
) -> Dict[str, Any]:
    """Aggregate detection statistics across all persisted experiments in SQLite."""
    query = db.query(ExperimentRecord)
    if algorithm:
        query = query.filter(ExperimentRecord.algorithm == algorithm.strip().lower())
    records = query.all()

    buckets: Dict[tuple[str, str], Dict[str, int]] = {}
    for rec in records:
        rows = json.loads(rec.per_error_type_json)
        for row in rows:
            key = (row["algorithm"], row["error_type"])
            if key not in buckets:
                buckets[key] = {
                    "experiments_count": 0,
                    "attempted_trials": 0,
                    "skipped_noop": 0,
                    "effective_trials": 0,
                    "detected_total": 0,
                    "detected_by_check_digit": 0,
                    "detected_by_length_check": 0,
                    "undetected": 0,
                }
            b = buckets[key]
            b["experiments_count"] += 1
            b["attempted_trials"] += int(row.get("attempted_trials", 0))
            b["skipped_noop"] += int(row.get("skipped_noop", 0))
            b["effective_trials"] += int(row.get("effective_trials", 0))
            b["detected_total"] += int(row.get("detected_total", 0))
            b["detected_by_check_digit"] += int(row.get("detected_by_check_digit", 0))
            b["detected_by_length_check"] += int(row.get("detected_by_length_check", 0))
            b["undetected"] += int(row.get("undetected", 0))

    aggregated = []
    for (algo_key, err_key), b in sorted(buckets.items()):
        eff = b["effective_trials"]
        aggregated.append(
            {
                "algorithm": algo_key,
                "error_type": err_key,
                **b,
                "detection_rate": safe_rate(b["detected_total"], eff),
                "check_digit_detection_rate": safe_rate(b["detected_by_check_digit"], eff),
                "length_check_detection_rate": safe_rate(b["detected_by_length_check"], eff),
            }
        )

    return {
        "total_experiments": len(records),
        "algorithm_filter": algorithm,
        "by_algorithm_and_error_type": aggregated,
    }


def find_compatible_bulk_experiment(
    db: Session,
    algorithm: str,
    number_length: int,
    required_error_types: List[str],
    min_sample_count: int,
) -> Optional[ExperimentRecord]:
    """Return the newest persisted bulk experiment satisfying length, coverage, and sample count."""
    records = (
        db.query(ExperimentRecord)
        .filter(
            ExperimentRecord.experiment_type == "bulk",
            ExperimentRecord.algorithm == algorithm.strip().lower(),
            ExperimentRecord.number_length == number_length,
            ExperimentRecord.sample_count >= min_sample_count,
        )
        .order_by(desc(ExperimentRecord.created_at))
        .all()
    )
    required_set = set(required_error_types)
    for rec in records:
        rows = json.loads(rec.per_error_type_json)
        covered = {row["error_type"] for row in rows if int(row.get("effective_trials", 0)) > 0}
        if required_set.issubset(covered):
            return rec
    return None
