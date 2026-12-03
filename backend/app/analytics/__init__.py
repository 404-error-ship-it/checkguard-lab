"""Analytics, exhaustive enumeration, and reporting package."""

from app.analytics.bulk_runner import BulkExperimentResult, ExhaustiveResult, ExperimentEngine
from app.analytics.report_generator import (
    build_report_payload,
    render_report_csv,
    render_report_json,
)
from app.analytics.statistics import (
    ErrorTypeStatistics,
    aggregate_simulation_results,
    safe_rate,
    summarize_overall,
    wilson_confidence_interval,
)

__all__ = [
    "BulkExperimentResult",
    "ErrorTypeStatistics",
    "ExhaustiveResult",
    "ExperimentEngine",
    "aggregate_simulation_results",
    "build_report_payload",
    "render_report_csv",
    "render_report_json",
    "safe_rate",
    "summarize_overall",
    "wilson_confidence_interval",
]
