import React, { useId, useMemo, useState } from "react";
import { Bar } from "react-chartjs-2";
import { CheckCircle2, ChevronDown, XCircle } from "lucide-react";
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
  { value: "numeric", label: "General Numeric" },
  { value: "payment_card", label: "Payment Card (PAN)" },
  { value: "imei", label: "IMEI Device ID" },
  { value: "ean13", label: "EAN-13 Barcode" },
  { value: "isbn13", label: "ISBN-13" },
  { value: "alphanumeric", label: "Alphanumeric" },
];

export const RecommendationView: React.FC<{ onExperimentSaved?: () => void }> = ({
  onExperimentSaved,
}) => {
  const fmtId = useId();
  const lenId = useId();
  const minPctId = useId();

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
      setError(err instanceof Error ? err.message : "Recommendation failed");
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
        label: `${cand.algorithm_name} (${cand.weighted_score.toFixed(1)})`,
        data: cats.map((c) => cand.detection_rate_by_category[c]?.detection_rate_pct ?? 0),
        backgroundColor: palette[idx % palette.length],
        borderRadius: 4,
      })),
    };
  }, [result, labelMap]);

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-neutral-200 bg-white p-5 space-y-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_110px_110px_auto] sm:items-end">
          <div className="space-y-1">
            <label htmlFor={fmtId} className="text-xs font-medium text-neutral-600">
              Format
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

          <div className="space-y-1">
            <label htmlFor={lenId} className="text-xs font-medium text-neutral-600">
              Length
            </label>
            <Input
              id={lenId}
              type="number"
              min={1}
              max={64}
              value={numberLength}
              onChange={(e) => setNumberLength(e.target.value)}
              placeholder="Auto"
              className="font-mono"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor={minPctId} className="text-xs font-medium text-neutral-600">
              Min Catch %
            </label>
            <Input
              id={minPctId}
              type="number"
              min={0}
              max={100}
              value={minDetectionPct}
              onChange={(e) => setMinDetectionPct(e.target.value)}
              className="font-mono"
            />
          </div>

          <Button type="submit" disabled={loading || selectedCategories.length === 0}>
            {loading ? "Evaluating..." : "Recommend"}
          </Button>
        </div>

        <details className="group border-t border-neutral-100 pt-3">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-neutral-500 hover:text-neutral-900">
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
            Customize category weights &amp; benchmark size
          </summary>

          <div className="mt-3 space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:max-w-xs">
              <div className="space-y-1">
                <span className="text-[11px] text-neutral-500">Benchmark Size</span>
                <Input
                  type="number"
                  min={1}
                  max={10000}
                  value={benchmarkSize}
                  onChange={(e) => setBenchmarkSize(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1">
                <span className="text-[11px] text-neutral-500">Seed</span>
                <Input
                  type="number"
                  min={0}
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ALL_CATEGORIES.map((cat) => {
                const active = selectedCategories.includes(cat.key);
                return (
                  <div
                    key={cat.key}
                    className="flex items-center justify-between rounded-lg border border-neutral-200 px-3 py-1.5"
                  >
                    <label className="flex cursor-pointer items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleCategory(cat.key)}
                        className="h-3.5 w-3.5 rounded border-neutral-300"
                      />
                      <span>{cat.label}</span>
                    </label>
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

      {result && (
        <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              {result.status === "recommended" ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              )}
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-neutral-900">
                  {result.recommended_algorithm_name
                    ? `Recommended: ${result.recommended_algorithm_name}`
                    : "No Algorithm Recommended"}
                </h2>
                <p className="text-xs text-neutral-600">{result.explanation}</p>
              </div>
            </div>
            {result.overall_detection_score !== null && (
              <Badge variant="default" className="font-mono">
                Score {result.overall_detection_score.toFixed(1)} / 100
              </Badge>
            )}
          </div>

          {comparisonChart && (
            <div className="h-56 w-full">
              <Bar
                data={comparisonChart}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  scales: {
                    y: { min: 0, max: 100, ticks: { callback: (v) => `${v}%` } },
                  },
                }}
              />
            </div>
          )}

          {result.ranked_algorithms.length > 0 && (
            <div className="divide-y divide-neutral-100 rounded-lg border border-neutral-200">
              {result.ranked_algorithms.map((cand) => (
                <div
                  key={cand.algorithm}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-neutral-400">#{cand.rank}</span>
                    <span className="font-semibold text-neutral-900">{cand.algorithm_name}</span>
                    <span className="font-mono text-neutral-500">
                      len {cand.resolved_length} · {formatPct(cand.overall_detection_rate)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono">
                    <Badge variant={cand.meets_requirements ? "success" : "destructive"}>
                      {cand.meets_requirements ? "Meets min" : "Below min"}
                    </Badge>
                    <span className="font-semibold text-neutral-900">
                      {cand.weighted_score.toFixed(1)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {result.incompatible_algorithms.length > 0 && (
            <p className="text-xs text-neutral-500">
              Incompatible:{" "}
              {result.incompatible_algorithms
                .map((inc) => `${inc.algorithm_name} (${inc.reason})`)
                .join(" · ")}
            </p>
          )}
        </div>
      )}
    </div>
  );
};
