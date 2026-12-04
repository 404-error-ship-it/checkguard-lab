import React, { useCallback, useEffect, useId, useMemo, useState } from "react";
import { Bar } from "react-chartjs-2";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  Play,
  RefreshCw,
  Scale,
  TrendingDown,
} from "lucide-react";
import { PatternAnalysisResponse, SmartInsight, api } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CHART_COLORS } from "@/lib/chart";
import { cn } from "@/lib/utils";

interface PatternAnalyzerViewProps {
  refreshToken: number;
  onExperimentSaved?: () => void;
}

const INSIGHT_STYLE: Record<
  SmartInsight["kind"],
  { border: string; bg: string; icon: React.FC<{ className?: string }>; iconColor: string; badge: "success" | "destructive" | "default" | "warning" }
> = {
  strength: {
    border: "border-[#065F46]/80",
    bg: "bg-[#064E3B]/20",
    icon: CheckCircle2,
    iconColor: "text-[#34D399]",
    badge: "success",
  },
  weakness: {
    border: "border-[#7F1D1D]/80",
    bg: "bg-[#7F1D1D]/20",
    icon: TrendingDown,
    iconColor: "text-[#F87171]",
    badge: "destructive",
  },
  comparison: {
    border: "border-[#1E3A8A]/80",
    bg: "bg-[#172554]/25",
    icon: Scale,
    iconColor: "text-[#60A5FA]",
    badge: "default",
  },
  recommendation: {
    border: "border-[#78350F]/80",
    bg: "bg-[#78350F]/20",
    icon: AlertTriangle,
    iconColor: "text-[#FBBF24]",
    badge: "warning",
  },
};

export const PatternAnalyzerView: React.FC<PatternAnalyzerViewProps> = ({
  refreshToken,
  onExperimentSaved,
}) => {
  const sampleId = useId();
  const lenId = useId();
  const seedId = useId();

  const [sampleCount, setSampleCount] = useState(200);
  const [numberLength, setNumberLength] = useState(13);
  const [seed, setSeed] = useState(42);
  const [persist, setPersist] = useState(true);

  const [report, setReport] = useState<PatternAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadStoredSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getPatternSummary(50);
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load pattern summary");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStoredSummary();
  }, [loadStoredSummary, refreshToken]);

  const handleRunComparison = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api.analyzePatterns({
        algorithms: ["luhn", "ean13"],
        sample_count: sampleCount,
        number_length: numberLength,
        seed,
        persist,
      });
      setReport(res);
      if (persist) {
        onExperimentSaved?.();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pattern analysis failed");
    } finally {
      setLoading(false);
    }
  };

  const detectionComparisonChart = useMemo(() => {
    if (!report || report.status === "empty") return null;
    return {
      labels: report.algorithm_comparison.map((c) => c.label),
      datasets: [
        {
          label: "Luhn Detection %",
          data: report.algorithm_comparison.map((c) => c.luhn?.detection_percentage ?? 0),
          backgroundColor: CHART_COLORS.cobalt,
          borderRadius: 4,
        },
        {
          label: "EAN-13 Detection %",
          data: report.algorithm_comparison.map((c) => c.ean13?.detection_percentage ?? 0),
          backgroundColor: CHART_COLORS.teal,
          borderRadius: 4,
        },
      ],
    };
  }, [report]);

  const detectedVsMissedChart = useMemo(() => {
    if (!report || report.status === "empty") return null;
    return {
      labels: report.categories.map((c) => c.label),
      datasets: [
        {
          label: "Detected Errors",
          data: report.categories.map((c) => c.errors_detected),
          backgroundColor: CHART_COLORS.teal,
          borderRadius: 4,
        },
        {
          label: "Passed Validation (Missed)",
          data: report.categories.map((c) => c.errors_passed),
          backgroundColor: CHART_COLORS.crimson,
          borderRadius: 4,
        },
      ],
    };
  }, [report]);

  const luhnOverall = report?.overall_by_algorithm?.luhn;
  const ean13Overall = report?.overall_by_algorithm?.ean13;

  return (
    <div className="space-y-5">
      {/* Configuration & Trigger Bar */}
      <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1D2534] pb-4">
          <div>
            <h2 className="text-[16px] font-semibold text-[#F1F5F9]">
              Smart Error Pattern Analyzer
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Compare Luhn and EAN-13 across the 5 human transcription error patterns with live
              backend metrics and rule-based insights.
            </p>
          </div>
          {report && (
            <Badge variant="outline" className="font-mono">
              Source: {report.source === "fresh_simulation" ? "Live Comparison" : "Stored Ledger"} ·{" "}
              {report.experiments_analyzed} runs
            </Badge>
          )}
        </div>

        <form onSubmit={handleRunComparison} className="space-y-4 pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <label htmlFor={sampleId} className="block text-xs font-medium text-[#CBD5E1]">
                Samples per Algorithm
              </label>
              <Input
                id={sampleId}
                type="number"
                min={1}
                max={5000}
                value={sampleCount}
                onChange={(e) => setSampleCount(Math.max(1, Number(e.target.value) || 1))}
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor={lenId} className="block text-xs font-medium text-[#CBD5E1]">
                Identifier Length (13 for Luhn vs EAN-13)
              </label>
              <Input
                id={lenId}
                type="number"
                min={2}
                max={64}
                value={numberLength}
                onChange={(e) => setNumberLength(Math.max(2, Number(e.target.value) || 13))}
                className="font-mono"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor={seedId} className="block text-xs font-medium text-[#CBD5E1]">
                Reproducibility Seed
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

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#1D2534] pt-4">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-[#CBD5E1]">
              <input
                type="checkbox"
                checked={persist}
                onChange={(e) => setPersist(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#334155] bg-[#090C11] text-[#3B82F6]"
              />
              Save experiment results to SQLite history
            </label>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={loadStoredSummary}
                disabled={loading}
              >
                <Database className="h-4 w-4" />
                Analyze Stored Runs
              </Button>
              <Button type="submit" disabled={loading}>
                <Play className="h-4 w-4" />
                {loading ? "Analyzing..." : "Run Luhn vs EAN-13 Analysis"}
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
        </form>
      </section>

      {/* Results Dashboard */}
      {report && report.status === "ready" ? (
        <>
          {/* Headline Comparison Strip */}
          <section className="grid grid-cols-2 divide-y divide-[#1F2736] rounded-xl border border-[#222B3B] bg-[#111622] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <div className="text-[11px] font-medium text-[#94A3B8]">Luhn Detection</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#60A5FA]">
                {luhnOverall ? `${luhnOverall.detection_percentage.toFixed(2)}%` : "—"}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[#8B98AC]">
                {luhnOverall
                  ? `${luhnOverall.errors_detected}/${luhnOverall.total_tested} caught`
                  : "Not run"}
              </div>
            </div>

            <div className="p-4">
              <div className="text-[11px] font-medium text-[#94A3B8]">EAN-13 Detection</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#34D399]">
                {ean13Overall ? `${ean13Overall.detection_percentage.toFixed(2)}%` : "—"}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[#8B98AC]">
                {ean13Overall
                  ? `${ean13Overall.errors_detected}/${ean13Overall.total_tested} caught`
                  : "Not run"}
              </div>
            </div>

            <div className="p-4">
              <div className="text-[11px] font-medium text-[#94A3B8]">Overall Leader</div>
              <div className="mt-1 font-mono text-xl font-bold uppercase text-[#F1F5F9]">
                {report.overall_winner === "tie"
                  ? "TIE"
                  : report.overall_winner || "SINGLE"}
              </div>
              <div className="mt-0.5 text-[11px] text-[#8B98AC]">Across all 5 error classes</div>
            </div>

            <div className="p-4">
              <div className="text-[11px] font-medium text-[#94A3B8]">Total Errors Tested</div>
              <div className="mt-1 font-mono text-xl font-bold tabular-nums text-[#F1F5F9]">
                {report.categories
                  .reduce((acc, c) => acc + c.total_tested, 0)
                  .toLocaleString()}
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[#8B98AC]">
                {report.categories
                  .reduce((acc, c) => acc + c.errors_passed, 0)
                  .toLocaleString()}{" "}
                missed total
              </div>
            </div>
          </section>

          {/* Smart Insights Panel */}
          <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5 space-y-3.5">
            <div>
              <h3 className="text-[15px] font-semibold text-[#F1F5F9]">Smart Insights</h3>
              <p className="mt-0.5 text-xs text-[#94A3B8]">
                Rule-based conclusions derived from actual detection and miss counts.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {report.insights.map((ins, idx) => {
                const st = INSIGHT_STYLE[ins.kind];
                const Icon = st.icon;
                return (
                  <div
                    key={`${ins.title}-${idx}`}
                    className={cn("rounded-xl border p-4 space-y-2", st.border, st.bg)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Icon className={cn("h-4 w-4 shrink-0", st.iconColor)} />
                        <span className="text-[13px] font-semibold text-[#F1F5F9]">
                          {ins.title}
                        </span>
                      </div>
                      <Badge variant={st.badge} className="font-mono tabular-nums">
                        {ins.metric_label}
                      </Badge>
                    </div>
                    <p className="text-xs leading-relaxed text-[#CBD5E1]">{ins.detail}</p>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Dual Visualizations: Detection Rate Bar Chart + Detected vs Missed Chart */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {detectionComparisonChart && (
              <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#F1F5F9]">
                    Detection Rate Comparison (%)
                  </h3>
                  <p className="text-xs text-[#94A3B8]">Luhn vs EAN-13 per error category.</p>
                </div>
                <div className="h-64 w-full rounded-xl border border-[#1F2736] bg-[#090C11] p-3">
                  <Bar
                    data={detectionComparisonChart}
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
              </section>
            )}

            {detectedVsMissedChart && (
              <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#F1F5F9]">
                    Detected vs Missed Error Counts
                  </h3>
                  <p className="text-xs text-[#94A3B8]">
                    Combined errors caught vs errors that passed validation.
                  </p>
                </div>
                <div className="h-64 w-full rounded-xl border border-[#1F2736] bg-[#090C11] p-3">
                  <Bar
                    data={detectedVsMissedChart}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      scales: {
                        x: { stacked: true },
                        y: { stacked: true, beginAtZero: true },
                      },
                    }}
                  />
                </div>
              </section>
            )}
          </div>

          {/* Error Category & Algorithm Comparison Table */}
          <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5 space-y-3">
            <div>
              <h3 className="text-[15px] font-semibold text-[#F1F5F9]">
                Error Category Comparison Matrix
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Detailed per-pattern totals, missed counts, and head-to-head algorithm winner.
              </p>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[#1F2736] bg-[#090C11]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1F2736] bg-[#111622] text-[11px] font-semibold text-[#94A3B8]">
                  <tr>
                    <th className="px-3 py-2.5">Error Category</th>
                    <th className="px-3 py-2.5 text-right">Tested</th>
                    <th className="px-3 py-2.5 text-right">Detected</th>
                    <th className="px-3 py-2.5 text-right">Missed</th>
                    <th className="px-3 py-2.5 text-right">Detection %</th>
                    <th className="px-3 py-2.5 text-right">Missed %</th>
                    <th className="px-3 py-2.5 text-right">Luhn %</th>
                    <th className="px-3 py-2.5 text-right">EAN-13 %</th>
                    <th className="px-3 py-2.5 text-right">Winner</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#181E2B] font-mono tabular-nums">
                  {report.categories.map((cat) => {
                    const comp = report.algorithm_comparison.find(
                      (c) => c.error_type === cat.error_type
                    );
                    return (
                      <tr key={cat.error_type} className="hover:bg-[#131926]">
                        <td className="px-3 py-2.5 font-sans font-medium text-[#F1F5F9]">
                          {cat.label}
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#CBD5E1]">
                          {cat.total_tested.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#34D399]">
                          {cat.errors_detected.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#F87171]">
                          {cat.errors_passed.toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold text-[#F1F5F9]">
                          {cat.detection_percentage.toFixed(2)}%
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#94A3B8]">
                          {cat.missed_percentage.toFixed(2)}%
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#93C5FD]">
                          {comp?.luhn ? `${comp.luhn.detection_percentage.toFixed(2)}%` : "—"}
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#6EE7B7]">
                          {comp?.ean13 ? `${comp.ean13.detection_percentage.toFixed(2)}%` : "—"}
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {comp?.winner ? (
                            <Badge
                              variant={
                                comp.winner === "ean13"
                                  ? "success"
                                  : comp.winner === "luhn"
                                  ? "default"
                                  : "outline"
                              }
                              className="uppercase"
                            >
                              {comp.winner === "tie"
                                ? "Tie"
                                : `${comp.winner} (+${Math.abs(comp.delta_pct).toFixed(1)}%)`}
                            </Badge>
                          ) : (
                            <span className="text-[#64748B]">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <section className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2A3548] bg-[#0D111A] p-10 text-center">
          <Activity className="mb-3 h-8 w-8 text-[#60A5FA]" />
          <h3 className="text-sm font-semibold text-[#F1F5F9]">
            No Stored Experiment Results Yet
          </h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#94A3B8]">
            Click <strong className="text-[#E2E8F0]">Run Luhn vs EAN-13 Analysis</strong> above to
            execute real seeded simulations across all 5 error categories and compute live metrics
            and insights.
          </p>
        </section>
      )}
    </div>
  );
};
