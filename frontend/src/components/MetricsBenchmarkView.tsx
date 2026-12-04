import React, { useCallback, useEffect, useId, useMemo, useState } from "react";
import { Bar } from "react-chartjs-2";
import {
  AlertTriangle,
  BarChart3,
  Download,
  Gauge,
  Info,
  Play,
  RefreshCw,
} from "lucide-react";
import {
  AlgorithmInfo,
  BulkExperimentResponse,
  ErrorTypeInfo,
  ExecutionEvent,
  MetricsAnalyzeResponse,
  MetricsSummaryResponse,
  api,
} from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { CHART_COLORS, formatErrorTypeLabel, formatPct } from "@/lib/chart";
import { cn } from "@/lib/utils";

const METRIC_CATEGORIES = [
  { key: "single_substitution", label: "Single Substitution" },
  { key: "adjacent_transposition", label: "Adjacent Transposition" },
  { key: "non_adjacent_transposition", label: "Non-Adjacent Transposition" },
  { key: "double_substitution", label: "Multiple-Digit Substitution" },
  { key: "missing_digit", label: "Missing Digit" },
  { key: "extra_digit", label: "Extra Digit" },
];

interface MetricsBenchmarkViewProps {
  algorithms: AlgorithmInfo[];
  errorTypes: ErrorTypeInfo[];
  selectedAlgorithm: string;
  onSelectAlgorithm: (key: string) => void;
  refreshToken: number;
  onExperimentSaved?: () => void;
  onExecution: (event: Omit<ExecutionEvent, "id" | "timestamp">) => void;
}

export const MetricsBenchmarkView: React.FC<MetricsBenchmarkViewProps> = ({
  algorithms,
  errorTypes,
  selectedAlgorithm,
  onSelectAlgorithm,
  refreshToken,
  onExperimentSaved,
  onExecution,
}) => {
  const activeAlgo = algorithms.find((a) => a.key === selectedAlgorithm) || algorithms[0];
  const algoId = useId();
  const sampleId = useId();
  const lenId = useId();
  const seedId = useId();

  const [labMode, setLabMode] = useState<"metrics" | "bulk">("metrics");
  const [sampleSize, setSampleSize] = useState(200);
  const [numberLength, setNumberLength] = useState<number>(
    activeAlgo?.fixed_length ?? activeAlgo?.default_length ?? 16
  );
  const [seed, setSeed] = useState(42);
  const [persist, setPersist] = useState(true);

  const [metricCategories, setMetricCategories] = useState<string[]>(
    METRIC_CATEGORIES.map((c) => c.key)
  );
  const [bulkErrorTypes, setBulkErrorTypes] = useState<string[]>(
    errorTypes.map((e) => e.key)
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [metricsRes, setMetricsRes] = useState<MetricsAnalyzeResponse | null>(null);
  const [bulkRes, setBulkRes] = useState<BulkExperimentResponse | null>(null);
  const [summary, setSummary] = useState<MetricsSummaryResponse | null>(null);

  const labelMap = useMemo(
    () =>
      Object.fromEntries([
        ...METRIC_CATEGORIES.map((c) => [c.key, c.label]),
        ...errorTypes.map((et) => [et.key, et.label]),
      ]),
    [errorTypes]
  );

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await api.getMetricsSummary());
    } catch {
      // silent initial summary load failure
    }
  }, []);

  useEffect(() => {
    loadSummary();
  }, [loadSummary, refreshToken]);

  const handleAlgoChange = (key: string) => {
    onSelectAlgorithm(key);
    const next = algorithms.find((a) => a.key === key);
    if (next) setNumberLength(next.fixed_length ?? next.default_length);
  };

  const activeSelection = labMode === "metrics" ? metricCategories : bulkErrorTypes;
  const toggleItem = (key: string) => {
    const updater = labMode === "metrics" ? setMetricCategories : setBulkErrorTypes;
    updater((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const totalTrials = sampleSize * activeSelection.length;
  const exceedsLimit = totalTrials > 50000;

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAlgo || exceedsLimit) return;
    if (labMode === "bulk" && bulkErrorTypes.length === 0) return;

    setLoading(true);
    setError(null);
    const t0 = performance.now();
    try {
      if (labMode === "metrics") {
        const req = {
          algorithm: activeAlgo.key,
          error_categories: metricCategories,
          sample_size: sampleSize,
          number_length: activeAlgo.fixed_length ?? numberLength,
          seed,
          persist,
        };
        const res = await api.analyzeMetrics(req);
        setMetricsRes(res);
        onExecution({
          operation: "metrics",
          algorithm: activeAlgo.key,
          method: "POST",
          endpoint: "/api/v1/metrics/analyze",
          status: 200,
          latencyMs: Math.round((performance.now() - t0) * 10) / 10,
          requestPayload: req,
          responsePayload: res,
        });
        if (persist) {
          onExperimentSaved?.();
          await loadSummary();
        }
      } else {
        const req = {
          algorithm: activeAlgo.key,
          sample_count: sampleSize,
          length: activeAlgo.fixed_length ?? numberLength,
          error_types: bulkErrorTypes,
          seed,
        };
        const res = await api.runBulkExperiment(req);
        setBulkRes(res);
        onExecution({
          operation: "bulk",
          algorithm: activeAlgo.key,
          method: "POST",
          endpoint: "/api/v1/experiments/bulk",
          status: 200,
          latencyMs: Math.round((performance.now() - t0) * 10) / 10,
          requestPayload: req,
          responsePayload: res,
        });
        onExperimentSaved?.();
        await loadSummary();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Benchmark execution failed");
    } finally {
      setLoading(false);
    }
  };

  const metricsChart = useMemo(() => {
    if (!metricsRes || metricsRes.per_category_analysis.length === 0) return null;
    return {
      labels: metricsRes.per_category_analysis.map((c) =>
        formatErrorTypeLabel(c.error_category, labelMap)
      ),
      datasets: [
        {
          label: "Detected (%)",
          data: metricsRes.per_category_analysis.map((c) => c.detection_percentage),
          backgroundColor: CHART_COLORS.teal,
          borderRadius: 4,
        },
        {
          label: "Undetected (%)",
          data: metricsRes.per_category_analysis.map((c) => c.undetected_error_percentage),
          backgroundColor: CHART_COLORS.crimson,
          borderRadius: 4,
        },
      ],
    };
  }, [metricsRes, labelMap]);

  const bulkChart = useMemo(() => {
    if (!bulkRes) return null;
    return {
      labels: bulkRes.per_error_type.map((r) => formatErrorTypeLabel(r.error_type, labelMap)),
      datasets: [
        {
          label: "Check-Digit Caught (%)",
          data: bulkRes.per_error_type.map((r) =>
            Number((r.check_digit_detection_rate * 100).toFixed(2))
          ),
          backgroundColor: CHART_COLORS.teal,
          borderRadius: 4,
        },
        {
          label: "Length-Check Caught (%)",
          data: bulkRes.per_error_type.map((r) =>
            Number((r.length_check_detection_rate * 100).toFixed(2))
          ),
          backgroundColor: CHART_COLORS.amber,
          borderRadius: 4,
        },
        {
          label: "Undetected (%)",
          data: bulkRes.per_error_type.map((r) =>
            Number(((1 - r.detection_rate) * 100).toFixed(2))
          ),
          backgroundColor: CHART_COLORS.crimson,
          borderRadius: 4,
        },
      ],
    };
  }, [bulkRes, labelMap]);

  const categoryChoices = labMode === "metrics" ? METRIC_CATEGORIES : errorTypes;

  return (
    <div className="space-y-5">
      {/* Configuration Card */}
      <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1D2534] pb-4">
          <div>
            <h2 className="text-[16px] font-semibold text-[#F1F5F9]">
              Statistical Benchmark &amp; Confidence Analysis
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Measure detection rate, FAR/FRR, validation latency, and 95% Wilson CIs under seeded trials.
            </p>
          </div>

          <div className="flex rounded-lg border border-[#222B3B] bg-[#090C11] p-0.5">
            <button
              type="button"
              onClick={() => setLabMode("metrics")}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                labMode === "metrics"
                  ? "bg-[#1C2538] text-[#F1F5F9]"
                  : "text-[#94A3B8] hover:text-[#F1F5F9]"
              )}
            >
              Confidence Metrics
            </button>
            <button
              type="button"
              onClick={() => setLabMode("bulk")}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                labMode === "bulk"
                  ? "bg-[#1C2538] text-[#F1F5F9]"
                  : "text-[#94A3B8] hover:text-[#F1F5F9]"
              )}
            >
              Bulk Export Run
            </button>
          </div>
        </div>

        <form onSubmit={handleRun} className="space-y-4 pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div className="space-y-1.5">
              <label htmlFor={algoId} className="block text-xs font-medium text-[#CBD5E1]">
                Algorithm
              </label>
              <Select
                id={algoId}
                value={activeAlgo?.key || ""}
                onChange={(e) => handleAlgoChange(e.target.value)}
              >
                {algorithms.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor={sampleId} className="block text-xs font-medium text-[#CBD5E1]">
                Sample Count
              </label>
              <Input
                id={sampleId}
                type="number"
                min={1}
                max={10000}
                value={sampleSize}
                onChange={(e) => setSampleSize(Math.max(1, Number(e.target.value) || 1))}
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor={lenId} className="block text-xs font-medium text-[#CBD5E1]">
                Digit Length
              </label>
              <Input
                id={lenId}
                type="number"
                min={activeAlgo?.min_length ?? 2}
                max={activeAlgo?.max_length ?? 64}
                disabled={Boolean(activeAlgo?.fixed_length)}
                value={activeAlgo?.fixed_length ?? numberLength}
                onChange={(e) => setNumberLength(Number(e.target.value) || 2)}
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor={seedId} className="block text-xs font-medium text-[#CBD5E1]">
                Deterministic Seed
              </label>
              <div className="flex gap-1.5">
                <Input
                  id={seedId}
                  type="number"
                  min={0}
                  value={seed}
                  onChange={(e) => setSeed(Math.max(0, Number(e.target.value) || 0))}
                  className="font-mono"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setSeed(Math.floor(Math.random() * 100000))}
                  aria-label="Randomize seed"
                  className="h-9 px-2.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#CBD5E1]">
                Error Categories ({activeSelection.length}/{categoryChoices.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  const all = categoryChoices.map((c) => c.key);
                  if (labMode === "metrics") setMetricCategories(all);
                  else setBulkErrorTypes(all);
                }}
                className="text-[11px] font-medium text-[#60A5FA] hover:underline"
              >
                Select all
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {categoryChoices.map((cat) => {
                const checked = activeSelection.includes(cat.key);
                return (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => toggleItem(cat.key)}
                    aria-pressed={checked}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors",
                      checked
                        ? "border-[#3B82F6] bg-[#1D4ED8]/20 text-[#93C5FD]"
                        : "border-[#222B3B] bg-[#090C11] text-[#8B98AC] hover:text-[#CBD5E1]"
                    )}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1D2534] pt-4">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              {labMode === "metrics" && (
                <label className="flex cursor-pointer items-center gap-2 text-[#CBD5E1]">
                  <input
                    type="checkbox"
                    checked={persist}
                    onChange={(e) => setPersist(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-[#334155] bg-[#090C11] text-[#3B82F6]"
                  />
                  Save run to history
                </label>
              )}
              <span
                className={cn(
                  "font-mono tabular-nums",
                  exceedsLimit ? "text-[#F87171]" : "text-[#8B98AC]"
                )}
              >
                Planned trials: {totalTrials.toLocaleString()} / 50,000
              </span>
            </div>

            <Button
              type="submit"
              disabled={loading || exceedsLimit || (labMode === "bulk" && bulkErrorTypes.length === 0)}
            >
              <Play className="h-4 w-4" />
              {loading
                ? "Running Simulation..."
                : labMode === "metrics"
                ? "Run Confidence Analysis"
                : "Run Bulk Benchmark"}
            </Button>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[#7F1D1D] bg-[#7F1D1D]/25 px-3 py-2 text-xs text-[#FCA5A5]"
            >
              {error}
            </div>
          )}
        </form>
      </section>

      {/* Results Area */}
      {labMode === "metrics" && metricsRes ? (
        <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1D2534] pb-3.5">
            <div>
              <h3 className="text-[15px] font-semibold text-[#F1F5F9]">
                {metricsRes.algorithm.toUpperCase()} v{metricsRes.algorithm_version} — Confidence Report
              </h3>
              <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#8B98AC]">
                n={metricsRes.sample_size} · {metricsRes.total_errors_introduced} trials ·{" "}
                {metricsRes.execution_time_ms.toFixed(2)} ms ·{" "}
                {metricsRes.avg_validation_time_ms.toFixed(4)} ms/validate
              </p>
            </div>
            <Badge variant="outline" className="font-mono">
              {metricsRes.overall_confidence_interval.method}
            </Badge>
          </div>

          <div className="grid grid-cols-2 divide-y divide-[#1F2736] rounded-xl border border-[#1F2736] bg-[#090C11] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-3.5">
              <div className="text-[11px] font-medium text-[#94A3B8]">Detection Rate</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#34D399]">
                {metricsRes.detection_rate_pct.toFixed(2)}%
              </div>
              <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#8B98AC]">
                CI [{metricsRes.overall_confidence_interval.ci_low_pct.toFixed(1)}%,{" "}
                {metricsRes.overall_confidence_interval.ci_high_pct.toFixed(1)}%]
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-medium text-[#94A3B8]">Undetected Rate</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#F87171]">
                {metricsRes.undetected_error_rate_pct.toFixed(2)}%
              </div>
              <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#8B98AC]">
                {metricsRes.total_errors_undetected} missed
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-medium text-[#94A3B8]">False Acceptance</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#FBBF24]">
                {metricsRes.false_acceptance_rate_pct.toFixed(2)}%
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-[#8B98AC]">Altered accepted</div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] font-medium text-[#94A3B8]">False Rejection</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#F1F5F9]">
                {metricsRes.false_rejection_rate_pct.toFixed(2)}%
              </div>
              <div className="mt-0.5 font-mono text-[10px] text-[#8B98AC]">
                {metricsRes.total_valid_original_numbers} valid tested
              </div>
            </div>
          </div>

          {metricsRes.warnings.length > 0 && (
            <div className="rounded-lg border border-[#78350F] bg-[#78350F]/20 p-3 text-xs text-[#FDE68A]">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#FBBF24]">
                <AlertTriangle className="h-3.5 w-3.5" />
                Statistical Warnings
              </div>
              <ul className="list-disc space-y-1 pl-4">
                {metricsRes.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          {metricsChart && (
            <div className="h-60 w-full rounded-xl border border-[#1F2736] bg-[#090C11] p-3">
              <Bar
                data={metricsChart}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  scales: {
                    x: { stacked: true },
                    y: {
                      stacked: true,
                      min: 0,
                      max: 100,
                      ticks: { callback: (v) => `${v}%` },
                    },
                  },
                }}
              />
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-[#1F2736] bg-[#090C11]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1F2736] bg-[#111622] text-[11px] font-semibold text-[#94A3B8]">
                <tr>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2 text-right">Effective</th>
                  <th className="px-3 py-2 text-right">Detected %</th>
                  <th className="px-3 py-2 text-right">Undetected %</th>
                  <th className="px-3 py-2 text-right">95% Wilson CI</th>
                  <th className="px-3 py-2 text-right">Sample</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#181E2B] font-mono tabular-nums">
                {metricsRes.per_category_analysis.map((cat) => (
                  <tr key={cat.error_category} className="hover:bg-[#131926]">
                    <td className="px-3 py-2 font-sans font-medium text-[#E2E8F0]">
                      {formatErrorTypeLabel(cat.error_category, labelMap)}
                    </td>
                    <td className="px-3 py-2 text-right text-[#CBD5E1]">
                      {cat.effective_cases_tested}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-[#34D399]">
                      {cat.detection_percentage.toFixed(2)}%
                    </td>
                    <td className="px-3 py-2 text-right text-[#F87171]">
                      {cat.undetected_error_percentage.toFixed(2)}%
                    </td>
                    <td className="px-3 py-2 text-right text-[#94A3B8]">
                      [{cat.confidence_interval.ci_low_pct.toFixed(1)}%,{" "}
                      {cat.confidence_interval.ci_high_pct.toFixed(1)}%]
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Badge
                        variant={
                          cat.confidence_interval.sample_adequacy === "adequate"
                            ? "success"
                            : cat.confidence_interval.sample_adequacy === "small"
                            ? "warning"
                            : "outline"
                        }
                      >
                        {cat.confidence_interval.sample_adequacy}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {metricsRes.per_category_analysis.some(
            (c) => c.representative_undetected_examples.length > 0
          ) && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#CBD5E1]">
                Representative Synthetic Missed Examples
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {metricsRes.per_category_analysis
                  .flatMap((c) => c.representative_undetected_examples.slice(0, 1))
                  .slice(0, 4)
                  .map((ex, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-[#7F1D1D]/70 bg-[#7F1D1D]/15 p-2.5 text-xs"
                    >
                      <div className="font-semibold text-[#FCA5A5]">
                        {formatErrorTypeLabel(ex.error_category, labelMap)}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-[#E2E8F0]">
                        {ex.synthetic_original} → {ex.synthetic_mutated}
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-lg border border-[#1F2736] bg-[#090C11] p-3 text-[11px] text-[#94A3B8]">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
            <span>{metricsRes.disclaimer}</span>
          </div>
        </section>
      ) : labMode === "bulk" && bulkRes ? (
        <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1D2534] pb-3.5">
            <div>
              <h3 className="text-[15px] font-semibold text-[#F1F5F9]">
                Bulk Benchmark — {bulkRes.algorithm.toUpperCase()} (len {bulkRes.number_length})
              </h3>
              <p className="mt-0.5 font-mono text-[11px] text-[#8B98AC]">
                ID: {bulkRes.experiment_id.slice(0, 8)}… · Seed: {bulkRes.seed} · Digest:{" "}
                {bulkRes.sample_digest}
              </p>
            </div>
            <div className="flex gap-2">
              <a
                href={api.getReportUrl(bulkRes.experiment_id, "json")}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#273142] bg-[#090C11] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] hover:border-[#3B82F6]"
              >
                <Download className="h-3.5 w-3.5" />
                JSON
              </a>
              <a
                href={api.getReportUrl(bulkRes.experiment_id, "csv")}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#273142] bg-[#090C11] px-3 py-1.5 text-xs font-medium text-[#E2E8F0] hover:border-[#3B82F6]"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </a>
            </div>
          </div>

          <div className="grid grid-cols-2 divide-y divide-[#1F2736] rounded-xl border border-[#1F2736] bg-[#090C11] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-3.5">
              <div className="text-[11px] text-[#94A3B8]">Overall Detection</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#F1F5F9]">
                {formatPct(bulkRes.overall.detection_rate ?? 0)}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-[#94A3B8]">Check-Digit Caught</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#34D399]">
                {formatPct(bulkRes.overall.check_digit_detection_rate ?? 0)}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-[#94A3B8]">Length-Check Caught</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#FBBF24]">
                {formatPct(bulkRes.overall.length_check_detection_rate ?? 0)}
              </div>
            </div>
            <div className="p-3.5">
              <div className="text-[11px] text-[#94A3B8]">Undetected</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#F87171]">
                {(bulkRes.overall.undetected ?? 0).toLocaleString()}
              </div>
            </div>
          </div>

          {bulkChart && (
            <div className="h-60 w-full rounded-xl border border-[#1F2736] bg-[#090C11] p-3">
              <Bar
                data={bulkChart}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  scales: {
                    x: { stacked: true },
                    y: {
                      stacked: true,
                      min: 0,
                      max: 100,
                      ticks: { callback: (v) => `${v}%` },
                    },
                  },
                }}
              />
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-[#1F2736] bg-[#090C11]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1F2736] bg-[#111622] text-[11px] font-semibold text-[#94A3B8]">
                <tr>
                  <th className="px-3 py-2">Error Type</th>
                  <th className="px-3 py-2 text-right">Effective</th>
                  <th className="px-3 py-2 text-right">Check-Digit %</th>
                  <th className="px-3 py-2 text-right">Length-Check %</th>
                  <th className="px-3 py-2 text-right">Total Rate</th>
                  <th className="px-3 py-2 text-right">95% Wilson CI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#181E2B] font-mono tabular-nums">
                {bulkRes.per_error_type.map((row) => (
                  <tr key={row.error_type} className="hover:bg-[#131926]">
                    <td className="px-3 py-2 font-sans font-medium text-[#E2E8F0]">
                      {formatErrorTypeLabel(row.error_type, labelMap)}
                    </td>
                    <td className="px-3 py-2 text-right text-[#CBD5E1]">
                      {row.effective_trials.toLocaleString()}
                    </td>
                    <td className="px-3 py-2 text-right text-[#34D399]">
                      {formatPct(row.check_digit_detection_rate)}
                    </td>
                    <td className="px-3 py-2 text-right text-[#FBBF24]">
                      {formatPct(row.length_check_detection_rate)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-[#F1F5F9]">
                      {formatPct(row.detection_rate)}
                    </td>
                    <td className="px-3 py-2 text-right text-[#94A3B8]">
                      [{formatPct(row.ci_95_low, 1)}, {formatPct(row.ci_95_high, 1)}]
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2A3548] bg-[#0D111A] p-8 text-center">
          {labMode === "metrics" ? (
            <Gauge className="mb-2.5 h-7 w-7 text-[#64748B]" />
          ) : (
            <BarChart3 className="mb-2.5 h-7 w-7 text-[#64748B]" />
          )}
          <h3 className="text-sm font-semibold text-[#E2E8F0]">
            {labMode === "metrics"
              ? "Ready to Run Confidence Analysis"
              : "Ready to Run Exportable Bulk Benchmark"}
          </h3>
          <p className="mt-1 max-w-md text-xs text-[#8B98AC]">
            Runs deterministic seeded simulations on the FastAPI backend and updates the live Python slot.
          </p>
        </section>
      )}

      {/* Historical Summary */}
      {summary && summary.by_algorithm.length > 0 && (
        <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#F1F5F9]">
              Aggregate Metrics ({summary.total_experiments} persisted runs)
            </h3>
            <Button variant="outline" size="sm" onClick={loadSummary}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-[#1F2736] bg-[#090C11]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1F2736] bg-[#111622] text-[11px] font-semibold text-[#94A3B8]">
                <tr>
                  <th className="px-3 py-2">Algorithm</th>
                  <th className="px-3 py-2 text-right">Runs</th>
                  <th className="px-3 py-2 text-right">Errors</th>
                  <th className="px-3 py-2 text-right">Detection %</th>
                  <th className="px-3 py-2 text-right">FAR %</th>
                  <th className="px-3 py-2 text-right">95% Wilson CI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#181E2B] font-mono tabular-nums">
                {summary.by_algorithm.map((row) => (
                  <tr key={row.algorithm} className="hover:bg-[#131926]">
                    <td className="px-3 py-2 font-semibold uppercase text-[#F1F5F9]">
                      {row.algorithm}
                    </td>
                    <td className="px-3 py-2 text-right text-[#CBD5E1]">{row.experiments_count}</td>
                    <td className="px-3 py-2 text-right text-[#CBD5E1]">
                      {row.total_errors_introduced.toLocaleString()}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-[#34D399]">
                      {row.detection_rate_pct.toFixed(2)}%
                    </td>
                    <td className="px-3 py-2 text-right text-[#FBBF24]">
                      {row.false_acceptance_rate_pct.toFixed(2)}%
                    </td>
                    <td className="px-3 py-2 text-right text-[#94A3B8]">
                      [{row.confidence_interval.ci_low_pct.toFixed(1)}%,{" "}
                      {row.confidence_interval.ci_high_pct.toFixed(1)}%]
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
