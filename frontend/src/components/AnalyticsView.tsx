import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Bar } from "react-chartjs-2";
import {
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  RefreshCw,
} from "lucide-react";
import {
  AlgorithmInfo,
  AnalyticsResponse,
  ErrorTypeInfo,
  ExperimentSummaryItem,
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
import { formatErrorTypeLabel, formatPct } from "@/lib/chart";

interface AnalyticsViewProps {
  algorithms: AlgorithmInfo[];
  errorTypes: ErrorTypeInfo[];
  refreshToken: number;
}

export const AnalyticsView: React.FC<AnalyticsViewProps> = ({
  algorithms,
  errorTypes,
  refreshToken,
}) => {
  const [algoFilter, setAlgoFilter] = useState<string>("");
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [experiments, setExperiments] = useState<ExperimentSummaryItem[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errorLabelMap = useMemo(
    () => Object.fromEntries(errorTypes.map((et) => [et.key, et.label])),
    [errorTypes]
  );

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [analyticsRes, expRes] = await Promise.all([
        api.getAnalytics(algoFilter || undefined),
        api.listExperiments(30),
      ]);
      setAnalytics(analyticsRes);
      setExperiments(expRes.experiments);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load stored analytics");
    } finally {
      setLoading(false);
    }
  }, [algoFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData, refreshToken]);

  const comparisonChart = useMemo(() => {
    if (!analytics || analytics.by_algorithm_and_error_type.length === 0) return null;
    const buckets = analytics.by_algorithm_and_error_type;
    const distinctAlgos = Array.from(new Set(buckets.map((b) => b.algorithm)));
    const distinctErrors = Array.from(new Set(buckets.map((b) => b.error_type)));

    const palette = [
      "rgba(37, 99, 235, 0.85)",
      "rgba(124, 58, 237, 0.85)",
      "rgba(16, 185, 129, 0.85)",
      "rgba(245, 158, 11, 0.85)",
    ];

    return {
      labels: distinctErrors.map((e) => formatErrorTypeLabel(e, errorLabelMap)),
      datasets: distinctAlgos.map((algoKey, idx) => ({
        label: algoKey.toUpperCase(),
        data: distinctErrors.map((errKey) => {
          const match = buckets.find(
            (b) => b.algorithm === algoKey && b.error_type === errKey
          );
          return match ? Number((match.detection_rate * 100).toFixed(2)) : 0;
        }),
        backgroundColor: palette[idx % palette.length],
        borderRadius: 4,
      })),
    };
  }, [analytics, errorLabelMap]);

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Database className="h-4 w-4 text-blue-600" />
                Cross-Experiment Aggregate Analytics
              </CardTitle>
              <CardDescription>
                Aggregated metrics across persisted SQLite runs ({analytics?.total_experiments ?? 0}{" "}
                experiments matching filter).
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setAlgoFilter("")}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    algoFilter === ""
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  All
                </button>
                {algorithms.map((a) => (
                  <button
                    key={a.key}
                    type="button"
                    onClick={() => setAlgoFilter(a.key)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                      algoFilter === a.key
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    {a.key.toUpperCase()}
                  </button>
                ))}
              </div>
              <Button variant="outline" size="sm" onClick={fetchData} disabled={loading}>
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-5">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          {comparisonChart ? (
            <>
              <div className="h-72 w-full rounded-xl border border-slate-200 bg-white p-3">
                <Bar
                  data={comparisonChart}
                  options={{
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                      legend: { position: "top" as const },
                      title: {
                        display: true,
                        text: "Overall Detection Rate Across Stored Experiments (%)",
                        font: { size: 13, weight: 600 },
                      },
                    },
                    scales: {
                      y: {
                        min: 0,
                        max: 100,
                        ticks: { callback: (v) => `${v}%` },
                      },
                    },
                  }}
                />
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-3 py-2.5">Algorithm</th>
                      <th className="px-3 py-2.5">Error Type</th>
                      <th className="px-3 py-2.5 text-right">Runs</th>
                      <th className="px-3 py-2.5 text-right">Effective Trials</th>
                      <th className="px-3 py-2.5 text-right">Check-Digit %</th>
                      <th className="px-3 py-2.5 text-right">Length-Check %</th>
                      <th className="px-3 py-2.5 text-right">Total Rate</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {analytics?.by_algorithm_and_error_type.map((b) => (
                      <tr
                        key={`${b.algorithm}-${b.error_type}`}
                        className="hover:bg-slate-50/70"
                      >
                        <td className="px-3 py-2 font-semibold uppercase text-slate-800">
                          {b.algorithm}
                        </td>
                        <td className="px-3 py-2 font-sans text-slate-700">
                          {formatErrorTypeLabel(b.error_type, errorLabelMap)}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-600">
                          {b.experiments_count}
                        </td>
                        <td className="px-3 py-2 text-right text-slate-700">
                          {b.effective_trials.toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right text-emerald-700">
                          {formatPct(b.check_digit_detection_rate)}
                        </td>
                        <td className="px-3 py-2 text-right text-amber-700">
                          {formatPct(b.length_check_detection_rate)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-slate-900">
                          {formatPct(b.detection_rate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center text-xs text-slate-500">
              No persisted experiments yet. Run a Bulk Benchmark or Exhaustive Scan to populate
              cross-run analytics.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Persisted Experiments Ledger */}
      <Card>
        <CardHeader>
          <CardTitle>Persisted Experiment Ledger</CardTitle>
          <CardDescription>
            Recent bulk and exhaustive runs with reproducible metadata and downloadable reports.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {experiments.length === 0 ? (
            <p className="text-xs text-slate-500">No experiments recorded yet.</p>
          ) : (
            <div className="space-y-2">
              {experiments.map((exp) => {
                const isExpanded = expandedId === exp.id;
                const overallRate = exp.summary?.detection_rate ?? 0;
                return (
                  <div
                    key={exp.id}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : exp.id)}
                        className="flex flex-1 items-center gap-3 text-left"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4 text-slate-400" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-slate-400" />
                        )}
                        <Badge variant="outline" className="font-mono uppercase">
                          {exp.algorithm}
                        </Badge>
                        <Badge variant={exp.experiment_type === "bulk" ? "default" : "warning"}>
                          {exp.experiment_type}
                        </Badge>
                        <span className="font-mono text-xs text-slate-600">
                          len {exp.number_length} •{" "}
                          {exp.experiment_type === "bulk"
                            ? `${exp.sample_count} samples (seed ${exp.seed ?? "—"})`
                            : "exhaustive"}
                        </span>
                        <span className="font-mono text-xs font-semibold text-slate-900">
                          {formatPct(overallRate)} caught
                        </span>
                      </button>

                      <div className="flex items-center gap-2">
                        <span className="hidden font-mono text-[11px] text-slate-400 sm:inline">
                          {new Date(exp.created_at).toLocaleString()}
                        </span>
                        <a
                          href={api.getReportUrl(exp.id, "json")}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-3 w-3" />
                          JSON
                        </a>
                        <a
                          href={api.getReportUrl(exp.id, "csv")}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-3 w-3" />
                          CSV
                        </a>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3">
                        <div className="mb-2 flex flex-wrap gap-4 font-mono text-[11px] text-slate-500">
                          <span>Experiment ID: {exp.id}</span>
                          {typeof exp.parameters?.sample_digest === "string" && (
                            <span>Sample Digest: {exp.parameters.sample_digest}</span>
                          )}
                        </div>
                        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-slate-200 bg-slate-50 text-[10px] uppercase text-slate-500">
                              <tr>
                                <th className="px-3 py-1.5">Error Type</th>
                                <th className="px-3 py-1.5 text-right">Effective</th>
                                <th className="px-3 py-1.5 text-right">Check-Digit %</th>
                                <th className="px-3 py-1.5 text-right">Length-Check %</th>
                                <th className="px-3 py-1.5 text-right">Total %</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                              {exp.per_error_type.map((row) => (
                                <tr key={row.error_type}>
                                  <td className="px-3 py-1.5 font-sans text-slate-700">
                                    {formatErrorTypeLabel(row.error_type, errorLabelMap)}
                                  </td>
                                  <td className="px-3 py-1.5 text-right">
                                    {row.effective_trials}
                                  </td>
                                  <td className="px-3 py-1.5 text-right text-emerald-700">
                                    {formatPct(row.check_digit_detection_rate)}
                                  </td>
                                  <td className="px-3 py-1.5 text-right text-amber-700">
                                    {formatPct(row.length_check_detection_rate)}
                                  </td>
                                  <td className="px-3 py-1.5 text-right font-semibold">
                                    {formatPct(row.detection_rate)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
