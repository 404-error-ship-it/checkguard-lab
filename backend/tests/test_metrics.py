"""Tests for the Error Detection Confidence & Metrics Engine and its API routes."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.database.database import Base, create_db_engine, get_db
from app.main import app
from app.metrics.calculator import MetricsEngine
from app.metrics.schemas import MetricsAnalyzeRequest, SimulationRecordInput
from app.simulator.error_simulator import ErrorSimulator
from app.simulator.models import ErrorType


@pytest.fixture()
def api_client():
    engine = create_db_engine("sqlite:///:memory:")
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as client:
        yield client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(bind=engine)


def test_non_adjacent_transposition_simulation():
    sim = ErrorSimulator()
    res = sim.simulate(
        "luhn",
        "4539123456789017",
        ErrorType.NON_ADJACENT_TRANSPOSITION,
        seed=7,
    )
    assert res.skipped is False
    assert len(res.positions_affected) == 2
    assert abs(res.positions_affected[0] - res.positions_affected[1]) >= 2
    assert res.mutated_number != res.original_number


def test_metrics_engine_fresh_run_covers_all_six_categories_and_is_reproducible():
    engine = MetricsEngine()
    req = MetricsAnalyzeRequest(
        algorithm="ean13",
        error_categories=[
            "single_substitution",
            "adjacent_transposition",
            "non_adjacent_transposition",
            "multiple_substitution",
            "missing_digit",
            "extra_digit",
        ],
        sample_size=40,
        seed=123,
    )
    res_a = engine.analyze(req)
    res_b = engine.analyze(req)

    assert res_a.total_valid_original_numbers == 40
    assert res_a.false_rejection_rate_pct == 0.0
    assert res_a.total_errors_introduced == res_a.total_errors_detected + res_a.total_errors_undetected
    assert res_a.detection_rate_pct + res_a.undetected_error_rate_pct == pytest.approx(100.0, abs=1e-3)
    assert res_a.false_acceptance_rate_pct == pytest.approx(res_a.undetected_error_rate_pct, abs=1e-3)
    assert len(res_a.per_category_analysis) == 6
    assert res_a.execution_time_ms > 0.0
    assert res_a.avg_validation_time_ms > 0.0

    # Reproducibility of measured counts and rates
    assert res_a.error_detection_rate_by_category == res_b.error_detection_rate_by_category
    assert res_a.total_errors_detected == res_b.total_errors_detected


def test_zero_error_experiment_handles_zero_denominators_safely():
    engine = MetricsEngine()
    res = engine.analyze(
        MetricsAnalyzeRequest(
            algorithm="luhn",
            error_categories=[],
            sample_size=20,
            seed=42,
        )
    )
    assert res.total_errors_introduced == 0
    assert res.detection_rate_pct == 0.0
    assert res.undetected_error_rate_pct == 0.0
    assert res.false_acceptance_rate_pct == 0.0
    assert res.overall_confidence_interval.ci_low == 0.0
    assert res.overall_confidence_interval.ci_high == 0.0
    assert any("zero-error" in w.lower() for w in res.warnings)


def test_false_acceptance_and_false_rejection_calculations_from_supplied_records():
    engine = MetricsEngine()
    records = [
        # 4 valid originals tested, 1 falsely rejected -> FRR = 25%
        # 3 effective errors: 2 detected, 1 accepted -> Detection = 66.6667%, FAR = 33.3333%
        SimulationRecordInput(
            error_category="single_substitution",
            is_original_valid=True,
            original_rejected=False,
            detected=True,
            detected_by="check_digit",
        ),
        SimulationRecordInput(
            error_category="single_substitution",
            is_original_valid=True,
            original_rejected=True,
            detected=True,
            detected_by="check_digit",
        ),
        SimulationRecordInput(
            error_category="adjacent_transposition",
            is_original_valid=True,
            original_rejected=False,
            detected=False,
        ),
        SimulationRecordInput(
            error_category="adjacent_transposition",
            is_original_valid=True,
            original_rejected=False,
            skipped=True,
        ),
    ]
    res = engine.analyze(
        MetricsAnalyzeRequest(
            algorithm="luhn",
            simulation_results=records,
        )
    )
    assert res.total_valid_original_numbers == 4
    assert res.total_errors_introduced == 3
    assert res.total_errors_detected == 2
    assert res.total_errors_undetected == 1
    assert res.skipped_noop_cases == 1
    assert res.detection_rate_pct == pytest.approx(66.6667, abs=1e-2)
    assert res.false_acceptance_rate_pct == pytest.approx(33.3333, abs=1e-2)
    assert res.false_rejection_rate_pct == pytest.approx(25.0, abs=1e-2)
    # Small sample warning because n=3 < 30
    assert len(res.warnings) > 0


def test_metrics_api_analyze_persist_and_summary_flow(api_client: TestClient):
    res = api_client.post(
        "/api/v1/metrics/analyze",
        json={
            "algorithm": "luhn",
            "error_categories": ["single_substitution", "adjacent_transposition"],
            "sample_size": 15,
            "number_length": 16,
            "seed": 42,
            "persist": True,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["experiment_id"] is not None
    assert body["sample_size"] == 15
    # sample_size=15 triggers small-sample warning per category (< 30)
    assert any("small sample size" in w.lower() for w in body["warnings"])
    # Check representative examples exist and use synthetic data
    assert len(body["per_category_analysis"][0]["representative_detected_examples"]) >= 1

    # Analyze by persisted experiment_id
    by_exp = api_client.post(
        "/api/v1/metrics/analyze",
        json={"experiment_id": body["experiment_id"]},
    )
    assert by_exp.status_code == 200
    assert by_exp.json()["source"] == "stored_experiment"
    assert by_exp.json()["detection_rate_pct"] == pytest.approx(body["detection_rate_pct"], abs=1e-2)

    # Summary across persisted experiments
    summary = api_client.get("/api/v1/metrics/summary")
    assert summary.status_code == 200
    s_body = summary.json()
    assert s_body["total_experiments"] == 1
    assert len(s_body["by_algorithm"]) == 1
    assert s_body["by_algorithm"][0]["algorithm"] == "luhn"


def test_metrics_api_validation_errors(api_client: TestClient):
    bad = api_client.post(
        "/api/v1/metrics/analyze",
        json={"algorithm": "luhn", "error_categories": ["nonexistent_error"], "sample_size": 10},
    )
    assert bad.status_code == 422
    assert bad.json()["error"]["code"] == "invalid_error_category"
