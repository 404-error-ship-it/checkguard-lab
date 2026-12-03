import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Bar } from "react-chartjs-2";
import { AlertTriangle, Gauge, Info, Play, RefreshCw } from "lucide-react";
import {
  AlgorithmInfo,
  MetricsAnalyzeResponse,
  MetricsSummaryResponse,
  api,
} from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { formatErrorTypeLabel } from "@/lib/chart";

const METRIC_CATEGORIES = [
  { key: "single_substitution", label: "Single Substitution" },
  { key: "adjacent_transposition", label: "Adjacent Transposition" },
  { key: "non_adjacent_transposition", label: "Non-Adjacent Transposition" },
  { key: "double_substitution", label: "Multiple-Digit Substitution" },
  { key: "missing_digit", label: "Missing Digit" },
  { key: "extra_digit", label: "Extra Digit" },
];

interface MetricsViewProps {
  algorithms: AlgorithmInfo[];
  selectedAlgorithm: string;
  onSelectAlgorithm: (key: string) => void;
  refreshToken: number;
  onExperimentSaved?: () => void;
}

export const MetricsView: React.FC<MetricsViewProps> = ({
  algorithms,
  selectedAlgorithm,
  onSelectAlgorithm,
  refreshToken,
  onExperimentSaved,
}) => {
  const activeAlgo = algorithms.find((a) => a.key === selectedAlgorithm) || algorithms[0];

  const [sampleSize, setSampleSize] = useState(200);
  const [numberLength, setNumberLength] = useState<number>(
    activeAlgo?.fixed_length ?? activeAlgo?.default_length ?? 16
  );
  const [seed, setSeed] = useState(42);
  const [persist, setPersist] = useState(true);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    METRIC_CATEGORIES.map((c) => c.key)
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<MetricsAnalyzeResponse | null>(null);
  const [summary, setSummary] = useState<MetricsSummaryResponse | null>(null);

  const labelMap = useMemo(
    () => Object.fromEntries(METRIC_CATEGORIES.map((c) => [c.key, c.label])),
    []
  );

  const loadSummary = useCallback(async () => {
    try {
      const s = await api.getMetricsSummary();
      setSummary(s);
    } catch {
      // ignore initial summary error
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

  const toggleCategory = (key: string) => {
    setSelectedCategories((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAlgo) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.analyzeMetrics({
        algorithm: activeAlgo.key,
        error_categories: selectedCategories,
        sample_size: sampleSize,
        number_length: activeAlgo.fixed_length ?? numberLength,
        seed,
        persist,
      });
      setResult(res);
      if (persist) {
        onExperimentSaved?.();
        await loadSummary();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Metrics analysis failed");
    } finally {
      setLoading(false);
    }
  };

  const categoryChart = useMemo(() => {
    if (!result || result.per_category_analysis.length === 0) return null;
    return {
      labels: result.per_category_analysis.map((c) =>
        formatErrorTypeLabel(c.error_category, labelMap)
      ),
      datasets: [
        {
          label: "Detected (%)",
          data: result.per_category_analysis.map((c) => c.detection_percentage),
          backgroundColor: "rgba(16, 185, 129, 0.85)",
          borderRadius: 4,
        },
        {
          label: "Undetected (%)",
          data: result.per_category_analysis.map((c) => c.undetected_error_percentage),
          backgroundColor: "rgba(244, 63, 94, 0.85)",
          borderRadius: 4,
        },
      ],
    };
  }, [result, labelMap]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Configuration Panel */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Gauge className="h-4 w-4 text-blue-600" />
              Confidence &amp; Metrics Engine
            </CardTitle>
            <CardDescription>
              Run controlled simulations with Wilson confidence intervals, FAR/FRR, and timing.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAnalyze} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">Algorithm</label>
                <Select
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

              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600">Samples</label>
                  <Input
                    type="number"
                    min={1}
                    max={10000}
                    value={sampleSize}
                    onChange={(e) => setSampleSize(Math.max(1, Number(e.target.value) || 1))}
                    className="font-mono"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600">Length</label>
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
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600">Seed</label>
                  <Input
                    type="number"
                    min={0}
                    value={seed}
                    onChange={(e) => setSeed(Math.max(0, Number(e.target.value) || 0))}
                    className="font-mono"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">Error Categories</label>
                <div className="space-y-1 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                  {METRIC_CATEGORIES.map((cat) => (
                    <label
                      key={cat.key}
                      className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-white"
                    >
                      <input
                        type="checkbox"
                        checked={selectedCategories.includes(cat.key)}
                        onChange={() => toggleCategory(cat.key)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                      />
                      <span className="font-medium text-slate-800">{cat.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={persist}
                  onChange={(e) => setPersist(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                />
                Persist benchmark summary to SQLite history
              </label>

              {error && (
                <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <Button type="submit" disabled={loading} className="w-full">
                <Play className="h-4 w-4" />
                {loading ? "Analyzing Metrics..." : "Run Metrics Analysis"}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Dashboard Results */}
        <div className="space-y-5 lg:col-span-8">
          {result ? (
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle>
                      {result.algorithm.toUpperCase()} v{result.algorithm_version} — Statistical
                      Metrics
                    </CardTitle>
                    <CardDescription className="font-mono text-[11px]">
                      Samples: {result.sample_size} • Errors Introduced:{" "}
                      {result.total_errors_introduced} • Exec: {result.execution_time_ms.toFixed(2)}{" "}
                      ms • Avg Validate: {result.avg_validation_time_ms.toFixed(4)} ms
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className="font-mono">
                    {result.overall_confidence_interval.method}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-5">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                    <div className="text-[11px] text-emerald-700">Detection Rate</div>
                    <div className="mt-1 font-mono text-xl font-bold text-emerald-800">
                      {result.detection_rate_pct.toFixed(2)}%
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-emerald-700">
                      95% CI [{result.overall_confidence_interval.ci_low_pct.toFixed(1)}%,{" "}
                      {result.overall_confidence_interval.ci_high_pct.toFixed(1)}%]
                    </div>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                    <div className="text-[11px] text-rose-700">Undetected Rate</div>
                    <div className="mt-1 font-mono text-xl font-bold text-rose-800">
                      {result.undetected_error_rate_pct.toFixed(2)}%
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-rose-700">
                      {result.total_errors_undetected} missed
                    </div>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                    <div className="text-[11px] text-amber-700">False Acceptance (FAR)</div>
                    <div className="mt-1 font-mono text-xl font-bold text-amber-800">
                      {result.false_acceptance_rate_pct.toFixed(2)}%
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-amber-700">
                      Altered accepted
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="text-[11px] text-slate-600">False Rejection (FRR)</div>
                    <div className="mt-1 font-mono text-xl font-bold text-slate-900">
                      {result.false_rejection_rate_pct.toFixed(2)}%
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                      Valid originals: {result.total_valid_original_numbers}
                    </div>
                  </div>
                </div>

                {result.warnings.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold text-amber-800">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Benchmark Warnings
                    </div>
                    <ul className="list-disc space-y-1 pl-4">
                      {result.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {categoryChart && (
                  <div className="h-64 w-full rounded-xl border border-slate-200 bg-white p-3">
                    <Bar
                      data={categoryChart}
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

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase text-slate-500">
                      <tr>
                        <th className="px-3 py-2">Category</th>
                        <th className="px-3 py-2 text-right">Effective</th>
                        <th className="px-3 py-2 text-right">Detected %</th>
                        <th className="px-3 py-2 text-right">Undetected %</th>
                        <th className="px-3 py-2 text-right">95% Wilson CI</th>
                        <th className="px-3 py-2 text-right">Adequacy</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {result.per_category_analysis.map((cat) => (
                        <tr key={cat.error_category} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2 font-sans font-medium text-slate-800">
                            {formatErrorTypeLabel(cat.error_category, labelMap)}
                          </td>
                          <td className="px-3 py-2 text-right">
                            {cat.effective_cases_tested}
                          </td>
                          <td className="px-3 py-2 text-right text-emerald-700 font-semibold">
                            {cat.detection_percentage.toFixed(2)}%
                          </td>
                          <td className="px-3 py-2 text-right text-rose-700">
                            {cat.undetected_error_percentage.toFixed(2)}%
                          </td>
                          <td className="px-3 py-2 text-right text-slate-500">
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

                <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                  <span>{result.disclaimer}</span>
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="h-full">
              <CardContent className="flex min-h-[380px] flex-col items-center justify-center p-10 text-center">
                <Gauge className="mb-3 h-10 w-10 text-slate-300" />
                <h3 className="text-sm font-semibold text-slate-800">
                  Analyze error-detection metrics and Wilson confidence intervals
                </h3>
                <p className="mt-1.5 max-w-md text-xs text-slate-500">
                  Measures detection rate, false acceptance rate, false rejection rate, validation
                  timing, and per-category confidence bounds across synthetic experiments.
                </p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      {/* Historical Aggregated Summary */}
      {summary && (
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm">
                  Aggregated Historical Metrics Summary ({summary.total_experiments} experiments)
                </CardTitle>
                <CardDescription>
                  Loaded from GET /api/v1/metrics/summary
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" onClick={loadSummary}>
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {summary.by_algorithm.length === 0 ? (
              <p className="text-xs text-slate-500">
                No persisted experiments yet. Run an analysis with persistence enabled.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-3 py-2">Algorithm</th>
                      <th className="px-3 py-2 text-right">Experiments</th>
                      <th className="px-3 py-2 text-right">Errors Introduced</th>
                      <th className="px-3 py-2 text-right">Detection %</th>
                      <th className="px-3 py-2 text-right">FAR %</th>
                      <th className="px-3 py-2 text-right">95% Wilson CI</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {summary.by_algorithm.map((row) => (
                      <tr key={row.algorithm}>
                        <td className="px-3 py-2 font-semibold uppercase">{row.algorithm}</td>
                        <td className="px-3 py-2 text-right">{row.experiments_count}</td>
                        <td className="px-3 py-2 text-right">
                          {row.total_errors_introduced.toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right text-emerald-700 font-semibold">
                          {row.detection_rate_pct.toFixed(2)}%
                        </td>
                        <td className="px-3 py-2 text-right text-amber-700">
                          {row.false_acceptance_rate_pct.toFixed(2)}%
                        </td>
                        <td className="px-3 py-2 text-right text-slate-500">
                          [{row.confidence_interval.ci_low_pct.toFixed(1)}%,{" "}
                          {row.confidence_interval.ci_high_pct.toFixed(1)}%]
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
};
