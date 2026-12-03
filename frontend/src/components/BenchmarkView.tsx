import React, { useMemo, useState } from "react";
import { Bar } from "react-chartjs-2";
import { BarChart3, Download, Play, RefreshCw } from "lucide-react";
import {
  AlgorithmInfo,
  BulkExperimentResponse,
  ErrorTypeInfo,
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
import { formatErrorTypeLabel, formatPct } from "@/lib/chart";

interface BenchmarkViewProps {
  algorithms: AlgorithmInfo[];
  errorTypes: ErrorTypeInfo[];
  selectedAlgorithm: string;
  onSelectAlgorithm: (key: string) => void;
  onExperimentSaved?: () => void;
}

export const BenchmarkView: React.FC<BenchmarkViewProps> = ({
  algorithms,
  errorTypes,
  selectedAlgorithm,
  onSelectAlgorithm,
  onExperimentSaved,
}) => {
  const activeAlgo = algorithms.find((a) => a.key === selectedAlgorithm) || algorithms[0];

  const [sampleCount, setSampleCount] = useState<number>(500);
  const [lengthInput, setLengthInput] = useState<number>(
    activeAlgo?.fixed_length ?? activeAlgo?.default_length ?? 16
  );
  const [seed, setSeed] = useState<number>(42);
  const [selectedErrorTypes, setSelectedErrorTypes] = useState<string[]>(
    errorTypes.map((e) => e.key)
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BulkExperimentResponse | null>(null);

  const errorLabelMap = useMemo(
    () => Object.fromEntries(errorTypes.map((et) => [et.key, et.label])),
    [errorTypes]
  );

  const handleAlgoChange = (key: string) => {
    onSelectAlgorithm(key);
    const next = algorithms.find((a) => a.key === key);
    if (next) {
      setLengthInput(next.fixed_length ?? next.default_length);
    }
  };

  const toggleErrorType = (key: string) => {
    setSelectedErrorTypes((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const totalTrials = sampleCount * selectedErrorTypes.length;
  const exceedsTrialLimit = totalTrials > 50000;

  const handleRunBulk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAlgo || selectedErrorTypes.length === 0 || exceedsTrialLimit) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.runBulkExperiment({
        algorithm: activeAlgo.key,
        sample_count: sampleCount,
        length: activeAlgo.fixed_length ?? lengthInput,
        error_types: selectedErrorTypes,
        seed,
      });
      setResult(res);
      onExperimentSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Bulk experiment failed");
    } finally {
      setLoading(false);
    }
  };

  const chartData = useMemo(() => {
    if (!result) return null;
    const labels = result.per_error_type.map((row) =>
      formatErrorTypeLabel(row.error_type, errorLabelMap)
    );
    return {
      labels,
      datasets: [
        {
          label: "Check-Digit Caught (%)",
          data: result.per_error_type.map((r) =>
            Number((r.check_digit_detection_rate * 100).toFixed(2))
          ),
          backgroundColor: "rgba(16, 185, 129, 0.85)",
          borderRadius: 4,
        },
        {
          label: "Length-Check Caught (%)",
          data: result.per_error_type.map((r) =>
            Number((r.length_check_detection_rate * 100).toFixed(2))
          ),
          backgroundColor: "rgba(245, 158, 11, 0.85)",
          borderRadius: 4,
        },
        {
          label: "Undetected (%)",
          data: result.per_error_type.map((r) =>
            Number(((1 - r.detection_rate) * 100).toFixed(2))
          ),
          backgroundColor: "rgba(244, 63, 94, 0.85)",
          borderRadius: 4,
        },
      ],
    };
  }, [result, errorLabelMap]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Configuration Sidebar */}
      <Card className="lg:col-span-4">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-blue-600" />
            Benchmark Configuration
          </CardTitle>
          <CardDescription>
            Seeded, reproducible Monte Carlo simulation persisted to SQLite without raw numbers.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleRunBulk} className="space-y-4">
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

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">
                  Sample Count
                </label>
                <Input
                  type="number"
                  min={1}
                  max={10000}
                  value={sampleCount}
                  onChange={(e) => setSampleCount(Math.max(1, Number(e.target.value) || 1))}
                  className="font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">
                  Identifier Length
                </label>
                <Input
                  type="number"
                  min={activeAlgo?.min_length ?? 2}
                  max={activeAlgo?.max_length ?? 64}
                  disabled={Boolean(activeAlgo?.fixed_length)}
                  value={activeAlgo?.fixed_length ?? lengthInput}
                  onChange={(e) => setLengthInput(Number(e.target.value) || 2)}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">PRNG Seed</label>
              <div className="flex gap-2">
                <Input
                  type="number"
                  min={0}
                  max={2147483647}
                  value={seed}
                  onChange={(e) => setSeed(Math.max(0, Number(e.target.value) || 0))}
                  className="font-mono"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSeed(Math.floor(Math.random() * 100000))}
                  title="Randomize seed"
                >
                  <RefreshCw className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-slate-600">Error Types</label>
                <button
                  type="button"
                  onClick={() => setSelectedErrorTypes(errorTypes.map((e) => e.key))}
                  className="text-[11px] font-medium text-blue-600 hover:underline"
                >
                  Select all
                </button>
              </div>
              <div className="space-y-1.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
                {errorTypes.map((et) => {
                  const checked = selectedErrorTypes.includes(et.key);
                  return (
                    <label
                      key={et.key}
                      className="flex cursor-pointer items-center gap-2.5 rounded px-1.5 py-1 text-xs hover:bg-white"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleErrorType(et.key)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="font-medium text-slate-800">{et.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
              <span className="text-slate-600">Planned Trials</span>
              <span
                className={`font-mono font-semibold ${
                  exceedsTrialLimit ? "text-rose-600" : "text-slate-900"
                }`}
              >
                {totalTrials.toLocaleString()} / 50,000 max
              </span>
            </div>

            {exceedsTrialLimit && (
              <p className="text-xs text-rose-600">
                Reduce sample count or error types so total trials stay within 50,000.
              </p>
            )}

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={loading || selectedErrorTypes.length === 0 || exceedsTrialLimit}
              className="w-full"
            >
              <Play className="h-4 w-4" />
              {loading ? "Running Simulation..." : "Run Bulk Benchmark"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Results Panel */}
      <div className="space-y-6 lg:col-span-8">
        {result ? (
          <>
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>
                      Experiment Results — {result.algorithm.toUpperCase()} (len{" "}
                      {result.number_length})
                    </CardTitle>
                    <CardDescription className="mt-1 flex flex-wrap items-center gap-2 font-mono text-[11px]">
                      <span>ID: {result.experiment_id.slice(0, 8)}…</span>
                      <span>•</span>
                      <span>Seed: {result.seed}</span>
                      <span>•</span>
                      <span>Digest: {result.sample_digest}</span>
                    </CardDescription>
                  </div>
                  <div className="flex gap-2">
                    <a
                      href={api.getReportUrl(result.experiment_id, "json")}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      JSON Report
                    </a>
                    <a
                      href={api.getReportUrl(result.experiment_id, "csv")}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      CSV Report
                    </a>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-5">
                {/* Summary KPI Grid */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="text-[11px] text-slate-500">Overall Detection</div>
                    <div className="mt-1 font-mono text-xl font-bold text-slate-900">
                      {formatPct(result.overall.detection_rate ?? 0)}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-slate-500">
                      95% CI [{formatPct(result.overall.ci_95_low ?? 0, 1)},{" "}
                      {formatPct(result.overall.ci_95_high ?? 0, 1)}]
                    </div>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
                    <div className="text-[11px] text-emerald-700">Check-Digit Caught</div>
                    <div className="mt-1 font-mono text-xl font-bold text-emerald-800">
                      {formatPct(result.overall.check_digit_detection_rate ?? 0)}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-emerald-700">
                      {(result.overall.detected_by_check_digit ?? 0).toLocaleString()} trials
                    </div>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3">
                    <div className="text-[11px] text-amber-700">Length-Check Caught</div>
                    <div className="mt-1 font-mono text-xl font-bold text-amber-800">
                      {formatPct(result.overall.length_check_detection_rate ?? 0)}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-amber-700">
                      {(result.overall.detected_by_length_check ?? 0).toLocaleString()} trials
                    </div>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-3">
                    <div className="text-[11px] text-rose-700">Undetected</div>
                    <div className="mt-1 font-mono text-xl font-bold text-rose-800">
                      {(result.overall.undetected ?? 0).toLocaleString()}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-rose-700">
                      of {(result.overall.effective_trials ?? 0).toLocaleString()} effective
                    </div>
                  </div>
                </div>

                {/* Chart.js Stacked Breakdown */}
                {chartData && (
                  <div className="h-72 w-full rounded-xl border border-slate-200 bg-white p-3">
                    <Bar
                      data={chartData}
                      options={{
                        responsive: true,
                        maintainAspectRatio: false,
                        plugins: {
                          legend: { position: "top" as const },
                          title: {
                            display: true,
                            text: "Detection Mechanism Breakdown by Error Type (%)",
                            font: { size: 13, weight: 600 },
                          },
                        },
                        scales: {
                          x: { stacked: true },
                          y: {
                            stacked: true,
                            min: 0,
                            max: 100,
                            ticks: {
                              callback: (v) => `${v}%`,
                            },
                          },
                        },
                      }}
                    />
                  </div>
                )}

                {/* Detailed Table */}
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-3 py-2.5">Error Type</th>
                        <th className="px-3 py-2.5 text-right">Effective</th>
                        <th className="px-3 py-2.5 text-right">Skipped</th>
                        <th className="px-3 py-2.5 text-right">Check-Digit %</th>
                        <th className="px-3 py-2.5 text-right">Length-Check %</th>
                        <th className="px-3 py-2.5 text-right">Total Rate</th>
                        <th className="px-3 py-2.5 text-right">95% Wilson CI</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      {result.per_error_type.map((row) => (
                        <tr key={row.error_type} className="hover:bg-slate-50/70">
                          <td className="px-3 py-2 font-sans font-medium text-slate-800">
                            {formatErrorTypeLabel(row.error_type, errorLabelMap)}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-700">
                            {row.effective_trials.toLocaleString()}
                          </td>
                          <td className="px-3 py-2 text-right text-slate-500">
                            {row.skipped_noop}
                          </td>
                          <td className="px-3 py-2 text-right text-emerald-700">
                            {formatPct(row.check_digit_detection_rate)}
                          </td>
                          <td className="px-3 py-2 text-right text-amber-700">
                            {formatPct(row.length_check_detection_rate)}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-slate-900">
                            <Badge
                              variant={
                                row.detection_rate >= 0.999
                                  ? "success"
                                  : row.detection_rate >= 0.9
                                  ? "default"
                                  : "warning"
                              }
                            >
                              {formatPct(row.detection_rate)}
                            </Badge>
                          </td>
                          <td className="px-3 py-2 text-right text-slate-500">
                            [{formatPct(row.ci_95_low, 1)}, {formatPct(row.ci_95_high, 1)}]
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </>
        ) : (
          <Card className="h-full">
            <CardContent className="flex min-h-[420px] flex-col items-center justify-center p-10 text-center">
              <BarChart3 className="mb-3 h-10 w-10 text-slate-300" />
              <h3 className="text-sm font-semibold text-slate-800">
                Configure and run a reproducible bulk benchmark
              </h3>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
                Compare how check-digit arithmetic versus length validation catches single
                substitutions, double substitutions, adjacent transpositions, deletions, and
                insertions with 95% Wilson confidence intervals.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};
