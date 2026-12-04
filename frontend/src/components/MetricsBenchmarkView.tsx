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
        if (persist) {
          onExperimentSaved?.();
          await loadSummary();
        }
      } else {
        const res = await api.runBulkExperiment({
          algorithm: activeAlgo.key,
          sample_count: sampleSize,
          length: activeAlgo.fixed_length ?? numberLength,
          error_types: bulkErrorTypes,
          seed,
        });
        setBulkRes(res);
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
          borderRadius: 3,
        },
        {
          label: "Undetected (%)",
          data: metricsRes.per_category_analysis.map((c) => c.undetected_error_percentage),
          backgroundColor: CHART_COLORS.crimson,
          borderRadius: 3,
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
          borderRadius: 3,
        },
        {
          label: "Length-Check Caught (%)",
          data: bulkRes.per_error_type.map((r) =>
            Number((r.length_check_detection_rate * 100).toFixed(2))
          ),
          backgroundColor: CHART_COLORS.amber,
          borderRadius: 3,
        },
        {
          label: "Undetected (%)",
          data: bulkRes.per_error_type.map((r) =>
            Number(((1 - r.detection_rate) * 100).toFixed(2))
          ),
          backgroundColor: CHART_COLORS.crimson,
          borderRadius: 3,
        },
      ],
    };
  }, [bulkRes, labelMap]);

  const categoryChoices = labMode === "metrics" ? METRIC_CATEGORIES : errorTypes;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Control Rail */}
        <section className="rounded-lg border border-[#DCDAD1] bg-white lg:col-span-4">
          <div className="border-b border-[#ECEAE3] px-5 py-4">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#14171A]">
              Statistical Benchmark Controls
            </h2>
            <p className="mt-0.5 text-xs text-[#525860]">
              Measure detection, FAR/FRR, timing, and 95% Wilson CIs under seeded simulations.
            </p>
          </div>

          <form onSubmit={handleRun} className="space-y-4 p-5">
            <div className="grid grid-cols-2 rounded-md border border-[#DCDAD1] bg-[#EEEDE7] p-0.5">
              <button
                type="button"
                onClick={() => setLabMode("metrics")}
                className={`rounded-[5px] px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  labMode === "metrics"
                    ? "bg-white text-[#14171A] shadow-sm"
                    : "text-[#525860] hover:text-[#14171A]"
                }`}
              >
                Confidence Metrics
              </button>
              <button
                type="button"
                onClick={() => setLabMode("bulk")}
                className={`rounded-[5px] px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  labMode === "bulk"
                    ? "bg-white text-[#14171A] shadow-sm"
                    : "text-[#525860] hover:text-[#14171A]"
                }`}
              >
                Bulk Export Run
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor={algoId} className="block text-xs font-medium text-[#3D4249]">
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

            <div className="grid grid-cols-3 gap-2.5">
              <div className="space-y-1.5">
                <label htmlFor={sampleId} className="block text-xs font-medium text-[#3D4249]">
                  Samples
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
                <label htmlFor={lenId} className="block text-xs font-medium text-[#3D4249]">
                  Length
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
                <label htmlFor={seedId} className="block text-xs font-medium text-[#3D4249]">
                  Seed
                </label>
                <div className="flex gap-1">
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
                    className="h-9 px-2"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#3D4249]">
                  Error Categories ({activeSelection.length}/{categoryChoices.length})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const all = categoryChoices.map((c) => c.key);
                    if (labMode === "metrics") setMetricCategories(all);
                    else setBulkErrorTypes(all);
                  }}
                  className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
                >
                  Select all
                </button>
              </div>
              <div className="divide-y divide-[#ECEAE3] rounded-md border border-[#DCDAD1] bg-[#F6F5F1]">
                {categoryChoices.map((cat) => (
                  <label
                    key={cat.key}
                    className="flex cursor-pointer items-center gap-2.5 px-3 py-1.5 text-xs hover:bg-white"
                  >
                    <input
                      type="checkbox"
                      checked={activeSelection.includes(cat.key)}
                      onChange={() => toggleItem(cat.key)}
                      className="h-3.5 w-3.5 rounded border-[#C8C5BA] text-[#1D4ED8]"
                    />
                    <span className="font-medium text-[#14171A]">{cat.label}</span>
                  </label>
                ))}
              </div>
            </div>

            {labMode === "metrics" && (
              <label className="flex cursor-pointer items-center gap-2 text-xs text-[#3D4249]">
                <input
                  type="checkbox"
                  checked={persist}
                  onChange={(e) => setPersist(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-[#C8C5BA] text-[#1D4ED8]"
                />
                Persist run to experiment ledger
              </label>
            )}

            <div className="flex items-center justify-between rounded-md border border-[#DCDAD1] bg-[#F6F5F1] px-3 py-2 text-xs">
              <span className="text-[#525860]">Planned Trials</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  exceedsLimit ? "text-[#B91C1C]" : "text-[#14171A]"
                }`}
              >
                {totalTrials.toLocaleString()} / 50,000 max
              </span>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
              >
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={loading || exceedsLimit || (labMode === "bulk" && bulkErrorTypes.length === 0)}
              className="w-full"
            >
              <Play className="h-4 w-4" />
              {loading
                ? "Running Simulation..."
                : labMode === "metrics"
                ? "Run Confidence Analysis"
                : "Run Bulk Benchmark"}
            </Button>
          </form>
        </section>

        {/* Results Column */}
        <div className="lg:col-span-8">
          {labMode === "metrics" && metricsRes ? (
            <section className="rounded-lg border border-[#DCDAD1] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEAE3] px-5 py-4">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#14171A]">
                    {metricsRes.algorithm.toUpperCase()} v{metricsRes.algorithm_version} — Confidence
                    Report
                  </h2>
                  <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#525860]">
                    n={metricsRes.sample_size} · {metricsRes.total_errors_introduced} errors ·{" "}
                    {metricsRes.execution_time_ms.toFixed(2)} ms total ·{" "}
                    {metricsRes.avg_validation_time_ms.toFixed(4)} ms/validate
                  </p>
                </div>
                <Badge variant="outline" className="font-mono">
                  {metricsRes.overall_confidence_interval.method}
                </Badge>
              </div>

              <div className="space-y-5 p-5">
                {/* Single Hairline-Divided Metric Strip */}
                <div className="grid grid-cols-2 divide-y divide-[#DCDAD1] rounded-lg border border-[#DCDAD1] bg-[#F6F5F1] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-[#525860]">Detection Rate</div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0F766E]">
                      {metricsRes.detection_rate_pct.toFixed(2)}%
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#525860]">
                      CI [{metricsRes.overall_confidence_interval.ci_low_pct.toFixed(1)}%,{" "}
                      {metricsRes.overall_confidence_interval.ci_high_pct.toFixed(1)}%]
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-[#525860]">Undetected Rate</div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#B91C1C]">
                      {metricsRes.undetected_error_rate_pct.toFixed(2)}%
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#525860]">
                      {metricsRes.total_errors_undetected} missed
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-[#525860]">False Acceptance</div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#B45309]">
                      {metricsRes.false_acceptance_rate_pct.toFixed(2)}%
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#525860]">
                      Altered accepted
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-[#525860]">False Rejection</div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14171A]">
                      {metricsRes.false_rejection_rate_pct.toFixed(2)}%
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#525860]">
                      {metricsRes.total_valid_original_numbers} valid tested
                    </div>
                  </div>
                </div>

                {metricsRes.warnings.length > 0 && (
                  <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#B45309]">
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
                  <div className="h-64 w-full rounded-lg border border-[#DCDAD1] bg-white p-3">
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

                <div className="overflow-x-auto rounded-lg border border-[#DCDAD1]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#DCDAD1] bg-[#F6F5F1] text-[11px] font-semibold text-[#525860]">
                      <tr>
                        <th className="px-3 py-2">Category</th>
                        <th className="px-3 py-2 text-right">Effective</th>
                        <th className="px-3 py-2 text-right">Detected %</th>
                        <th className="px-3 py-2 text-right">Undetected %</th>
                        <th className="px-3 py-2 text-right">95% Wilson CI</th>
                        <th className="px-3 py-2 text-right">Sample</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEAE3] font-mono tabular-nums">
                      {metricsRes.per_category_analysis.map((cat) => (
                        <tr key={cat.error_category} className="hover:bg-[#F6F5F1]/60">
                          <td className="px-3 py-2 font-sans font-medium text-[#14171A]">
                            {formatErrorTypeLabel(cat.error_category, labelMap)}
                          </td>
                          <td className="px-3 py-2 text-right text-[#3D4249]">
                            {cat.effective_cases_tested}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-[#0F766E]">
                            {cat.detection_percentage.toFixed(2)}%
                          </td>
                          <td className="px-3 py-2 text-right text-[#B91C1C]">
                            {cat.undetected_error_percentage.toFixed(2)}%
                          </td>
                          <td className="px-3 py-2 text-right text-[#525860]">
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

                {/* Synthetic Representative Examples */}
                {metricsRes.per_category_analysis.some(
                  (c) => c.representative_undetected_examples.length > 0
                ) && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold text-[#14171A]">
                      Representative Synthetic Missed Examples
                    </h3>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {metricsRes.per_category_analysis
                        .flatMap((c) => c.representative_undetected_examples.slice(0, 1))
                        .slice(0, 4)
                        .map((ex, idx) => (
                          <div
                            key={idx}
                            className="rounded-md border border-[#FECACA] bg-[#FEF2F2]/60 p-2.5 text-xs"
                          >
                            <div className="font-semibold text-[#B91C1C]">
                              {formatErrorTypeLabel(ex.error_category, labelMap)}
                            </div>
                            <div className="mt-1 font-mono text-[11px] text-[#3D4249]">
                              {ex.synthetic_original} → {ex.synthetic_mutated}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                <div className="flex items-start gap-2 rounded-md border border-[#DCDAD1] bg-[#F6F5F1] p-3 text-[11px] text-[#525860]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                  <span>{metricsRes.disclaimer}</span>
                </div>
              </div>
            </section>
          ) : labMode === "bulk" && bulkRes ? (
            <section className="rounded-lg border border-[#DCDAD1] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEAE3] px-5 py-4">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#14171A]">
                    Bulk Benchmark — {bulkRes.algorithm.toUpperCase()} (len {bulkRes.number_length})
                  </h2>
                  <p className="mt-0.5 font-mono text-[11px] text-[#525860]">
                    ID: {bulkRes.experiment_id.slice(0, 8)}… · Seed: {bulkRes.seed} · Digest:{" "}
                    {bulkRes.sample_digest}
                  </p>
                </div>
                <div className="flex gap-2">
                  <a
                    href={api.getReportUrl(bulkRes.experiment_id, "json")}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#DCDAD1] bg-[#F6F5F1] px-3 py-1.5 text-xs font-medium text-[#14171A] hover:bg-[#EEEDE7]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    JSON Report
                  </a>
                  <a
                    href={api.getReportUrl(bulkRes.experiment_id, "csv")}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#DCDAD1] bg-[#F6F5F1] px-3 py-1.5 text-xs font-medium text-[#14171A] hover:bg-[#EEEDE7]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV Report
                  </a>
                </div>
              </div>

              <div className="space-y-5 p-5">
                <div className="grid grid-cols-2 divide-y divide-[#DCDAD1] rounded-lg border border-[#DCDAD1] bg-[#F6F5F1] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                  <div className="p-3.5">
                    <div className="text-[11px] text-[#525860]">Overall Detection</div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#14171A]">
                      {formatPct(bulkRes.overall.detection_rate ?? 0)}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#525860]">
                      CI [{formatPct(bulkRes.overall.ci_95_low ?? 0, 1)},{" "}
                      {formatPct(bulkRes.overall.ci_95_high ?? 0, 1)}]
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] text-[#525860]">Check-Digit Caught</div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#0F766E]">
                      {formatPct(bulkRes.overall.check_digit_detection_rate ?? 0)}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#525860]">
                      {(bulkRes.overall.detected_by_check_digit ?? 0).toLocaleString()} trials
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] text-[#525860]">Length-Check Caught</div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#B45309]">
                      {formatPct(bulkRes.overall.length_check_detection_rate ?? 0)}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#525860]">
                      {(bulkRes.overall.detected_by_length_check ?? 0).toLocaleString()} trials
                    </div>
                  </div>
                  <div className="p-3.5">
                    <div className="text-[11px] text-[#525860]">Undetected</div>
                    <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#B91C1C]">
                      {(bulkRes.overall.undetected ?? 0).toLocaleString()}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-[#525860]">
                      of {(bulkRes.overall.effective_trials ?? 0).toLocaleString()} effective
                    </div>
                  </div>
                </div>

                {bulkChart && (
                  <div className="h-64 w-full rounded-lg border border-[#DCDAD1] bg-white p-3">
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

                <div className="overflow-x-auto rounded-lg border border-[#DCDAD1]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#DCDAD1] bg-[#F6F5F1] text-[11px] font-semibold text-[#525860]">
                      <tr>
                        <th className="px-3 py-2">Error Type</th>
                        <th className="px-3 py-2 text-right">Effective</th>
                        <th className="px-3 py-2 text-right">Check-Digit %</th>
                        <th className="px-3 py-2 text-right">Length-Check %</th>
                        <th className="px-3 py-2 text-right">Total Rate</th>
                        <th className="px-3 py-2 text-right">95% Wilson CI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEAE3] font-mono tabular-nums">
                      {bulkRes.per_error_type.map((row) => (
                        <tr key={row.error_type} className="hover:bg-[#F6F5F1]/60">
                          <td className="px-3 py-2 font-sans font-medium text-[#14171A]">
                            {formatErrorTypeLabel(row.error_type, labelMap)}
                          </td>
                          <td className="px-3 py-2 text-right text-[#3D4249]">
                            {row.effective_trials.toLocaleString()}
                          </td>
                          <td className="px-3 py-2 text-right text-[#0F766E]">
                            {formatPct(row.check_digit_detection_rate)}
                          </td>
                          <td className="px-3 py-2 text-right text-[#B45309]">
                            {formatPct(row.length_check_detection_rate)}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-[#14171A]">
                            {formatPct(row.detection_rate)}
                          </td>
                          <td className="px-3 py-2 text-right text-[#525860]">
                            [{formatPct(row.ci_95_low, 1)}, {formatPct(row.ci_95_high, 1)}]
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          ) : (
            <section className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-lg border border-dashed border-[#C8C5BA] bg-white p-10 text-center">
              {labMode === "metrics" ? (
                <Gauge className="mb-3 h-8 w-8 text-[#757B84]" />
              ) : (
                <BarChart3 className="mb-3 h-8 w-8 text-[#757B84]" />
              )}
              <h3 className="text-sm font-semibold text-[#14171A]">
                {labMode === "metrics"
                  ? "Run a Confidence & Metrics Analysis"
                  : "Run a Reproducible Bulk Benchmark"}
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#525860]">
                {labMode === "metrics"
                  ? "Evaluates all 6 error categories with FAR, FRR, validation throughput, synthetic missed examples, and 95% Wilson confidence intervals."
                  : "Generates deterministic seeded identifiers, isolates length-check catches from check-digit arithmetic, and exports JSON/CSV reports."}
              </p>
            </section>
          )}
        </div>
      </div>

      {/* Historical Cross-Experiment Summary */}
      {summary && (
        <section className="rounded-lg border border-[#DCDAD1] bg-white">
          <div className="flex items-center justify-between border-b border-[#ECEAE3] px-5 py-3.5">
            <div>
              <h3 className="text-sm font-semibold text-[#14171A]">
                Historical Metrics Summary ({summary.total_experiments} persisted runs)
              </h3>
            </div>
            <Button variant="outline" size="sm" onClick={loadSummary}>
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </Button>
          </div>
          <div className="p-5">
            {summary.by_algorithm.length === 0 ? (
              <p className="text-xs text-[#525860]">
                No persisted experiments yet. Run an analysis with persistence enabled above.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-[#DCDAD1]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#DCDAD1] bg-[#F6F5F1] text-[11px] font-semibold text-[#525860]">
                    <tr>
                      <th className="px-3 py-2">Algorithm</th>
                      <th className="px-3 py-2 text-right">Runs</th>
                      <th className="px-3 py-2 text-right">Errors Introduced</th>
                      <th className="px-3 py-2 text-right">Detection %</th>
                      <th className="px-3 py-2 text-right">FAR %</th>
                      <th className="px-3 py-2 text-right">95% Wilson CI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE3] font-mono tabular-nums">
                    {summary.by_algorithm.map((row) => (
                      <tr key={row.algorithm} className="hover:bg-[#F6F5F1]/60">
                        <td className="px-3 py-2 font-semibold uppercase text-[#14171A]">
                          {row.algorithm}
                        </td>
                        <td className="px-3 py-2 text-right text-[#3D4249]">
                          {row.experiments_count}
                        </td>
                        <td className="px-3 py-2 text-right text-[#3D4249]">
                          {row.total_errors_introduced.toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-[#0F766E]">
                          {row.detection_rate_pct.toFixed(2)}%
                        </td>
                        <td className="px-3 py-2 text-right text-[#B45309]">
                          {row.false_acceptance_rate_pct.toFixed(2)}%
                        </td>
                        <td className="px-3 py-2 text-right text-[#525860]">
                          [{row.confidence_interval.ci_low_pct.toFixed(1)}%,{" "}
                          {row.confidence_interval.ci_high_pct.toFixed(1)}%]
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
