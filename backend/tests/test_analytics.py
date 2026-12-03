"""Tests for bulk simulation reproducibility, statistical rates, and JSON/CSV reports."""

import csv
import io
import json

import pytest

from app.analytics.bulk_runner import ExperimentEngine
from app.analytics.report_generator import (
    build_report_payload,
    render_report_csv,
    render_report_json,
)
from app.analytics.statistics import (
    aggregate_simulation_results,
    safe_rate,
    wilson_confidence_interval,
)
from app.simulator.models import ErrorType


@pytest.fixture
def engine() -> ExperimentEngine:
    return ExperimentEngine()


def test_same_seed_reproduces_identical_bulk_results(engine: ExperimentEngine):
    run_a = engine.run_bulk("luhn", sample_count=100, length=16, seed=999)
    run_b = engine.run_bulk("luhn", sample_count=100, length=16, seed=999)
    assert run_a.to_dict() == run_b.to_dict()


def test_different_seed_changes_samples(engine: ExperimentEngine):
    run_a = engine.run_bulk("ean13", sample_count=100, seed=101)
    run_b = engine.run_bulk("ean13", sample_count=100, seed=202)
    assert run_a.sample_digest != run_b.sample_digest


def test_bulk_double_substitution_roughly_90_percent_and_ean13_length_checks(
    engine: ExperimentEngine,
):
    luhn_res = engine.run_bulk(
        "luhn",
        sample_count=1500,
        length=16,
        error_types=[ErrorType.SINGLE_SUBSTITUTION, ErrorType.DOUBLE_SUBSTITUTION],
        seed=42,
    )
    luhn_by_type = {s.error_type: s for s in luhn_res.per_error_type}
    assert luhn_by_type["single_substitution"].detection_rate == 1.0
    assert 0.85 <= luhn_by_type["double_substitution"].detection_rate <= 0.95

    ean_res = engine.run_bulk(
        "ean13",
        sample_count=1500,
        error_types=[
            ErrorType.SINGLE_SUBSTITUTION,
            ErrorType.DOUBLE_SUBSTITUTION,
            ErrorType.MISSING_DIGIT,
            ErrorType.EXTRA_DIGIT,
        ],
        seed=42,
    )
    ean_by_type = {s.error_type: s for s in ean_res.per_error_type}
    assert ean_by_type["single_substitution"].detection_rate == 1.0
    assert 0.85 <= ean_by_type["double_substitution"].detection_rate <= 0.95

    # Missing/extra digits on EAN-13 must be 100% detected by length_check,
    # NOT mixed into check_digit_detection_rate!
    for key in ("missing_digit", "extra_digit"):
        stat = ean_by_type[key]
        assert stat.detection_rate == 1.0
        assert stat.length_check_detection_rate == 1.0
        assert stat.check_digit_detection_rate == 0.0


def test_rate_calculation_handles_zero_errors_without_crashing():
    assert safe_rate(0, 0) == 0.0
    assert safe_rate(5, 0) == 0.0
    assert wilson_confidence_interval(0, 0) == (0.0, 0.0)

    empty_stats = aggregate_simulation_results("luhn", "single_substitution", [])
    assert empty_stats.attempted_trials == 0
    assert empty_stats.effective_trials == 0
    assert empty_stats.detection_rate == 0.0
    assert empty_stats.check_digit_detection_rate == 0.0


def test_json_and_csv_report_generation(engine: ExperimentEngine):
    bulk = engine.run_bulk("ean13", sample_count=25, seed=7)
    payload = build_report_payload(
        experiment_id="exp-test-1",
        experiment_type="bulk",
        algorithm=bulk.algorithm,
        parameters={"sample_count": bulk.sample_count, "seed": bulk.seed},
        summary=bulk.overall,
        per_error_type=[s.to_dict() for s in bulk.per_error_type],
    )

    json_str = render_report_json(payload)
    parsed = json.loads(json_str)
    assert parsed["experiment_id"] == "exp-test-1"
    assert len(parsed["per_error_type"]) == len(bulk.per_error_type)

    csv_str = render_report_csv(payload)
    rows = list(csv.DictReader(io.StringIO(csv_str)))
    # 5 error types + 1 OVERALL row
    assert len(rows) == 6
    assert rows[-1]["error_type"] == "OVERALL"
