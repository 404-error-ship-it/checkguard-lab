# Live Demo Script — Check-Digit Error Detection Lab

Run the automated end-to-end script:
```bash
backend/.venv/bin/python scripts/demo_e2e.py
```

Or walk through the live web dashboard (`http://localhost:5173`):

1. **Validate a number**
   - Open **Inspector & Calculator**, select **Luhn (Mod 10)**, and validate `79927398713`.
   - Point out the step-by-step right-to-left doubling table and remainder `0`.
   - Validate `0012345678905` under **EAN-13** to show leading zeros are preserved as strings.

2. **Change one digit**
   - Send `79927398713` to **Simulator & Blind Spots**.
   - Select **Single Substitution**, position `3`, replacement `8` -> `79987398713`.
   - Highlight `detected_by: check_digit` (100% caught for single-digit typos).

3. **Swap two digits**
   - Switch to **Adjacent Transposition** at position `1` (`99`? No-op swap is skipped!).
   - Try position `2` (`92 -> 29`) -> `79297398713` -> caught by `check_digit`.

4. **Show a swap that slips through**
   - Click **Demo: Luhn 09↔90 Blind Spot** (`0900000000000001` -> `9000000000000001`) -> `SLIPPED THROUGH`.
   - Click **Demo: EAN-13 3↔8 (Diff 5) Blind Spot** (`4006381333931` -> `4006831333931`) -> `SLIPPED THROUGH` because `2*(8-3) = 10 ≡ 0 (mod 10)`.
   - Click **Demo: EAN-13 Missing Digit** -> caught 100% by `length_check` (kept separate from check-digit rate).

5. **Run the lab**
   - Open **Bulk Benchmark**, set `sample_count = 300`, `seed = 42`, and run both **Luhn** and **EAN-13**.
   - Observe ~90% detection on double substitutions and separate `check_digit` vs `length_check` bars.

6. **Open the report**
   - Open **History & Analytics** (or click **JSON Report** / **CSV Report** directly in Bulk Benchmark) to inspect and download the persisted report.
