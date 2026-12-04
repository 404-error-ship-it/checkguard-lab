import React, { useId, useMemo, useState } from "react";
import { Bar } from "react-chartjs-2";
import { AlertTriangle, Award, CheckCircle2, Info, Play, XCircle } from "lucide-react";
import { ExecutionEvent, RecommendResponse, api } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { CHART_COLORS, formatErrorTypeLabel, formatPct } from "@/lib/chart";
import { cn } from "@/lib/utils";

const ALL_CATEGORIES = [
  { key: "single_substitution", label: "Single Substitution", defaultWeight: 5 },
  { key: "adjacent_transposition", label: "Adjacent Transposition", defaultWeight: 4 },
  { key: "non_adjacent_transposition", label: "Non-Adjacent Transposition", defaultWeight: 3 },
  { key: "double_substitution", label: "Multiple-Digit Substitution", defaultWeight: 3 },
  { key: "missing_digit", label: "Missing Digit", defaultWeight: 2 },
  { key: "extra_digit", label: "Extra Digit", defaultWeight: 2 },
];

const FORMAT_OPTIONS = [
  { value: "numeric", label: "General Numeric Identifier" },
  { value: "payment_card", label: "Payment Card (PAN)" },
  { value: "imei", label: "IMEI Device ID" },
  { value: "ean13", label: "EAN-13 / GTIN-13 Barcode" },
  { value: "isbn13", label: "ISBN-13 Book Standard" },
  { value: "alphanumeric", label: "Alphanumeric String" },
];

const PRESET_SCENARIOS = [
  { label: "13-digit Head-to-Head", format: "numeric", length: "13", minPct: "85" },
  { label: "16-digit Payment Card", format: "payment_card", length: "16", minPct: "80" },
  { label: "Retail EAN-13 Barcode", format: "ean13", length: "13", minPct: "90" },
];

interface RecommendationViewProps {
  onExperimentSaved?: () => void;
  onExecution: (event: Omit<ExecutionEvent, "id" | "timestamp">) => void;
}

export const RecommendationView: React.FC<RecommendationViewProps> = ({
  onExperimentSaved,
  onExecution,
}) => {
  const fmtId = useId();
  const lenId = useId();
  const minPctId = useId();
  const sizeId = useId();
  const seedId = useId();

  const [identifierFormat, setIdentifierFormat] = useState("numeric");
  const [numberLength, setNumberLength] = useState("13");
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    ALL_CATEGORIES.map((c) => c.key)
  );
  const [weights, setWeights] = useState<Record<string, number>>(
    Object.fromEntries(ALL_CATEGORIES.map((c) => [c.key, c.defaultWeight]))
  );
  const [minDetectionPct, setMinDetectionPct] = useState("85");
  const [benchmarkSize, setBenchmarkSize] = useState("200");
  const [seed, setSeed] = useState("42");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RecommendResponse | null>(null);

  const labelMap = useMemo(
    () => Object.fromEntries(ALL_CATEGORIES.map((c) => [c.key, c.label])),
    []
  );

  const toggleCategory = (key: string) => {
    setSelectedCategories((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedCategories.length === 0) return;
    setLoading(true);
    setError(null);
    const activeWeights = Object.fromEntries(
      selectedCategories.map((cat) => [cat, weights[cat] ?? 1])
    );
    const req = {
      identifier_format: identifierFormat,
      number_length: numberLength.trim() === "" ? undefined : Number(numberLength),
      error_categories: selectedCategories,
      importance_weights: activeWeights,
      min_detection_rate: Math.max(0, Math.min(1, Number(minDetectionPct) / 100)),
      benchmark_size: Number(benchmarkSize) || 200,
      seed: Number(seed) || 42,
    };
    const t0 = performance.now();
    try {
      const res = await api.recommend(req);
      setResult(res);
      onExecution({
        operation: "recommend",
        algorithm: res.recommended_algorithm || "luhn",
        method: "POST",
        endpoint: "/api/v1/recommend",
        status: 200,
        latencyMs: Math.round((performance.now() - t0) * 10) / 10,
        requestPayload: req,
        responsePayload: res,
      });
      onExperimentSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recommendation request failed");
    } finally {
      setLoading(false);
    }
  };

  const comparisonChart = useMemo(() => {
    if (!result || result.ranked_algorithms.length === 0) return null;
    const cats = result.benchmark_metadata.error_categories;
    const palette = [CHART_COLORS.cobalt, CHART_COLORS.teal, CHART_COLORS.amber];
    return {
      labels: cats.map((c) => formatErrorTypeLabel(c, labelMap)),
      datasets: result.ranked_algorithms.map((cand, idx) => ({
        label: `${cand.algorithm_name} (Score ${cand.weighted_score.toFixed(1)})`,
        data: cats.map((c) => cand.detection_rate_by_category[c]?.detection_rate_pct ?? 0),
        backgroundColor: palette[idx % palette.length],
        borderRadius: 4,
      })),
    };
  }, [result, labelMap]);

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5 space-y-4">
        <div className="border-b border-[#1D2534] pb-4">
          <h2 className="text-[16px] font-semibold text-[#F1F5F9]">
            Algorithm Decision Matrix
          </h2>
          <p className="mt-0.5 text-xs text-[#94A3B8]">
            Rank compatible standards from empirical detection benchmarks weighted by your error priorities.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-[11px] text-[#8B98AC]">Presets:</span>
            {PRESET_SCENARIOS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => {
                  setIdentifierFormat(p.format);
                  setNumberLength(p.length);
                  setMinDetectionPct(p.minPct);
                }}
                className="rounded-md border border-[#222B3B] bg-[#090C11] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white"
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor={fmtId} className="block text-xs font-medium text-[#CBD5E1]">
                Identifier Format
              </label>
              <Select
                id={fmtId}
                value={identifierFormat}
                onChange={(e) => setIdentifierFormat(e.target.value)}
              >
                {FORMAT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor={lenId} className="block text-xs font-medium text-[#CBD5E1]">
                Target Length
              </label>
              <Input
                id={lenId}
                type="number"
                min={1}
                max={64}
                value={numberLength}
                onChange={(e) => setNumberLength(e.target.value)}
                placeholder="Default"
                className="font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor={minPctId} className="block text-xs font-medium text-[#CBD5E1]">
                Min Rate %
              </label>
              <Input
                id={minPctId}
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={minDetectionPct}
                onChange={(e) => setMinDetectionPct(e.target.value)}
                className="font-mono"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1.5">
                <label htmlFor={sizeId} className="block text-xs font-medium text-[#CBD5E1]">
                  Samples
                </label>
                <Input
                  id={sizeId}
                  type="number"
                  min={1}
                  max={10000}
                  value={benchmarkSize}
                  onChange={(e) => setBenchmarkSize(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor={seedId} className="block text-xs font-medium text-[#CBD5E1]">
                  Seed
                </label>
                <Input
                  id={seedId}
                  type="number"
                  min={0}
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ALL_CATEGORIES.map((cat) => {
              const active = selectedCategories.includes(cat.key);
              return (
                <div
                  key={cat.key}
                  className="flex items-center justify-between gap-3 rounded-lg border border-[#1F2736] bg-[#090C11] px-3 py-2"
                >
                  <label className="flex cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={active}
                      onChange={() => toggleCategory(cat.key)}
                      className="h-3.5 w-3.5 rounded border-[#334155] bg-[#090C11] text-[#3B82F6]"
                    />
                    <span className="font-medium text-[#E2E8F0]">{cat.label}</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] text-[#8B98AC]">wt</span>
                    <Input
                      aria-label={`Weight for ${cat.label}`}
                      type="number"
                      min={0}
                      max={100}
                      step="0.5"
                      disabled={!active}
                      value={weights[cat.key] ?? 1}
                      onChange={(e) =>
                        setWeights((prev) => ({
                          ...prev,
                          [cat.key]: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="h-7 w-14 px-2 text-right font-mono text-xs"
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[#7F1D1D] bg-[#7F1D1D]/25 px-3 py-2 text-xs text-[#FCA5A5]"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end">
            <Button type="submit" disabled={loading || selectedCategories.length === 0}>
              <Play className="h-4 w-4" />
              {loading ? "Evaluating Candidates..." : "Evaluate & Recommend"}
            </Button>
          </div>
        </form>
      </section>

      {result ? (
        <>
          <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1D2534] pb-3.5">
              <div className="flex items-center gap-2">
                {result.status === "recommended" ? (
                  <CheckCircle2 className="h-5 w-5 text-[#34D399]" />
                ) : (
                  <XCircle className="h-5 w-5 text-[#FBBF24]" />
                )}
                <h3 className="text-[15px] font-semibold text-[#F1F5F9]">
                  {result.recommended_algorithm_name
                    ? `Recommended: ${result.recommended_algorithm_name}`
                    : "No Algorithm Satisfies Criteria"}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {result.overall_detection_score !== null && (
                  <Badge variant="default" className="font-mono">
                    Score {result.overall_detection_score.toFixed(2)} / 100
                  </Badge>
                )}
                <Badge
                  variant={
                    result.recommendation_confidence.level === "high"
                      ? "success"
                      : result.recommendation_confidence.level === "insufficient"
                      ? "destructive"
                      : "warning"
                  }
                >
                  Coverage: {result.recommendation_confidence.level}
                </Badge>
              </div>
            </div>

            <p className="text-sm leading-relaxed text-[#E2E8F0]">{result.explanation}</p>
            <p className="text-xs text-[#94A3B8]">{result.weight_impact_summary}</p>

            {result.algorithm_limitations.length > 0 && (
              <div className="rounded-lg border border-[#78350F] bg-[#78350F]/20 p-3 text-xs text-[#FDE68A]">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#FBBF24]">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Known Limitations
                </div>
                <ul className="list-disc space-y-1 pl-4">
                  {result.algorithm_limitations.map((lim, i) => (
                    <li key={i}>{lim}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-start gap-2 rounded-lg border border-[#1F2736] bg-[#090C11] p-3 text-[11px] text-[#94A3B8]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
              <span>{result.recommendation_confidence.note}</span>
            </div>
          </section>

          {comparisonChart && (
            <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5">
              <h3 className="mb-3 text-xs font-semibold text-[#E2E8F0]">
                Detection Rate Comparison by Category (%)
              </h3>
              <div className="h-60 w-full rounded-xl border border-[#1F2736] bg-[#090C11] p-3">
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
            </section>
          )}

          {result.ranked_algorithms.length > 0 && (
            <section className="overflow-hidden rounded-xl border border-[#222B3B] bg-[#111622]">
              <div className="border-b border-[#1D2534] px-5 py-3.5">
                <h3 className="text-sm font-semibold text-[#F1F5F9]">Ranked Candidates</h3>
              </div>
              <div className="divide-y divide-[#1D2534]">
                {result.ranked_algorithms.map((cand) => (
                  <div
                    key={cand.algorithm}
                    className={cn(
                      "p-4",
                      cand.algorithm === result.recommended_algorithm && "bg-[#172554]/20"
                    )}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono">
                          #{cand.rank}
                        </Badge>
                        <span className="font-semibold text-[#F1F5F9]">
                          {cand.algorithm_name}
                        </span>
                        <span className="font-mono text-xs text-[#8B98AC]">
                          v{cand.algorithm_version} · len {cand.resolved_length}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-xs">
                        <Badge variant={cand.meets_requirements ? "success" : "destructive"}>
                          {cand.meets_requirements ? "Meets Thresholds" : "Below Threshold"}
                        </Badge>
                        <span className="font-bold tabular-nums text-[#F1F5F9]">
                          {cand.weighted_score.toFixed(2)} / 100
                        </span>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-4 font-mono text-[11px] tabular-nums text-[#94A3B8]">
                      <span>Overall: {formatPct(cand.overall_detection_rate)}</span>
                      <span>Samples: {cand.benchmark_sample_size}</span>
                      <span>Source: {cand.benchmark_source}</span>
                      <span>Avg Validate: {cand.avg_validation_time_ms.toFixed(4)} ms</span>
                    </div>
                    {cand.unmet_reasons.length > 0 && (
                      <p className="mt-1.5 text-xs text-[#FCA5A5]">
                        {cand.unmet_reasons.join(" ")}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {result.incompatible_algorithms.length > 0 && (
            <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-4 space-y-2">
              <h3 className="text-xs font-semibold text-[#94A3B8]">Incompatible Standards</h3>
              {result.incompatible_algorithms.map((inc) => (
                <div
                  key={inc.algorithm}
                  className="rounded-lg border border-[#1F2736] bg-[#090C11] px-3 py-2 text-xs"
                >
                  <span className="font-semibold text-[#F1F5F9]">{inc.algorithm_name}: </span>
                  <span className="text-[#94A3B8]">{inc.reason}</span>
                </div>
              ))}
            </section>
          )}
        </>
      ) : (
        <section className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2A3548] bg-[#0D111A] p-8 text-center">
          <Award className="mb-2.5 h-7 w-7 text-[#64748B]" />
          <h3 className="text-sm font-semibold text-[#E2E8F0]">
            Evaluate Compatibility &amp; Weighted Detection Score
          </h3>
          <p className="mt-1 max-w-md text-xs text-[#8B98AC]">
            Pick an identifier format or preset above to benchmark and rank compatible algorithms.
          </p>
        </section>
      )}
    </div>
  );
};
