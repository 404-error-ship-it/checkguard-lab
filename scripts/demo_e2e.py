#!/usr/bin/env python3
"""End-to-end automated demo script for Check-Digit Error Detection Lab.

Starts an isolated uvicorn backend instance against a temporary SQLite database,
walks through the complete demo flow over HTTP using httpx, prints formatted
results, and cleanly shuts down the server on exit.
"""

from __future__ import annotations

import os
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _wait_for_health(base_url: str, timeout_s: float = 15.0) -> None:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        try:
            resp = httpx.get(f"{base_url}/api/v1/health", timeout=1.0)
            if resp.status_code == 200 and resp.json().get("status") == "ok":
                return
        except httpx.HTTPError:
            pass
        time.sleep(0.25)
    raise RuntimeError(f"Backend at {base_url} did not become healthy within {timeout_s}s.")


def _banner(title: str) -> None:
    print(f"\n{'=' * 72}")
    print(f"  {title}")
    print(f"{'=' * 72}")


def run_demo() -> int:
    repo_root = Path(__file__).resolve().parent.parent
    backend_dir = repo_root / "backend"
    venv_python = backend_dir / ".venv" / "bin" / "python"
    python_exe = str(venv_python if venv_python.exists() else sys.executable)

    port = _find_free_port()
    base_url = f"http://127.0.0.1:{port}"

    with tempfile.TemporaryDirectory(prefix="cdl_demo_") as tmp_dir:
        db_path = Path(tmp_dir) / "demo.db"
        env = os.environ.copy()
        env["CDL_DATABASE_URL"] = f"sqlite:///{db_path}"

        _banner(f"Starting FastAPI backend on {base_url}")
        proc = subprocess.Popen(
            [
                python_exe,
                "-m",
                "uvicorn",
                "app.main:app",
                "--host",
                "127.0.0.1",
                "--port",
                str(port),
                "--log-level",
                "warning",
            ],
            cwd=str(backend_dir),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )

        try:
            _wait_for_health(base_url)
            print(f"Backend healthy at {base_url}/api/v1/health")

            with httpx.Client(base_url=base_url, timeout=30.0) as client:
                # 1. Discover registered algorithms
                _banner("1. Registered Algorithms (GET /api/v1/algorithms)")
                algos = client.get("/api/v1/algorithms").raise_for_status().json()
                for algo in algos["algorithms"]:
                    print(f"- {algo['key']}: {algo['name']} (default_length={algo['default_length']})")

                # 2. Validate known numbers
                _banner("2. Validate a Number (POST /api/v1/validate)")
                for algo_key, num in [
                    ("luhn", "79927398713"),
                    ("ean13", "4006381333931"),
                    ("ean13", "0012345678905"),
                ]:
                    res = client.post(
                        "/api/v1/validate",
                        json={"algorithm": algo_key, "number": num},
                    ).raise_for_status().json()
                    print(
                        f"[{algo_key}] {num} -> valid={res['is_valid']}, "
                        f"check_digit={res['actual_check_digit']}, steps={len(res['steps'])}"
                    )
                assert client.post(
                    "/api/v1/validate",
                    json={"algorithm": "luhn", "number": "79927398713"},
                ).json()["is_valid"] is True

                # 3. Change one digit (single substitution)
                _banner("3. Change One Digit (single_substitution)")
                sub = client.post(
                    "/api/v1/simulate",
                    json={
                        "algorithm": "luhn",
                        "original_number": "79927398713",
                        "error_type": "single_substitution",
                        "position": 3,
                        "replacement_digit": "8",
                    },
                ).raise_for_status().json()
                print(
                    f"{sub['original_number']} -> {sub['mutated_number']} | "
                    f"detected={sub['detected']} ({sub['detected_by']})"
                )
                print(f"Explanation: {sub['explanation']}")
                assert sub["detected"] is True

                # 4. Swap two adjacent digits (detected transposition)
                _banner("4. Swap Two Digits (adjacent_transposition - caught)")
                swap_ok = client.post(
                    "/api/v1/simulate",
                    json={
                        "algorithm": "luhn",
                        "original_number": "79927398713",
                        "error_type": "adjacent_transposition",
                        "position": 1,
                    },
                ).raise_for_status().json()
                print(
                    f"{swap_ok['original_number']} -> {swap_ok['mutated_number']} | "
                    f"detected={swap_ok['detected']} ({swap_ok['detected_by']})"
                )
                print(f"Explanation: {swap_ok['explanation']}")
                assert swap_ok["detected"] is True

                # 5. Show swaps that slip through undetected
                _banner("5. Show Swaps That Slip Through (Blind Spots)")
                luhn_slip = client.post(
                    "/api/v1/simulate",
                    json={
                        "algorithm": "luhn",
                        "original_number": "0900000000000001",
                        "error_type": "adjacent_transposition",
                        "position": 0,
                    },
                ).raise_for_status().json()
                print(
                    f"[Luhn 09<->90] {luhn_slip['original_number']} -> {luhn_slip['mutated_number']} | "
                    f"detected={luhn_slip['detected']} | {luhn_slip['explanation']}"
                )
                assert luhn_slip["detected"] is False

                ean_slip = client.post(
                    "/api/v1/simulate",
                    json={
                        "algorithm": "ean13",
                        "original_number": "4006381333931",
                        "error_type": "adjacent_transposition",
                        "position": 4,
                    },
                ).raise_for_status().json()
                print(
                    f"[EAN-13 diff-5 (38<->83)] {ean_slip['original_number']} -> {ean_slip['mutated_number']} | "
                    f"detected={ean_slip['detected']} | {ean_slip['explanation']}"
                )
                assert ean_slip["detected"] is False

                # 6. Run fixed-seed bulk experiments + exhaustive check
                _banner("6. Run the Lab (Fixed-Seed Bulk Experiment, seed=42)")
                report_ids = []
                for algo_key in ("luhn", "ean13"):
                    bulk = client.post(
                        "/api/v1/experiments/bulk",
                        json={
                            "algorithm": algo_key,
                            "sample_count": 300,
                            "seed": 42,
                        },
                    ).raise_for_status().json()
                    report_ids.append(bulk["experiment_id"])
                    print(
                        f"\nExperiment {bulk['experiment_id']} | algo={bulk['algorithm']} "
                        f"| samples={bulk['sample_count']} | len={bulk['number_length']} | seed={bulk['seed']}"
                    )
                    for row in bulk["per_error_type"]:
                        print(
                            f"  - {row['error_type']:23s} | effective={row['effective_trials']:3d} "
                            f"| skipped={row['skipped_noop']:2d} "
                            f"| overall={row['detection_rate'] * 100:6.2f}% "
                            f"| check_digit={row['check_digit_detection_rate'] * 100:6.2f}% "
                            f"| length_check={row['length_check_detection_rate'] * 100:6.2f}%"
                        )

                exh = client.post(
                    "/api/v1/experiments/exhaustive",
                    json={"algorithm": "ean13", "number": "4006381333931"},
                ).raise_for_status().json()
                print(
                    f"\nExhaustive EAN-13 (4006381333931): "
                    f"single_sub={exh['single_substitution']['detected_total']}/"
                    f"{exh['single_substitution']['effective_trials']} "
                    f"({exh['single_substitution']['detection_rate'] * 100:.1f}%), "
                    f"adj_trans={exh['adjacent_transposition']['detected_total']}/"
                    f"{exh['adjacent_transposition']['effective_trials']} "
                    f"(slipped={len(exh['undetected_transpositions'])})"
                )
                assert exh["single_substitution"]["attempted_trials"] == 117
                assert exh["single_substitution"]["detection_rate"] == 1.0

                # 7. Open persisted JSON and CSV reports
                _banner("7. Open Persisted Reports & Analytics")
                target_id = report_ids[1]  # EAN-13 bulk report
                json_report = client.get(f"/api/v1/reports/{target_id}?format=json").raise_for_status().json()
                csv_report = client.get(f"/api/v1/reports/{target_id}?format=csv").raise_for_status().text
                analytics = client.get("/api/v1/analytics").raise_for_status().json()

                print(f"Opened JSON report for {json_report['experiment_id']} (version {json_report['report_version']})")
                print(f"Total stored experiments in analytics: {analytics['total_experiments']}")
                print("\nCSV Report Preview:")
                for line in csv_report.strip().splitlines():
                    print(f"  {line}")

            _banner("DEMO COMPLETED SUCCESSFULLY")
            return 0
        finally:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
                proc.wait()


if __name__ == "__main__":
    raise SystemExit(run_demo())
