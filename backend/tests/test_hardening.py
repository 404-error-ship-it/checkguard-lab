"""Phase 8 hardening tests: log redaction, edge cases, and error boundaries."""

import io
import logging

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.algorithms.registry import default_registry
from app.database.database import Base, create_db_engine, get_db
from app.exceptions import InvalidInputError
from app.logging_config import RedactSensitiveNumbersFilter
from app.main import app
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


def test_logging_filter_redacts_long_digit_sequences():
    stream = io.StringIO()
    handler = logging.StreamHandler(stream)
    handler.addFilter(RedactSensitiveNumbersFilter())

    test_logger = logging.getLogger("test.redaction")
    test_logger.handlers.clear()
    test_logger.propagate = False
    test_logger.setLevel(logging.INFO)
    test_logger.addHandler(handler)

    test_logger.info("User checked 79927398713 and arg %s", "4006381333931")
    output = stream.getvalue()
    assert "79927398713" not in output
    assert "4006381333931" not in output
    assert "[REDACTED_DIGITS]" in output


def test_registry_has_helper():
    assert default_registry.has("luhn") is True
    assert default_registry.has("EAN13") is True
    assert default_registry.has("nonexistent") is False


def test_simulator_edge_cases():
    sim = ErrorSimulator()
    # Explicit identical replacement digit -> skipped no-op
    noop_sub = sim.simulate(
        "luhn",
        "79927398713",
        ErrorType.SINGLE_SUBSTITUTION,
        position=0,
        replacement_digit="7",
    )
    assert noop_sub.skipped is True
    assert noop_sub.detected is None

    # Invalid error type / invalid position / invalid replacement digit
    with pytest.raises(InvalidInputError):
        sim.simulate("luhn", "79927398713", "not_a_real_error")
    with pytest.raises(InvalidInputError):
        sim.simulate("luhn", "79927398713", ErrorType.SINGLE_SUBSTITUTION, position=99)
    with pytest.raises(InvalidInputError):
        sim.simulate("luhn", "79927398713", ErrorType.SINGLE_SUBSTITUTION, replacement_digit="x")
    with pytest.raises(InvalidInputError):
        sim.simulate("luhn", "79927398713", ErrorType.EXTRA_DIGIT, position=99)


def test_api_404_and_validation_edge_cases(api_client: TestClient):
    assert api_client.get("/api/v1/experiments/nonexistent-id").status_code == 404
    assert api_client.get("/api/v1/reports/nonexistent-id").status_code == 404

    bad_bulk = api_client.post(
        "/api/v1/experiments/bulk",
        json={"algorithm": "luhn", "sample_count": 10, "error_types": ["bogus"], "seed": 1},
    )
    assert bad_bulk.status_code == 422

    bad_exh = api_client.post(
        "/api/v1/experiments/exhaustive",
        json={"algorithm": "ean13", "number": "4006381333932"},
    )
    assert bad_exh.status_code == 422

    # Filtered analytics works even when empty
    filtered = api_client.get("/api/v1/analytics?algorithm=ean13")
    assert filtered.status_code == 200
    assert filtered.json()["total_experiments"] == 0
