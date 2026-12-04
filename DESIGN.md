# Design System — Carbon Studio

## Visual World

A dark precision-engineering verification studio (`Carbon Studio`) designed for live numerical inspection, process explanation, and runtime FastAPI code visibility. Avoids generic light SaaS card grids, warm-cream editorial clones, and glowing cyber clichés.

## Color Roles

- **Canvas**: `#0B0E14` (deep carbon slate)
- **Elevated Surface**: `#111622` with `1px solid #222B3B` hairline border (single elevation signal)
- **Recessed Specimen & Code Well**: `#090C11` with `1px solid #1F2736`
- **Interactive Surface Hover**: `#131926` / `#1C2538`
- **Primary Text**: `#F1F5F9` / `#F8FAFC`
- **Secondary Text**: `#94A3B8` / `#CBD5E1`
- **Muted Telemetry / Line Numbers**: `#8B98AC` / `#64748B`
- **Primary Action Accent**: `#2563EB` (`hover:bg-[#1D4ED8]`), active indicator `#3B82F6`
- **Semantic States**:
  - Valid / Check-digit caught: `#34D399` ink, `#064E3B` fill tint, `#065F46` border
  - Invalid / Blind spot slip: `#F87171` / `#FCA5A5` ink, `#7F1D1D` fill tint, `#991B1B` border
  - Warning / Structural skip: `#FBBF24` / `#FCD34D` ink, `#78350F` fill tint, `#78350F` border

## Typography & Surfaces

- **UI Sans**: `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, system-ui, sans-serif`
- **Data / Digits / Python Source Only**: Tailwind `font-mono` with `tabular-nums` (`font-variant-numeric: tabular-nums`)
- **Browser Surfaces**: Dark `color-scheme: dark`, themed custom scrollbars (`#2B3446` thumb on `#0B0E14` track), and cobalt text selection (`rgba(37, 99, 235, 0.42)`).

## Layout & Architecture

- **3 Primary Workspaces**:
  1. `Verify & Process`: Input verification & computation, interactive visual *How It Works* pipeline (`HowItWorksFlow`), hover-synced `DigitRibbon`, and `StepTraceTable`.
  2. `Error & Blind-Spot Lab`: Interactive digit-tile mutation targeting + exhaustive blind-spot scanner (`ErrorLabView`).
  3. `Benchmark & Advisor`: Consolidated segmented switcher for Confidence & Bulk Benchmark, Algorithm Advisor, and Cross-Run History Ledger (`BenchmarkAdvisorView`).
- **Docked Live Backend Execution Slot (`BackendCodeSlot`)**: Persistent split panel on desktop (`xl:col-span-5`, sticky) displaying real FastAPI Python code fetched dynamically from `/api/v1/code-trace`, interactive pipeline-stage line highlights, HTTP status & millisecond timing, and Live Request/Response JSON inspection.
- **Backdrop Layer**: `<GradientASCII />` in dark mode (`lightMode={false}`) using restrained steel-blue/teal tones (`glow={0}`, low opacity) so interactive character scrambling remains subtle behind the structural surfaces.
