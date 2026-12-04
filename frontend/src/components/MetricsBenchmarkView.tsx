import React, { useCallback, useEffect, useId, useMemo, useState } from "react";
import { Bar } from "react-chartjs-2";
import { AlertTriangle, ChevronDown, Download, Info } from "lucide-react";
import {
  AlgorithmInfo,
  BulkExperimentResponse,
  ErrorTypeInfo,
  ExperimentSummaryItem,
  MetricsAnalyzeResponse,
  MetricsSummaryResponse,
  api,
} from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { CHART_COLORS, formatErrorTypeLabel, formatPct } from "@/lib/chart";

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
}

export const MetricsBenchmarkView: React.FC<MetricsBenchmarkViewProps> = ({
  algorithms,
  errorTypes,
  selectedAlgorithm,
  onSelectAlgorithm,
  refreshToken,
  onExperimentSaved,
}) => {
  const activeAlgo = algorithms.find((a) => a.key === selectedAlgorithm) || algorithms[0];
  const algoId = useId();
  const sampleId = useId();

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
  const [experiments, setExperiments] = useState<ExperimentSummaryItem[]>([]);

  const labelMap = useMemo(
    () =>
      Object.fromEntries([
        ...METRIC_CATEGORIES.map((c) => [c.key, c.label]),
        ...errorTypes.map((et) => [et.key, et.label]),
      ]),
    [errorTypes]
  );

  const loadHistory = useCallback(async () => {
    try {
      const [s, exps] = await Promise.all([api.getMetricsSummary(), api.listExperiments(15)]);
      setSummary(s);
      setExperiments(exps.experiments);
    } catch {
      // ignore initial history load failures
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory, refreshToken]);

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
    try {
      if (labMode === "metrics") {
        const res = await api.analyzeMetrics({
          algorithm: activeAlgo.key,
          error_categories: metricCategories,
          sample_size: sampleSize,
          number_length: activeAlgo.fixed_length ?? numberLength,
          seed,
          persist,
        });
        setMetricsRes(res);
      } else {
        const res = await api.runBulkExperiment({
          algorithm: activeAlgo.key,
          sample_count: sampleSize,
          length: activeAlgo.fixed_length ?? numberLength,
          error_types: bulkErrorTypes,
          seed,
        });
        setBulkRes(res);
      }
      onExperimentSaved?.();
      await loadHistory();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Benchmark failed");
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
          label: "Detected %",
          data: metricsRes.per_category_analysis.map((c) => c.detection_percentage),
          backgroundColor: CHART_COLORS.teal,
          borderRadius: 4,
        },
        {
          label: "Undetected %",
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
          label: "Check-Digit %",
          data: bulkRes.per_error_type.map((r) =>
            Number((r.check_digit_detection_rate * 100).toFixed(2))
          ),
          backgroundColor: CHART_COLORS.teal,
          borderRadius: 4,
        },
        {
          label: "Length-Check %",
          data: bulkRes.per_error_type.map((r) =>
            Number((r.length_check_detection_rate * 100).toFixed(2))
          ),
          backgroundColor: CHART_COLORS.amber,
          borderRadius: 4,
        },
        {
          label: "Undetected %",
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
    <div className="space-y-6">
      {/* Simple Top Controls */}
      <form
        onSubmit={handleRun}
        className="rounded-xl border border-neutral-200 bg-white p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-neutral-100 p-0.5">
            <button
              type="button"
              onClick={() => setLabMode("metrics")}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                labMode === "metrics"
                  ? "bg-white text-neutral-900 shadow-sm"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              Confidence Metrics
            </button>
            <button
              type="button"
              onClick={() => setLabMode("bulk")}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                labMode === "bulk"
                  ? "bg-white text-neutral-900 shadow-sm"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              Bulk Report (CSV/JSON)
            </button>
          </div>
          <span className="font-mono text-[11px] tabular-nums text-neutral-400">
            {totalTrials.toLocaleString()} trials
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px_auto]">
          <div>
            <label htmlFor={algoId} className="sr-only">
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

          <div>
            <label htmlFor={sampleId} className="sr-only">
              Sample size
            </label>
            <Input
              id={sampleId}
              type="number"
              min={1}
              max={10000}
              value={sampleSize}
              onChange={(e) => setSampleSize(Math.max(1, Number(e.target.value) || 1))}
              className="font-mono"
              placeholder="Samples"
            />
          </div>

          <Button
            type="submit"
            disabled={loading || exceedsLimit || (labMode === "bulk" && bulkErrorTypes.length === 0)}
          >
            {loading ? "Running..." : labMode === "metrics" ? "Run Analysis" : "Run Benchmark"}
          </Button>
        </div>

        {/* Progressive Disclosure for Advanced Options */}
        <details className="group border-t border-neutral-100 pt-3">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900">
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
            Advanced options (length, seed, error categories)
          </summary>

          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <span className="text-[11px] text-neutral-500">Length</span>
                <Input
                  type="number"
                  min={activeAlgo?.min_length ?? 2}
                  max={activeAlgo?.max_length ?? 64}
                  disabled={Boolean(activeAlgo?.fixed_length)}
                  value={activeAlgo?.fixed_length ?? numberLength}
                  onChange={(e) => setNumberLength(Number(e.target.value) || 2)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <span className="text-[11px] text-neutral-500">Seed</span>
                <Input
                  type="number"
                  min={0}
                  value={seed}
                  onChange={(e) => setSeed(Math.max(0, Number(e.target.value) || 0))}
                  className="font-mono"
                />
              </div>
              {labMode === "metrics" && (
                <label className="flex cursor-pointer items-end gap-2 pb-2 text-xs text-neutral-600">
                  <input
                    type="checkbox"
                    checked={persist}
                    onChange={(e) => setPersist(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-neutral-300"
                  />
                  Save to history
                </label>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {categoryChoices.map((cat) => {
                const checked = activeSelection.includes(cat.key);
                return (
                  <label
                    key={cat.key}
                    className={`flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs ${
                      checked
                        ? "border-neutral-900 bg-neutral-900 text-white"
                        : "border-neutral-200 bg-white text-neutral-700"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleItem(cat.key)}
                      className="sr-only"
                    />
                    {cat.label}
                  </label>
                );
              })}
            </div>
          </div>
        </details>

        {error && (
          <p role="alert" className="text-xs text-rose-600">
            {error}
          </p>
        )}
      </form>

      {/* Metrics Results */}
      {labMode === "metrics" && metricsRes && (
        <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-5">
          <div className="grid grid-cols-3 divide-x divide-neutral-200 border-b border-neutral-100 pb-4">
            <div className="pr-4">
              <div className="text-xs text-neutral-500">Detection Rate</div>
              <div className="mt-0.5 font-mono text-2xl font-semibold tabular-nums text-emerald-700">
                {metricsRes.detection_rate_pct.toFixed(1)}%
              </div>
              <div className="font-mono text-[11px] tabular-nums text-neutral-400">
                95% CI [{metricsRes.overall_confidence_interval.ci_low_pct.toFixed(1)}%,{" "}
                {metricsRes.overall_confidence_interval.ci_high_pct.toFixed(1)}%]
              </div>
            </div>
            <div className="px-4">
              <div className="text-xs text-neutral-500">False Acceptance</div>
              <div className="mt-0.5 font-mono text-2xl font-semibold tabular-nums text-rose-700">
                {metricsRes.false_acceptance_rate_pct.toFixed(1)}%
              </div>
              <div className="font-mono text-[11px] tabular-nums text-neutral-400">
                {metricsRes.total_errors_undetected} of {metricsRes.total_errors_introduced} missed
              </div>
            </div>
            <div className="pl-4">
              <div className="text-xs text-neutral-500">False Rejection</div>
              <div className="mt-0.5 font-mono text-2xl font-semibold tabular-nums text-neutral-900">
                {metricsRes.false_rejection_rate_pct.toFixed(1)}%
              </div>
              <div className="font-mono text-[11px] tabular-nums text-neutral-400">
                {metricsRes.execution_time_ms.toFixed(0)} ms total
              </div>
            </div>
          </div>

          {metricsRes.warnings.length > 0 && (
            <div className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs text-amber-800">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{metricsRes.warnings[0]}</span>
            </div>
          )}

          {metricsChart && (
            <div className="h-56 w-full">
              <Bar
                data={metricsChart}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  scales: {
                    x: { stacked: true },
                    y: { stacked: true, min: 0, max: 100, ticks: { callback: (v) => `${v}%` } },
                  },
                }}
              />
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-neutral-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-[11px] font-medium text-neutral-500">
                <tr>
                  <th className="px-3 py-2">Category</th>
                  <th className="px-3 py-2 text-right">Tested</th>
                  <th className="px-3 py-2 text-right">Detected</th>
                  <th className="px-3 py-2 text-right">95% Wilson CI</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 font-mono tabular-nums">
                {metricsRes.per_category_analysis.map((cat) => (
                  <tr key={cat.error_category}>
                    <td className="px-3 py-2 font-sans text-neutral-800">
                      {formatErrorTypeLabel(cat.error_category, labelMap)}
                    </td>
                    <td className="px-3 py-2 text-right text-neutral-500">
                      {cat.effective_cases_tested}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-emerald-700">
                      {cat.detection_percentage.toFixed(1)}%
                    </td>
                    <td className="px-3 py-2 text-right text-neutral-500">
                      [{cat.confidence_interval.ci_low_pct.toFixed(1)}%,{" "}
                      {cat.confidence_interval.ci_high_pct.toFixed(1)}%]
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="flex items-start gap-1.5 text-[11px] text-neutral-400">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{metricsRes.disclaimer}</span>
          </p>
        </div>
      )}

      {/* Bulk Benchmark Results */}
      {labMode === "bulk" && bulkRes && (
        <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-neutral-900">
                {bulkRes.algorithm.toUpperCase()} · {formatPct(bulkRes.overall.detection_rate ?? 0)}{" "}
                overall caught
              </div>
              <div className="font-mono text-[11px] text-neutral-400">
                seed {bulkRes.seed} · digest {bulkRes.sample_digest}
              </div>
            </div>
            <div className="flex gap-2">
              <a
                href={api.getReportUrl(bulkRes.experiment_id, "json")}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-3 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              >
                <Download className="h-3 w-3" />
                JSON
              </a>
              <a
                href={api.getReportUrl(bulkRes.experiment_id, "csv")}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-3 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              >
                <Download className="h-3 w-3" />
                CSV
              </a>
            </div>
          </div>

          {bulkChart && (
            <div className="h-56 w-full">
              <Bar
                data={bulkChart}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  scales: {
                    x: { stacked: true },
                    y: { stacked: true, min: 0, max: 100, ticks: { callback: (v) => `${v}%` } },
                  },
                }}
              />
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-neutral-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-neutral-200 bg-neutral-50 text-[11px] font-medium text-neutral-500">
                <tr>
                  <th className="px-3 py-2">Error Type</th>
                  <th className="px-3 py-2 text-right">Check-Digit</th>
                  <th className="px-3 py-2 text-right">Length-Check</th>
                  <th className="px-3 py-2 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 font-mono tabular-nums">
                {bulkRes.per_error_type.map((row) => (
                  <tr key={row.error_type}>
                    <td className="px-3 py-2 font-sans text-neutral-800">
                      {formatErrorTypeLabel(row.error_type, labelMap)}
                    </td>
                    <td className="px-3 py-2 text-right text-emerald-700">
                      {formatPct(row.check_digit_detection_rate)}
                    </td>
                    <td className="px-3 py-2 text-right text-amber-700">
                      {formatPct(row.length_check_detection_rate)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-neutral-900">
                      {formatPct(row.detection_rate)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Saved Runs History (Progressive Disclosure) */}
      {(summary || experiments.length > 0) && (
        <details className="group rounded-xl border border-neutral-200 bg-white px-5 py-3.5">
          <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium text-neutral-600 hover:text-neutral-900">
            <span>Saved history ({summary?.total_experiments ?? experiments.length} runs)</span>
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
          </summary>

          <div className="mt-4 space-y-4 border-t border-neutral-100 pt-4">
            {summary && summary.by_algorithm.length > 0 && (
              <div className="flex flex-wrap gap-3">
                {summary.by_algorithm.map((b) => (
                  <div
                    key={b.algorithm}
                    className="rounded-lg bg-neutral-50 px-3 py-2 text-xs"
                  >
                    <span className="font-mono font-semibold uppercase text-neutral-900">
                      {b.algorithm}
                    </span>{" "}
                    <span className="text-neutral-500">
                      · {b.detection_rate_pct.toFixed(1)}% ({b.experiments_count} runs)
                    </span>
                  </div>
                ))}
              </div>
            )}

            {experiments.length > 0 && (
              <div className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">
                {experiments.map((exp) => (
                  <div
                    key={exp.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant="outline" className="font-mono uppercase">
                        {exp.algorithm}
                      </Badge>
                      <span className="font-mono text-neutral-500">
                        {exp.experiment_type} · len {exp.number_length} ·{" "}
                        {formatPct(exp.summary?.detection_rate ?? 0)}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <a
                        href={api.getReportUrl(exp.id, "json")}
                        target="_blank"
                        rel="noreferrer"
                        className="text-neutral-600 hover:text-neutral-900 hover:underline"
                      >
                        JSON
                      </a>
                      <a
                        href={api.getReportUrl(exp.id, "csv")}
                        target="_blank"
                        rel="noreferrer"
                        className="text-neutral-600 hover:text-neutral-900 hover:underline"
                      >
                        CSV
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </details>
      )}
    </div>
  );
};
