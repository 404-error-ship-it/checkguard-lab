"""JSON and CSV report generation from experiment statistics."""

import csv
import io
import json
from datetime import datetime, timezone
from typing import Any, Dict, List


def build_report_payload(
    experiment_id: str,
    experiment_type: str,
    algorithm: str,
    parameters: Dict[str, Any],
    summary: Dict[str, Any],
    per_error_type: List[Dict[str, Any]],
    created_at: str | None = None,
) -> Dict[str, Any]:
    """Assemble a canonical JSON-serializable experiment report (no raw user numbers)."""
    return {
        "report_version": "1.0",
        "experiment_id": experiment_id,
        "experiment_type": experiment_type,
        "algorithm": algorithm,
        "created_at": created_at or datetime.now(timezone.utc).isoformat(),
        "parameters": parameters,
        "summary": summary,
        "per_error_type": per_error_type,
    }


def render_report_json(report_payload: Dict[str, Any]) -> str:
    """Serialize a report dictionary to formatted JSON."""
    return json.dumps(report_payload, indent=2, sort_keys=False)


def render_report_csv(report_payload: Dict[str, Any]) -> str:
    """Serialize per-error-type statistics and overall summary to CSV."""
    output = io.StringIO()
    fieldnames = [
        "experiment_id",
        "experiment_type",
        "algorithm",
        "error_type",
        "attempted_trials",
        "skipped_noop",
        "effective_trials",
        "detected_total",
        "detected_by_check_digit",
        "detected_by_length_check",
        "undetected",
        "detection_rate",
        "check_digit_detection_rate",
        "length_check_detection_rate",
        "ci_95_low",
        "ci_95_high",
    ]
    writer = csv.DictWriter(output, fieldnames=fieldnames)
    writer.writeheader()

    exp_id = report_payload.get("experiment_id", "")
    exp_type = report_payload.get("experiment_type", "")
    algo = report_payload.get("algorithm", "")

    for row in report_payload.get("per_error_type", []):
        writer.writerow(
            {
                "experiment_id": exp_id,
                "experiment_type": exp_type,
                "algorithm": algo,
                "error_type": row.get("error_type", ""),
                "attempted_trials": row.get("attempted_trials", 0),
                "skipped_noop": row.get("skipped_noop", 0),
                "effective_trials": row.get("effective_trials", 0),
                "detected_total": row.get("detected_total", 0),
                "detected_by_check_digit": row.get("detected_by_check_digit", 0),
                "detected_by_length_check": row.get("detected_by_length_check", 0),
                "undetected": row.get("undetected", 0),
                "detection_rate": row.get("detection_rate", 0.0),
                "check_digit_detection_rate": row.get("check_digit_detection_rate", 0.0),
                "length_check_detection_rate": row.get("length_check_detection_rate", 0.0),
                "ci_95_low": row.get("ci_95_low", 0.0),
                "ci_95_high": row.get("ci_95_high", 0.0),
            }
        )

    summary = report_payload.get("summary") or {}
    if summary:
        writer.writerow(
            {
                "experiment_id": exp_id,
                "experiment_type": exp_type,
                "algorithm": algo,
                "error_type": "OVERALL",
                "attempted_trials": summary.get("attempted_trials", 0),
                "skipped_noop": summary.get("skipped_noop", 0),
                "effective_trials": summary.get("effective_trials", 0),
                "detected_total": summary.get("detected_total", 0),
                "detected_by_check_digit": summary.get("detected_by_check_digit", 0),
                "detected_by_length_check": summary.get("detected_by_length_check", 0),
                "undetected": summary.get("undetected", 0),
                "detection_rate": summary.get("detection_rate", 0.0),
                "check_digit_detection_rate": summary.get("check_digit_detection_rate", 0.0),
                "length_check_detection_rate": summary.get("length_check_detection_rate", 0.0),
                "ci_95_low": summary.get("ci_95_low", 0.0),
                "ci_95_high": summary.get("ci_95_high", 0.0),
            }
        )

    return output.getvalue()
