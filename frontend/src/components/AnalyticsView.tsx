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
        borderRadius: 3,
      })),
    };
  }, [analytics, errorLabelMap]);

  return (
    <div className="space-y-6">
      <section className="rounded-lg border border-[#DCDAD1] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECEAE3] px-5 py-4">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#14171A]">
              Cross-Run Aggregate Analytics
            </h2>
            <p className="mt-0.5 text-xs text-[#525860]">
              Aggregated detection metrics across {analytics?.total_experiments ?? 0} stored
              experiments.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-md border border-[#DCDAD1] bg-[#EEEDE7] p-0.5">
              <button
                type="button"
                onClick={() => setAlgoFilter("")}
                className={`rounded-[5px] px-2.5 py-1 text-xs font-medium ${
                  algoFilter === ""
                    ? "bg-white text-[#14171A] shadow-sm"
                    : "text-[#525860] hover:text-[#14171A]"
                }`}
              >
                All
              </button>
              {algorithms.map((a) => (
                <button
                  key={a.key}
                  type="button"
                  onClick={() => setAlgoFilter(a.key)}
                  className={`rounded-[5px] px-2.5 py-1 text-xs font-medium ${
                    algoFilter === a.key
                      ? "bg-white text-[#14171A] shadow-sm"
                      : "text-[#525860] hover:text-[#14171A]"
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

        <div className="space-y-5 p-5">
          {error && (
            <div
              role="alert"
              className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
            >
              {error}
            </div>
          )}

          {comparisonChart ? (
            <>
              <div className="h-72 w-full rounded-lg border border-[#DCDAD1] bg-white p-3">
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

              <div className="overflow-x-auto rounded-lg border border-[#DCDAD1]">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#DCDAD1] bg-[#F6F5F1] text-[11px] font-semibold text-[#525860]">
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
                  <tbody className="divide-y divide-[#ECEAE3] font-mono tabular-nums">
                    {analytics?.by_algorithm_and_error_type.map((b) => (
                      <tr
                        key={`${b.algorithm}-${b.error_type}`}
                        className="hover:bg-[#F6F5F1]/60"
                      >
                        <td className="px-3 py-2 font-semibold uppercase text-[#14171A]">
                          {b.algorithm}
                        </td>
                        <td className="px-3 py-2 font-sans text-[#3D4249]">
                          {formatErrorTypeLabel(b.error_type, errorLabelMap)}
                        </td>
                        <td className="px-3 py-2 text-right text-[#525860]">
                          {b.experiments_count}
                        </td>
                        <td className="px-3 py-2 text-right text-[#3D4249]">
                          {b.effective_trials.toLocaleString()}
                        </td>
                        <td className="px-3 py-2 text-right text-[#0F766E]">
                          {formatPct(b.check_digit_detection_rate)}
                        </td>
                        <td className="px-3 py-2 text-right text-[#B45309]">
                          {formatPct(b.length_check_detection_rate)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold text-[#14171A]">
                          {formatPct(b.detection_rate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="rounded-lg border border-dashed border-[#C8C5BA] bg-[#F6F5F1] p-8 text-center text-xs text-[#525860]">
              No persisted experiments yet. Run a Confidence Analysis, Bulk Benchmark, or Exhaustive
              Scan to populate history.
            </div>
          )}
        </div>
      </section>

      {/* Persisted Experiment Ledger */}
      <section className="rounded-lg border border-[#DCDAD1] bg-white">
        <div className="border-b border-[#ECEAE3] px-5 py-4">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#14171A]">
            Persisted Experiment Ledger
          </h2>
          <p className="mt-0.5 text-xs text-[#525860]">
            Reproducible metadata and downloadable JSON/CSV audit reports (zero raw numbers stored).
          </p>
        </div>

        <div className="p-5">
          {experiments.length === 0 ? (
            <p className="text-xs text-[#525860]">No experiments recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#ECEAE3] rounded-lg border border-[#DCDAD1]">
              {experiments.map((exp) => {
                const isExpanded = expandedId === exp.id;
                const overallRate = exp.summary?.detection_rate ?? 0;
                return (
                  <div key={exp.id} className="bg-white">
                    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : exp.id)}
                        className="flex flex-1 items-center gap-3 text-left"
                      >
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4 text-[#757B84]" />
                        ) : (
                          <ChevronRight className="h-4 w-4 text-[#757B84]" />
                        )}
                        <Badge variant="outline" className="font-mono uppercase">
                          {exp.algorithm}
                        </Badge>
                        <Badge variant={exp.experiment_type === "bulk" ? "default" : "warning"}>
                          {exp.experiment_type}
                        </Badge>
                        <span className="font-mono text-xs tabular-nums text-[#525860]">
                          len {exp.number_length} ·{" "}
                          {exp.experiment_type === "bulk"
                            ? `${exp.sample_count} samples (seed ${exp.seed ?? "—"})`
                            : "exhaustive"}
                        </span>
                        <span className="font-mono text-xs font-semibold tabular-nums text-[#14171A]">
                          {formatPct(overallRate)} caught
                        </span>
                      </button>

                      <div className="flex items-center gap-2">
                        <span className="hidden font-mono text-[11px] text-[#757B84] sm:inline">
                          {new Date(exp.created_at).toLocaleString()}
                        </span>
                        <a
                          href={api.getReportUrl(exp.id, "json")}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-[#DCDAD1] bg-[#F6F5F1] px-2 py-1 text-[11px] font-medium text-[#14171A] hover:bg-[#EEEDE7]"
                        >
                          <Download className="h-3 w-3" />
                          JSON
                        </a>
                        <a
                          href={api.getReportUrl(exp.id, "csv")}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-[#DCDAD1] bg-[#F6F5F1] px-2 py-1 text-[11px] font-medium text-[#14171A] hover:bg-[#EEEDE7]"
                        >
                          <Download className="h-3 w-3" />
                          CSV
                        </a>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="border-t border-[#ECEAE3] bg-[#F6F5F1] px-4 py-3">
                        <div className="mb-2 flex flex-wrap gap-4 font-mono text-[11px] text-[#525860]">
                          <span>Experiment ID: {exp.id}</span>
                          {typeof exp.parameters?.sample_digest === "string" && (
                            <span>Sample Digest: {exp.parameters.sample_digest}</span>
                          )}
                        </div>
                        <div className="overflow-x-auto rounded-md border border-[#DCDAD1] bg-white">
                          <table className="w-full text-left text-xs">
                            <thead className="border-b border-[#DCDAD1] bg-[#F6F5F1] text-[10px] font-semibold uppercase text-[#525860]">
                              <tr>
                                <th className="px-3 py-1.5">Error Type</th>
                                <th className="px-3 py-1.5 text-right">Effective</th>
                                <th className="px-3 py-1.5 text-right">Check-Digit %</th>
                                <th className="px-3 py-1.5 text-right">Length-Check %</th>
                                <th className="px-3 py-1.5 text-right">Total %</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ECEAE3] font-mono tabular-nums">
                              {exp.per_error_type.map((row) => (
                                <tr key={row.error_type}>
                                  <td className="px-3 py-1.5 font-sans text-[#3D4249]">
                                    {formatErrorTypeLabel(row.error_type, errorLabelMap)}
                                  </td>
                                  <td className="px-3 py-1.5 text-right">
                                    {row.effective_trials}
                                  </td>
                                  <td className="px-3 py-1.5 text-right text-[#0F766E]">
                                    {formatPct(row.check_digit_detection_rate)}
                                  </td>
                                  <td className="px-3 py-1.5 text-right text-[#B45309]">
                                    {formatPct(row.length_check_detection_rate)}
                                  </td>
                                  <td className="px-3 py-1.5 text-right font-semibold text-[#14171A]">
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
        </div>
      </section>
    </div>
  );
};
