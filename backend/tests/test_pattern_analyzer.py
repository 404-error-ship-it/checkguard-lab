"""Unit and API integration tests for the Smart Error Pattern Analyzer."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.analytics.pattern_analyzer import (
    SmartPatternAnalyzer,
    TrialOutcome,
    compute_category_metrics,
)
from app.database.database import Base, create_db_engine, get_db
from app.exceptions import InvalidInputError, UnknownAlgorithmError
from app.main import app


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


def test_detection_and_missed_rate_calculation():
    outcomes = [
        TrialOutcome("luhn", "single_substitution", detected=True),
        TrialOutcome("luhn", "single_substitution", detected=True),
        TrialOutcome("luhn", "single_substitution", detected=True),
        TrialOutcome("luhn", "single_substitution", detected=False),
        # No-op skipped trials must be excluded from effective total_tested
        TrialOutcome("luhn", "single_substitution", detected=None, skipped=True),
    ]
    metrics = compute_category_metrics("single_substitution", outcomes)
    assert metrics["total_tested"] == 4
    assert metrics["errors_detected"] == 3
    assert metrics["errors_passed"] == 1
    assert metrics["skipped_noop"] == 1
    assert metrics["detection_percentage"] == 75.0
    assert metrics["missed_percentage"] == 25.0


def test_error_category_grouping_and_algorithm_comparison():
    analyzer = SmartPatternAnalyzer()
    outcomes = [
        # Single substitution: both catch 2/2 -> tie (100%)
        TrialOutcome("luhn", "single_substitution", detected=True),
        TrialOutcome("luhn", "single_substitution", detected=True),
        TrialOutcome("ean13", "single_substitution", detected=True),
        TrialOutcome("ean13", "single_substitution", detected=True),
        # Double substitution: Luhn 1/2 (50%), EAN-13 2/2 (100%) -> EAN-13 wins
        TrialOutcome("luhn", "double_substitution", detected=True),
        TrialOutcome("luhn", "double_substitution", detected=False),
        TrialOutcome("ean13", "double_substitution", detected=True),
        TrialOutcome("ean13", "double_substitution", detected=True),
        # Adjacent transposition: Luhn 2/2 (100%), EAN-13 1/2 (50%) -> Luhn wins
        TrialOutcome("luhn", "adjacent_transposition", detected=True),
        TrialOutcome("luhn", "adjacent_transposition", detected=True),
        TrialOutcome("ean13", "adjacent_transposition", detected=True),
        TrialOutcome("ean13", "adjacent_transposition", detected=False),
        # Missing digit: Luhn 1/2 (50%), EAN-13 2/2 (100%) -> EAN-13 wins
        TrialOutcome("luhn", "missing_digit", detected=True),
        TrialOutcome("luhn", "missing_digit", detected=False),
        TrialOutcome("ean13", "missing_digit", detected=True),
        TrialOutcome("ean13", "missing_digit", detected=True),
        # Extra digit: Luhn 2/2 (100%), EAN-13 2/2 (100%) -> tie
        TrialOutcome("luhn", "extra_digit", detected=True),
        TrialOutcome("luhn", "extra_digit", detected=True),
        TrialOutcome("ean13", "extra_digit", detected=True),
        TrialOutcome("ean13", "extra_digit", detected=True),
    ]

    report = analyzer.analyze_outcomes(outcomes)
    assert report["status"] == "ready"
    assert len(report["categories"]) == 5

    comp_by_type = {c["error_type"]: c for c in report["algorithm_comparison"]}
    assert comp_by_type["single_substitution"]["winner"] == "tie"
    assert comp_by_type["double_substitution"]["winner"] == "ean13"
    assert comp_by_type["adjacent_transposition"]["winner"] == "luhn"
    assert comp_by_type["missing_digit"]["winner"] == "ean13"
    assert comp_by_type["extra_digit"]["winner"] == "tie"

    # Luhn overall: 8/10 = 80%; EAN-13 overall: 9/10 = 90% -> EAN-13 overall winner
    assert report["overall_by_algorithm"]["luhn"]["detection_percentage"] == 80.0
    assert report["overall_by_algorithm"]["ean13"]["detection_percentage"] == 90.0
    assert report["overall_winner"] == "ean13"
    assert len(report["insights"]) >= 3


def test_empty_experiment_results():
    analyzer = SmartPatternAnalyzer()
    report = analyzer.analyze_outcomes([])
    assert report["status"] == "empty"
    assert report["experiments_analyzed"] == 0
    assert len(report["categories"]) == 5
    for cat in report["categories"]:
        assert cat["total_tested"] == 0
        assert cat["detection_percentage"] == 0.0
        assert cat["missed_percentage"] == 0.0
    assert report["overall_winner"] is None
    assert report["insights"][0]["title"] == "No Experiment Data Yet"


def test_invalid_input_handling_in_service():
    analyzer = SmartPatternAnalyzer()

    with pytest.raises(InvalidInputError):
        analyzer.resolve_categories(["unknown_category"])

    with pytest.raises(InvalidInputError):
        analyzer.run_comparison_analysis(db=None, algorithms=[])

    with pytest.raises(UnknownAlgorithmError):
        analyzer.run_comparison_analysis(db=None, algorithms=["nonexistent"])

    with pytest.raises(InvalidInputError):
        analyzer.run_comparison_analysis(
            db=None,
            algorithms=["ean13"],
            number_length=16,
            persist=False,
        )


def test_pattern_analyzer_api_flow_and_empty_db(api_client: TestClient):
    # Empty database returns clean empty report
    empty_res = api_client.get("/api/v1/patterns/summary")
    assert empty_res.status_code == 200
    empty_body = empty_res.json()
    assert empty_body["status"] == "empty"
    assert empty_body["experiments_analyzed"] == 0

    # Run real head-to-head comparison via API and persist to SQLite
    run_res = api_client.post(
        "/api/v1/patterns/analyze",
        json={
            "algorithms": ["luhn", "ean13"],
            "sample_count": 40,
            "number_length": 13,
            "seed": 42,
            "persist": True,
        },
    )
    assert run_res.status_code == 200
    body = run_res.json()
    assert body["status"] == "ready"
    assert body["source"] == "fresh_simulation"
    assert body["experiments_analyzed"] == 2
    assert len(body["experiment_ids"]) == 2
    assert body["overall_winner"] in ("luhn", "ean13", "tie")
    assert len(body["categories"]) == 5
    assert len(body["insights"]) >= 3

    # Verify stored summary now aggregates the persisted experiments
    stored_res = api_client.get("/api/v1/patterns/summary")
    assert stored_res.status_code == 200
    stored_body = stored_res.json()
    assert stored_body["status"] == "ready"
    assert stored_body["experiments_analyzed"] == 2

    # Invalid error category via API returns structured 422
    bad_res = api_client.post(
        "/api/v1/patterns/analyze",
        json={"error_categories": ["not_a_real_error"]},
    )
    assert bad_res.status_code == 422
