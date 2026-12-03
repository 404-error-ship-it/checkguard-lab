"""Tests for the Algorithm Recommendation Engine and POST /api/v1/recommend."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.algorithms.registry import default_registry
from app.database.database import Base, create_db_engine, get_db
from app.main import app
from app.recommendation.compatibility import check_algorithm_compatibility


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


def test_algorithm_compatibility_checks():
    luhn = default_registry.get("luhn")
    ean13 = default_registry.get("ean13")

    assert check_algorithm_compatibility(luhn, "numeric", 16).compatible is True
    assert check_algorithm_compatibility(ean13, "numeric", 16).compatible is False
    assert check_algorithm_compatibility(luhn, "numeric", 13).compatible is True
    assert check_algorithm_compatibility(ean13, "numeric", 13).compatible is True
    assert check_algorithm_compatibility(luhn, "ean13", 13).compatible is False
    assert check_algorithm_compatibility(ean13, "ean13", 13).compatible is True
    assert check_algorithm_compatibility(luhn, "alphanumeric", 13).compatible is False


def test_recommend_evaluates_both_algorithms_for_length_13_and_persists_for_reuse(
    api_client: TestClient,
):
    payload = {
        "identifier_format": "numeric",
        "number_length": 13,
        "error_categories": [
            "single_substitution",
            "adjacent_transposition",
            "non_adjacent_transposition",
            "multiple_substitution",
            "missing_digit",
            "extra_digit",
        ],
        "importance_weights": {
            "single_substitution": 5,
            "adjacent_transposition": 4,
            "multiple_substitution": 3,
            "missing_digit": 2,
        },
        "min_detection_rate": 0.85,
        "benchmark_size": 50,
        "seed": 42,
    }
    res1 = api_client.post("/api/v1/recommend", json=payload)
    assert res1.status_code == 200
    b1 = res1.json()
    assert b1["status"] == "recommended"
    assert b1["recommended_algorithm"] in {"luhn", "ean13"}
    assert len(b1["ranked_algorithms"]) == 2
    assert b1["ranked_algorithms"][0]["rank"] == 1
    assert b1["ranked_algorithms"][1]["rank"] == 2
    assert 0.0 <= b1["overall_detection_score"] <= 100.0
    assert b1["benchmark_metadata"]["stored_benchmarks_reused"] == 0

    # Second identical request should reuse stored SQLite benchmarks
    res2 = api_client.post("/api/v1/recommend", json=payload)
    assert res2.status_code == 200
    b2 = res2.json()
    assert b2["recommended_algorithm"] == b1["recommended_algorithm"]
    assert b2["overall_detection_score"] == b1["overall_detection_score"]
    assert b2["benchmark_metadata"]["stored_benchmarks_reused"] == 2


def test_recommend_rejects_incompatible_format_or_unmet_requirements(api_client: TestClient):
    incompat = api_client.post(
        "/api/v1/recommend",
        json={"identifier_format": "alphanumeric", "benchmark_size": 50},
    )
    assert incompat.status_code == 200
    assert incompat.json()["status"] == "no_compatible_algorithm"
    assert incompat.json()["recommended_algorithm"] is None
    assert len(incompat.json()["incompatible_algorithms"]) == 2

    # Impossible minimum detection rate (100% on double substitution)
    unmet = api_client.post(
        "/api/v1/recommend",
        json={
            "identifier_format": "numeric",
            "number_length": 16,
            "error_categories": ["double_substitution"],
            "min_detection_rate": 1.0,
            "benchmark_size": 50,
            "seed": 42,
        },
    )
    assert unmet.status_code == 200
    assert unmet.json()["status"] == "requirements_not_met"
    assert unmet.json()["recommended_algorithm"] is None
    assert "requirements" in unmet.json()["explanation"].lower()


def test_recommend_does_not_recommend_when_benchmark_evidence_is_insufficient(
    api_client: TestClient,
):
    res = api_client.post(
        "/api/v1/recommend",
        json={
            "identifier_format": "numeric",
            "number_length": 16,
            "benchmark_size": 5,
            "use_stored_benchmarks": False,
            "persist_benchmarks": False,
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "insufficient_evidence"
    assert body["recommended_algorithm"] is None
    assert body["recommendation_confidence"]["level"] == "insufficient"
