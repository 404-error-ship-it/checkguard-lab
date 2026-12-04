# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Software engineers, QA engineers, payments/retail systems developers, and students learning or auditing check-digit algorithms (Luhn / Mod-10 and EAN-13 / GTIN-13). They use the lab to verify identifiers, understand step-by-step check-digit arithmetic, inspect structural blind spots, and compare statistical error-detection performance.

## Product Purpose

CheckGuard turns check-digit standards from opaque formulas into an interactive verification and statistical testing bench. Users can verify or compute identifiers while seeing how each digit is weighted and folded, inject transcription errors or scan for blind spots, and benchmark algorithms with confidence intervals and empirical recommendations.

## Positioning

Unlike static checksum calculators, CheckGuard pairs visual step-by-step arithmetic explanations and interactive transcription-error mutation with a real FastAPI + SQLite statistical experimentation engine and a live backend code-execution inspector.

## Operating Context

Interactive desktop and mobile web workbench backed by FastAPI (`/api/v1`) deployed as Vercel Services. Primary mode is Operate: fast verification, instant visual comprehension of how each algorithm works, immediate mutation testing, and transparent backend code visibility.

## Capabilities and Constraints

- Supported standards: Luhn (Mod-10, 2–64 digits) and EAN-13 / ISBN-13 (fixed 13 digits, weights 1/3).
- Core workflows: Verify & Compute with arithmetic step trace, Error Simulation & Exhaustive Blind-Spot Enumeration, Synthetic Generation, Confidence Metrics (6 error categories, Wilson 95% CIs), Reproducible Bulk Benchmarks (JSON/CSV export), Algorithm Recommendation, and Cross-Run History Ledger.
- Privacy constraint: raw user-entered identifiers are validated/simulated in memory and never persisted to SQLite (only aggregate experiment metrics and digests are saved).
- Visual requirement: Carbon Studio dark engineering workbench with non-generic typography/palette, clear process explanations, and a live docked Backend Execution Inspector showing real executing FastAPI Python code and request/response payloads.

## Product Principles

1. Show how the process works visually alongside the result — never leave the user staring at a bare pass/fail badge.
2. Keep workflows consolidated into 3 focused workspaces so statistical depth stays approachable without overwhelming tab sprawl.
3. Ground the Live Backend Code Slot in real executing FastAPI source and live request telemetry, never mock code strings.
4. Preserve leading zeros, tabular alignment, and deterministic seeded reproducibility across every numerical view.
