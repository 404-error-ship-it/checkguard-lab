"""API integration tests using FastAPI TestClient and in-memory SQLite."""

import csv
import io

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.database.database import Base, create_db_engine, get_db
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


def test_algorithms_endpoint(api_client: TestClient):
    res = api_client.get("/api/v1/algorithms")
    assert res.status_code == 200
    body = res.json()
    algo_keys = {a["key"] for a in body["algorithms"]}
    assert {"luhn", "ean13"}.issubset(algo_keys)
    error_keys = {e["key"] for e in body["error_types"]}
    assert error_keys == {
        "single_substitution",
        "double_substitution",
        "adjacent_transposition",
        "missing_digit",
        "extra_digit",
    }


def test_validate_and_check_digit_endpoints(api_client: TestClient):
    val_ok = api_client.post("/api/v1/validate", json={"algorithm": "luhn", "number": "79927398713"})
    assert val_ok.status_code == 200
    assert val_ok.json()["is_valid"] is True
    assert len(val_ok.json()["steps"]) == 11

    val_bad = api_client.post("/api/v1/validate", json={"algorithm": "ean13", "number": "4006381333932"})
    assert val_bad.status_code == 200
    assert val_bad.json()["is_valid"] is False
    assert val_bad.json()["detected_by"] == "check_digit"

    calc = api_client.post("/api/v1/check-digit", json={"algorithm": "ean13", "payload": "400638133393"})
    assert calc.status_code == 200
    assert calc.json()["check_digit"] == "1"
    assert calc.json()["complete_number"] == "4006381333931"


def test_validate_edge_cases_and_unknown_algorithm(api_client: TestClient):
    # Empty string, whitespace, letters -> structured 200 validation response
    for bad in ["", " 79927398713", "7992abc"]:
        res = api_client.post("/api/v1/validate", json={"algorithm": "luhn", "number": bad})
        assert res.status_code == 200
        assert res.json()["is_valid"] is False
        assert res.json()["error_code"] is not None

    # Unknown algorithm -> structured 404
    unk = api_client.post("/api/v1/validate", json={"algorithm": "mystery", "number": "123456"})
    assert unk.status_code == 404
    assert unk.json()["error"]["code"] == "unknown_algorithm"


def test_oversized_requests_return_422_and_malformed_json_never_500(api_client: TestClient):
    oversized_num = api_client.post(
        "/api/v1/validate",
        json={"algorithm": "luhn", "number": "1" * 200},
    )
    assert oversized_num.status_code == 422

    oversized_gen = api_client.post(
        "/api/v1/generate",
        json={"algorithm": "luhn", "count": 99999, "length": 16},
    )
    assert oversized_gen.status_code == 422

    oversized_bulk = api_client.post(
        "/api/v1/experiments/bulk",
        json={"algorithm": "luhn", "sample_count": 99999, "seed": 1},
    )
    assert oversized_bulk.status_code == 422

    malformed = api_client.post(
        "/api/v1/validate",
        content="{not valid json",
        headers={"Content-Type": "application/json"},
    )
    assert malformed.status_code == 400
    assert malformed.status_code != 500
    assert malformed.json()["error"]["code"] == "malformed_json"


def test_generate_and_simulate_endpoints(api_client: TestClient):
    gen = api_client.post(
        "/api/v1/generate",
        json={"algorithm": "ean13", "count": 5, "seed": 42},
    )
    assert gen.status_code == 200
    numbers = gen.json()["numbers"]
    assert len(numbers) == 5

    sim = api_client.post(
        "/api/v1/simulate",
        json={
            "algorithm": "ean13",
            "original_number": numbers[0],
            "error_type": "missing_digit",
            "position": 2,
        },
    )
    assert sim.status_code == 200
    body = sim.json()
    assert body["detected"] is True
    assert body["detected_by"] == "length_check"


def test_bulk_exhaustive_history_analytics_and_reports_flow(api_client: TestClient):
    bulk = api_client.post(
        "/api/v1/experiments/bulk",
        json={"algorithm": "luhn", "sample_count": 30, "length": 16, "seed": 42},
    )
    assert bulk.status_code == 200
    exp_id = bulk.json()["experiment_id"]

    exh = api_client.post(
        "/api/v1/experiments/exhaustive",
        json={"algorithm": "ean13", "number": "4006381333931"},
    )
    assert exh.status_code == 200
    assert exh.json()["single_substitution"]["attempted_trials"] == 117

    hist = api_client.get("/api/v1/experiments")
    assert hist.status_code == 200
    assert hist.json()["count"] == 2

    analytics = api_client.get("/api/v1/analytics")
    assert analytics.status_code == 200
    assert analytics.json()["total_experiments"] == 2

    rep_json = api_client.get(f"/api/v1/reports/{exp_id}?format=json")
    assert rep_json.status_code == 200
    assert rep_json.json()["experiment_id"] == exp_id

    rep_csv = api_client.get(f"/api/v1/reports/{exp_id}?format=csv")
    assert rep_csv.status_code == 200
    assert "text/csv" in rep_csv.headers["content-type"]
    rows = list(csv.DictReader(io.StringIO(rep_csv.text)))
    assert len(rows) >= 2


def test_openapi_docs_include_examples(api_client: TestClient):
    schema = api_client.get("/openapi.json").json()
    validate_schema = schema["components"]["schemas"]["ValidateRequest"]
    assert "examples" in validate_schema


def test_code_trace_endpoint_returns_live_source(api_client: TestClient):
    res = api_client.get("/api/v1/code-trace?operation=validate&algorithm=luhn")
    assert res.status_code == 200
    body = res.json()
    assert body["symbol"] == "LuhnAlgorithm.validate_digits"
    assert body["module_path"] == "backend/app/algorithms/luhn.py"
    assert "def validate_digits" in body["source"]
    assert len(body["highlight_lines"]) > 0
    assert len(body["pipeline_stages"]) == 3

    bad = api_client.get("/api/v1/code-trace?operation=unknown")
    assert bad.status_code == 422
