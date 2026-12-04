import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Bar } from "react-chartjs-2";
import { ChevronDown, ChevronRight, Download, RefreshCw } from "lucide-react";
import {
  AlgorithmInfo,
  AnalyticsResponse,
  ErrorTypeInfo,
  ExperimentSummaryItem,
  api,
} from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CHART_COLORS, formatErrorTypeLabel, formatPct } from "@/lib/chart";
import { cn } from "@/lib/utils";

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
    const palette = [CHART_COLORS.cobalt, CHART_COLORS.teal, CHART_COLORS.amber, CHART_COLORS.slate];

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
    <div className="space-y-5">
      <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1D2534] pb-4">
          <div>
            <h2 className="text-[16px] font-semibold text-[#F1F5F9]">
              Cross-Run Aggregate Analytics
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Aggregated across {analytics?.total_experiments ?? 0} stored experiments.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-[#222B3B] bg-[#090C11] p-0.5">
              <button
                type="button"
                onClick={() => setAlgoFilter("")}
                className={cn(
                  "rounded-md px-2.5 py-1 text-xs font-medium",
                  algoFilter === ""
                    ? "bg-[#1C2538] text-[#F1F5F9]"
                    : "text-[#94A3B8] hover:text-[#F1F5F9]"
                )}
              >
                All
              </button>
              {algorithms.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  onClick={() => setAlgoFilter(a.key)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-xs font-medium",
                    algoFilter === a.key
                      ? "bg-[#1C2538] text-[#F1F5F9]"
                      : "text-[#94A3B8] hover:text-[#F1F5F9]"
                  )}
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

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-[#7F1D1D] bg-[#7F1D1D]/25 px-3 py-2 text-xs text-[#FCA5A5]"
          >
            {error}
          </div>
        )}

        {comparisonChart ? (
          <>
            <div className="h-64 w-full rounded-xl border border-[#1F2736] bg-[#090C11] p-3">
              <Bar
                data={comparisonChart}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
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

            <div className="overflow-x-auto rounded-xl border border-[#1F2736] bg-[#090C11]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1F2736] bg-[#111622] text-[11px] font-semibold text-[#94A3B8]">
                  <tr>
                    <th className="px-3 py-2.5">Algorithm</th>
                    <th className="px-3 py-2.5">Error Type</th>
                    <th className="px-3 py-2.5 text-right">Runs</th>
                    <th className="px-3 py-2.5 text-right">Trials</th>
                    <th className="px-3 py-2.5 text-right">Check-Digit %</th>
                    <th className="px-3 py-2.5 text-right">Length-Check %</th>
                    <th className="px-3 py-2.5 text-right">Total Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#181E2B] font-mono tabular-nums">
                  {analytics?.by_algorithm_and_error_type.map((b) => (
                    <tr
                      key={`${b.algorithm}-${b.error_type}`}
                      className="hover:bg-[#131926]"
                    >
                      <td className="px-3 py-2 font-semibold uppercase text-[#F1F5F9]">
                        {b.algorithm}
                      </td>
                      <td className="px-3 py-2 font-sans text-[#CBD5E1]">
                        {formatErrorTypeLabel(b.error_type, errorLabelMap)}
                      </td>
                      <td className="px-3 py-2 text-right text-[#94A3B8]">
                        {b.experiments_count}
                      </td>
                      <td className="px-3 py-2 text-right text-[#CBD5E1]">
                        {b.effective_trials.toLocaleString()}
                      </td>
                      <td className="px-3 py-2 text-right text-[#34D399]">
                        {formatPct(b.check_digit_detection_rate)}
                      </td>
                      <td className="px-3 py-2 text-right text-[#FBBF24]">
                        {formatPct(b.length_check_detection_rate)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-[#F1F5F9]">
                        {formatPct(b.detection_rate)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-[#2A3548] bg-[#0D111A] p-8 text-center text-xs text-[#8B98AC]">
            No persisted experiments yet. Run a Confidence Benchmark or Exhaustive Scan to populate history.
          </div>
        )}
      </section>

      <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5 space-y-3">
        <div>
          <h3 className="text-[15px] font-semibold text-[#F1F5F9]">Persisted Experiment Ledger</h3>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            Reproducible metadata and JSON/CSV reports (zero raw identifiers stored).
          </p>
        </div>

        {experiments.length === 0 ? (
          <p className="text-xs text-[#8B98AC]">No experiments recorded yet.</p>
        ) : (
          <div className="divide-y divide-[#1D2534] overflow-hidden rounded-xl border border-[#1F2736] bg-[#090C11]">
            {experiments.map((exp) => {
              const isExpanded = expandedId === exp.id;
              const overallRate = exp.summary?.detection_rate ?? 0;
              return (
                <div key={exp.id}>
                  <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setExpandedId(isExpanded ? null : exp.id)}
                      className="flex flex-1 items-center gap-2.5 text-left"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 text-[#8B98AC]" />
                      ) : (
                        <ChevronRight className="h-4 w-4 text-[#8B98AC]" />
                      )}
                      <Badge variant="outline" className="font-mono uppercase">
                        {exp.algorithm}
                      </Badge>
                      <Badge variant={exp.experiment_type === "bulk" ? "default" : "warning"}>
                        {exp.experiment_type}
                      </Badge>
                      <span className="font-mono text-xs tabular-nums text-[#94A3B8]">
                        len {exp.number_length} ·{" "}
                        {exp.experiment_type === "bulk"
                          ? `${exp.sample_count} samples (seed ${exp.seed ?? "—"})`
                          : "exhaustive"}
                      </span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#F1F5F9]">
                        {formatPct(overallRate)} caught
                      </span>
                    </button>

                    <div className="flex items-center gap-2">
                      <a
                        href={api.getReportUrl(exp.id, "json")}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-[#273142] bg-[#141A27] px-2 py-1 text-[11px] font-medium text-[#E2E8F0] hover:border-[#3B82F6]"
                      >
                        <Download className="h-3 w-3" />
                        JSON
                      </a>
                      <a
                        href={api.getReportUrl(exp.id, "csv")}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-[#273142] bg-[#141A27] px-2 py-1 text-[11px] font-medium text-[#E2E8F0] hover:border-[#3B82F6]"
                      >
                        <Download className="h-3 w-3" />
                        CSV
                      </a>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-[#1D2534] bg-[#0D111A] px-4 py-3">
                      <div className="mb-2 flex flex-wrap gap-4 font-mono text-[11px] text-[#8B98AC]">
                        <span>ID: {exp.id}</span>
                        <span>{new Date(exp.created_at).toLocaleString()}</span>
                        {typeof exp.parameters?.sample_digest === "string" && (
                          <span>Digest: {exp.parameters.sample_digest}</span>
                        )}
                      </div>
                      <div className="overflow-x-auto rounded-lg border border-[#1F2736] bg-[#090C11]">
                        <table className="w-full text-left text-xs">
                          <thead className="border-b border-[#1F2736] bg-[#111622] text-[10px] font-semibold uppercase text-[#94A3B8]">
                            <tr>
                              <th className="px-3 py-1.5">Error Type</th>
                              <th className="px-3 py-1.5 text-right">Effective</th>
                              <th className="px-3 py-1.5 text-right">Check-Digit %</th>
                              <th className="px-3 py-1.5 text-right">Length-Check %</th>
                              <th className="px-3 py-1.5 text-right">Total %</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#181E2B] font-mono tabular-nums">
                            {exp.per_error_type.map((row) => (
                              <tr key={row.error_type}>
                                <td className="px-3 py-1.5 font-sans text-[#CBD5E1]">
                                  {formatErrorTypeLabel(row.error_type, errorLabelMap)}
                                </td>
                                <td className="px-3 py-1.5 text-right text-[#CBD5E1]">
                                  {row.effective_trials}
                                </td>
                                <td className="px-3 py-1.5 text-right text-[#34D399]">
                                  {formatPct(row.check_digit_detection_rate)}
                                </td>
                                <td className="px-3 py-1.5 text-right text-[#FBBF24]">
                                  {formatPct(row.length_check_detection_rate)}
                                </td>
                                <td className="px-3 py-1.5 text-right font-semibold text-[#F1F5F9]">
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
      </section>
    </div>
  );
};
