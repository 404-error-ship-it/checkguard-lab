"""Database persistence, restart durability, report export, and no-raw-number privacy tests."""

from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.orm import sessionmaker

from app.database.database import Base, create_db_engine, get_db, init_db
from app.main import create_app


def test_experiment_persists_across_app_restart_and_never_stores_raw_numbers(tmp_path: Path):
    db_file = tmp_path / "restart_test.db"
    db_url = f"sqlite:///{db_file}"

    # Boot 1: run endpoints against file-backed SQLite
    engine_1 = create_db_engine(db_url)
    init_db(engine_1)
    Session1 = sessionmaker(autocommit=False, autoflush=False, bind=engine_1)

    def override_db_1():
        db = Session1()
        try:
            yield db
        finally:
            db.close()

    app1 = create_app()
    app1.dependency_overrides[get_db] = override_db_1

    sensitive_luhn = "79927398713"
    sensitive_ean = "5901234123457"

    with TestClient(app1) as client1:
        assert client1.post("/api/v1/validate", json={"algorithm": "luhn", "number": sensitive_luhn}).status_code == 200
        assert client1.post("/api/v1/check-digit", json={"algorithm": "luhn", "payload": "7992739871"}).status_code == 200
        assert client1.post(
            "/api/v1/simulate",
            json={
                "algorithm": "luhn",
                "original_number": sensitive_luhn,
                "error_type": "single_substitution",
                "position": 0,
                "replacement_digit": "8",
            },
        ).status_code == 200

        bulk_res = client1.post(
            "/api/v1/experiments/bulk",
            json={"algorithm": "luhn", "sample_count": 20, "length": 16, "seed": 77},
        )
        assert bulk_res.status_code == 200
        bulk_id = bulk_res.json()["experiment_id"]

        exh_res = client1.post(
            "/api/v1/experiments/exhaustive",
            json={"algorithm": "ean13", "number": sensitive_ean},
        )
        assert exh_res.status_code == 200
        exh_id = exh_res.json()["experiment_id"]

    engine_1.dispose()

    # Boot 2: simulate server restart with brand new FastAPI instance and new SQLAlchemy engine
    engine_2 = create_db_engine(db_url)
    Session2 = sessionmaker(autocommit=False, autoflush=False, bind=engine_2)

    def override_db_2():
        db = Session2()
        try:
            yield db
        finally:
            db.close()

    app2 = create_app()
    app2.dependency_overrides[get_db] = override_db_2

    with TestClient(app2) as client2:
        listed = client2.get("/api/v1/experiments")
        assert listed.status_code == 200
        ids = {item["id"] for item in listed.json()["experiments"]}
        assert {bulk_id, exh_id}.issubset(ids)

        fetched = client2.get(f"/api/v1/experiments/{bulk_id}")
        assert fetched.status_code == 200
        assert fetched.json()["seed"] == 77

        rep_json = client2.get(f"/api/v1/reports/{exh_id}?format=json")
        assert rep_json.status_code == 200
        assert rep_json.json()["algorithm"] == "ean13"

        rep_csv = client2.get(f"/api/v1/reports/{exh_id}?format=csv")
        assert rep_csv.status_code == 200
        assert "OVERALL" in rep_csv.text

    # Privacy check: verify raw user-entered numbers NEVER appear in any SQLite table
    with engine_2.connect() as conn:
        tables = [
            row[0]
            for row in conn.execute(
                text("SELECT name FROM sqlite_master WHERE type='table'")
            ).fetchall()
        ]
        assert "experiments" in tables
        assert "reports" in tables
        for table in tables:
            rows = conn.execute(text(f"SELECT * FROM {table}")).fetchall()
            serialized_dump = " ".join(str(col) for row in rows for col in row)
            assert sensitive_luhn not in serialized_dump
            assert "7992739871" not in serialized_dump
            assert sensitive_ean not in serialized_dump

    engine_2.dispose()
