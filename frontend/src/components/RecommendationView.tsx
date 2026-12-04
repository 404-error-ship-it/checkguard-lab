import React, { useId, useMemo, useState } from "react";
import { Bar } from "react-chartjs-2";
import { AlertTriangle, Award, CheckCircle2, Info, Play, XCircle } from "lucide-react";
import { RecommendResponse, api } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { CHART_COLORS, formatErrorTypeLabel, formatPct } from "@/lib/chart";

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
  {
    label: "13-digit Head-to-Head",
    format: "numeric",
    length: "13",
    minPct: "85",
  },
  {
    label: "16-digit Payment Card",
    format: "payment_card",
    length: "16",
    minPct: "80",
  },
  {
    label: "Retail EAN-13 Barcode",
    format: "ean13",
    length: "13",
    minPct: "90",
  },
];

export const RecommendationView: React.FC<{ onExperimentSaved?: () => void }> = ({
  onExperimentSaved,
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
    try {
      const activeWeights = Object.fromEntries(
        selectedCategories.map((cat) => [cat, weights[cat] ?? 1])
      );
      const res = await api.recommend({
        identifier_format: identifierFormat,
        number_length: numberLength.trim() === "" ? undefined : Number(numberLength),
        error_categories: selectedCategories,
        importance_weights: activeWeights,
        min_detection_rate: Math.max(0, Math.min(1, Number(minDetectionPct) / 100)),
        benchmark_size: Number(benchmarkSize) || 200,
        seed: Number(seed) || 42,
      });
      setResult(res);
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
        borderRadius: 3,
      })),
    };
  }, [result, labelMap]);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Criteria Form */}
      <section className="rounded-lg border border-[#DCDAD1] bg-white lg:col-span-5">
        <div className="border-b border-[#ECEAE3] px-5 py-4">
          <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#14171A]">
            Algorithm Recommendation Criteria
          </h2>
          <p className="mt-0.5 text-xs text-[#525860]">
            Score compatible algorithms from measured benchmarks and your error-priority weights.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div>
            <div className="mb-1.5 text-[11px] font-medium text-[#757B84]">Quick presets</div>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_SCENARIOS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setIdentifierFormat(p.format);
                    setNumberLength(p.length);
                    setMinDetectionPct(p.minPct);
                  }}
                  className="rounded-md border border-[#DCDAD1] bg-[#F6F5F1] px-2.5 py-1 text-[11px] font-medium text-[#3D4249] transition-colors hover:border-[#C8C5BA] hover:bg-[#EEEDE7]"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor={fmtId} className="block text-xs font-medium text-[#3D4249]">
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
              <label htmlFor={lenId} className="block text-xs font-medium text-[#3D4249]">
                Target Length (optional)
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
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label htmlFor={minPctId} className="block text-xs font-medium text-[#3D4249]">
                Min Detection %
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
            <div className="space-y-1.5">
              <label htmlFor={sizeId} className="block text-xs font-medium text-[#3D4249]">
                Benchmark Size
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
              <label htmlFor={seedId} className="block text-xs font-medium text-[#3D4249]">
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

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[#3D4249]">
              Error Categories &amp; Priority Weights
            </span>
            <div className="divide-y divide-[#ECEAE3] rounded-md border border-[#DCDAD1] bg-[#F6F5F1]">
              {ALL_CATEGORIES.map((cat) => {
                const active = selectedCategories.includes(cat.key);
                return (
                  <div
                    key={cat.key}
                    className="flex items-center justify-between gap-3 px-3 py-1.5"
                  >
                    <label className="flex cursor-pointer items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleCategory(cat.key)}
                        className="h-3.5 w-3.5 rounded border-[#C8C5BA] text-[#1D4ED8]"
                      />
                      <span className="font-medium text-[#14171A]">{cat.label}</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] text-[#757B84]">wt</span>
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
            disabled={loading || selectedCategories.length === 0}
            className="w-full"
          >
            <Play className="h-4 w-4" />
            {loading ? "Benchmarking & Ranking..." : "Evaluate & Recommend"}
          </Button>
        </form>
      </section>

      {/* Results Column */}
      <div className="space-y-5 lg:col-span-7">
        {result ? (
          <>
            <section className="rounded-lg border border-[#DCDAD1] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEAE3] px-5 py-4">
                <div className="flex items-center gap-2">
                  {result.status === "recommended" ? (
                    <CheckCircle2 className="h-5 w-5 text-[#0F766E]" />
                  ) : (
                    <XCircle className="h-5 w-5 text-[#B45309]" />
                  )}
                  <h2 className="text-[15px] font-semibold text-[#14171A]">
                    {result.recommended_algorithm_name
                      ? `Recommended: ${result.recommended_algorithm_name}`
                      : "No Algorithm Satisfies Criteria"}
                  </h2>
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

              <div className="space-y-4 p-5">
                <p className="text-sm leading-relaxed text-[#14171A]">{result.explanation}</p>
                <p className="text-xs text-[#525860]">{result.weight_impact_summary}</p>

                {result.algorithm_limitations.length > 0 && (
                  <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs text-[#92400E]">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold text-[#B45309]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Known Algorithm Limitations
                    </div>
                    <ul className="list-disc space-y-1 pl-4">
                      {result.algorithm_limitations.map((lim, i) => (
                        <li key={i}>{lim}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex items-start gap-2 rounded-md border border-[#DCDAD1] bg-[#F6F5F1] p-3 text-[11px] text-[#525860]">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                  <span>{result.recommendation_confidence.note}</span>
                </div>
              </div>
            </section>

            {comparisonChart && (
              <section className="rounded-lg border border-[#DCDAD1] bg-white p-5">
                <h3 className="mb-3 text-xs font-semibold text-[#14171A]">
                  Detection Rate by Error Category (%)
                </h3>
                <div className="h-64 w-full">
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
              <section className="rounded-lg border border-[#DCDAD1] bg-white">
                <div className="border-b border-[#ECEAE3] px-5 py-3.5">
                  <h3 className="text-sm font-semibold text-[#14171A]">
                    Ranked Compatible Algorithms
                  </h3>
                </div>
                <div className="divide-y divide-[#ECEAE3]">
                  {result.ranked_algorithms.map((cand) => (
                    <div
                      key={cand.algorithm}
                      className={`p-4 ${
                        cand.algorithm === result.recommended_algorithm ? "bg-[#EFF6FF]/40" : ""
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="font-mono">
                            #{cand.rank}
                          </Badge>
                          <span className="font-semibold text-[#14171A]">
                            {cand.algorithm_name}
                          </span>
                          <span className="font-mono text-xs text-[#525860]">
                            v{cand.algorithm_version} · len {cand.resolved_length}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 font-mono text-xs">
                          <Badge variant={cand.meets_requirements ? "success" : "destructive"}>
                            {cand.meets_requirements ? "Meets Thresholds" : "Below Threshold"}
                          </Badge>
                          <span className="font-bold tabular-nums text-[#14171A]">
                            {cand.weighted_score.toFixed(2)} / 100
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-4 font-mono text-[11px] tabular-nums text-[#525860]">
                        <span>Overall: {formatPct(cand.overall_detection_rate)}</span>
                        <span>Samples: {cand.benchmark_sample_size}</span>
                        <span>Source: {cand.benchmark_source}</span>
                        <span>Avg Validate: {cand.avg_validation_time_ms.toFixed(4)} ms</span>
                      </div>
                      {cand.unmet_reasons.length > 0 && (
                        <p className="mt-1.5 text-xs text-[#B91C1C]">
                          {cand.unmet_reasons.join(" ")}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            )}

            {result.incompatible_algorithms.length > 0 && (
              <section className="rounded-lg border border-[#DCDAD1] bg-white p-4 space-y-2">
                <h3 className="text-xs font-semibold text-[#525860]">Incompatible Algorithms</h3>
                {result.incompatible_algorithms.map((inc) => (
                  <div
                    key={inc.algorithm}
                    className="rounded-md border border-[#DCDAD1] bg-[#F6F5F1] px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-[#14171A]">{inc.algorithm_name}: </span>
                    <span className="text-[#525860]">{inc.reason}</span>
                  </div>
                ))}
              </section>
            )}
          </>
        ) : (
          <section className="flex h-full min-h-[420px] flex-col items-center justify-center rounded-lg border border-dashed border-[#C8C5BA] bg-white p-10 text-center">
            <Award className="mb-3 h-8 w-8 text-[#757B84]" />
            <h3 className="text-sm font-semibold text-[#14171A]">
              Compare and rank algorithms from measured benchmarks
            </h3>
            <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[#525860]">
              Filters compatible algorithms by format and length, reuses compatible SQLite runs or
              executes deterministic simulations, and ranks candidates with normalized scores.
            </p>
          </section>
        )}
      </div>
    </div>
  );
};
