import React, { useMemo, useState } from "react";
import { Bar } from "react-chartjs-2";
import { AlertTriangle, Award, CheckCircle2, Info, Play, XCircle } from "lucide-react";
import { RecommendResponse, api } from "@/api/client";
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

const ALL_CATEGORIES = [
  { key: "single_substitution", label: "Single Substitution", defaultWeight: 5 },
  { key: "adjacent_transposition", label: "Adjacent Transposition", defaultWeight: 4 },
  { key: "non_adjacent_transposition", label: "Non-Adjacent Transposition", defaultWeight: 3 },
  { key: "double_substitution", label: "Multiple-Digit Substitution", defaultWeight: 3 },
  { key: "missing_digit", label: "Missing Digit", defaultWeight: 2 },
  { key: "extra_digit", label: "Extra Digit", defaultWeight: 2 },
];

const FORMAT_OPTIONS = [
  { value: "numeric", label: "Numeric (General)" },
  { value: "payment_card", label: "Payment Card (Luhn)" },
  { value: "imei", label: "IMEI (Luhn)" },
  { value: "ean13", label: "EAN-13 / GTIN-13" },
  { value: "isbn13", label: "ISBN-13" },
  { value: "alphanumeric", label: "Alphanumeric (Incompatibility Test)" },
];

export const RecommendationView: React.FC<{ onExperimentSaved?: () => void }> = ({
  onExperimentSaved,
}) => {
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
    const palette = [
      "rgba(37, 99, 235, 0.85)",
      "rgba(16, 185, 129, 0.85)",
      "rgba(124, 58, 237, 0.85)",
    ];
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
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Configuration Form */}
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Award className="h-4 w-4 text-blue-600" />
            Algorithm Recommendation Criteria
          </CardTitle>
          <CardDescription>
            Evaluate compatible algorithms using real benchmarks and weighted detection priorities.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">Identifier Format</label>
                <Select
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
                <label className="text-xs font-medium text-slate-600">
                  Target Length (optional)
                </label>
                <Input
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
                <label className="text-xs font-medium text-slate-600">Min Detection %</label>
                <Input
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
                <label className="text-xs font-medium text-slate-600">Benchmark Size</label>
                <Input
                  type="number"
                  min={1}
                  max={10000}
                  value={benchmarkSize}
                  onChange={(e) => setBenchmarkSize(e.target.value)}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">Seed</label>
                <Input
                  type="number"
                  min={0}
                  value={seed}
                  onChange={(e) => setSeed(e.target.value)}
                  className="font-mono"
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-600">
                Error Categories &amp; Importance Weights
              </label>
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                {ALL_CATEGORIES.map((cat) => {
                  const active = selectedCategories.includes(cat.key);
                  return (
                    <div
                      key={cat.key}
                      className="flex items-center justify-between gap-3 rounded bg-white px-2.5 py-1.5 border border-slate-100"
                    >
                      <label className="flex cursor-pointer items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={active}
                          onChange={() => toggleCategory(cat.key)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-blue-600"
                        />
                        <span className="font-medium text-slate-800">{cat.label}</span>
                      </label>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] text-slate-400">Weight</span>
                        <Input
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
                          className="h-7 w-16 px-2 text-right font-mono text-xs"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {error && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            <Button
              type="submit"
              disabled={loading || selectedCategories.length === 0}
              className="w-full"
            >
              <Play className="h-4 w-4" />
              {loading ? "Evaluating Algorithms..." : "Recommend Algorithm"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Results Column */}
      <div className="space-y-5 lg:col-span-7">
        {result ? (
          <>
            <Card>
              <CardHeader className="pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="flex items-center gap-2">
                    {result.status === "recommended" ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    ) : (
                      <XCircle className="h-5 w-5 text-amber-600" />
                    )}
                    {result.recommended_algorithm_name
                      ? `Recommended: ${result.recommended_algorithm_name}`
                      : "No Algorithm Recommended"}
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    {result.overall_detection_score !== null && (
                      <Badge variant="default" className="font-mono">
                        Score: {result.overall_detection_score.toFixed(2)} / 100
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
                      Confidence: {result.recommendation_confidence.level}
                    </Badge>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-slate-700">{result.explanation}</p>
                <p className="text-xs text-slate-500">{result.weight_impact_summary}</p>

                {result.algorithm_limitations.length > 0 && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
                    <div className="mb-1 flex items-center gap-1.5 font-semibold text-amber-800">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      Recommended Algorithm Limitations
                    </div>
                    <ul className="list-disc space-y-1 pl-4">
                      {result.algorithm_limitations.map((lim, i) => (
                        <li key={i}>{lim}</li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                  <span>{result.recommendation_confidence.note}</span>
                </div>
              </CardContent>
            </Card>

            {comparisonChart && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Error-Category Comparison (%)</CardTitle>
                </CardHeader>
                <CardContent>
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
                </CardContent>
              </Card>
            )}

            {result.ranked_algorithms.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Ranked Compatible Algorithms</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {result.ranked_algorithms.map((cand) => (
                    <div
                      key={cand.algorithm}
                      className={`rounded-xl border p-3.5 ${
                        cand.algorithm === result.recommended_algorithm
                          ? "border-blue-300 bg-blue-50/40"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="font-mono">
                            #{cand.rank}
                          </Badge>
                          <span className="font-semibold text-slate-900">
                            {cand.algorithm_name}
                          </span>
                          <span className="font-mono text-xs text-slate-500">
                            v{cand.algorithm_version} • len {cand.resolved_length}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 font-mono text-xs">
                          <Badge variant={cand.meets_requirements ? "success" : "destructive"}>
                            {cand.meets_requirements ? "Meets Thresholds" : "Below Threshold"}
                          </Badge>
                          <span className="font-bold text-slate-900">
                            {cand.weighted_score.toFixed(2)} / 100
                          </span>
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-4 font-mono text-[11px] text-slate-500">
                        <span>Overall Rate: {formatPct(cand.overall_detection_rate)}</span>
                        <span>Samples: {cand.benchmark_sample_size}</span>
                        <span>Source: {cand.benchmark_source}</span>
                        <span>Avg Validate: {cand.avg_validation_time_ms.toFixed(4)} ms</span>
                      </div>
                      {cand.unmet_reasons.length > 0 && (
                        <p className="mt-1.5 text-xs text-rose-600">
                          {cand.unmet_reasons.join(" ")}
                        </p>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            {result.incompatible_algorithms.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm text-slate-700">Incompatible Algorithms</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2">
                  {result.incompatible_algorithms.map((inc) => (
                    <div
                      key={inc.algorithm}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
                    >
                      <span className="font-semibold text-slate-800">{inc.algorithm_name}: </span>
                      <span className="text-slate-600">{inc.reason}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </>
        ) : (
          <Card className="h-full">
            <CardContent className="flex min-h-[380px] flex-col items-center justify-center p-10 text-center">
              <Award className="mb-3 h-10 w-10 text-slate-300" />
              <h3 className="text-sm font-semibold text-slate-800">
                Evaluate algorithms against your exact error-detection priorities
              </h3>
              <p className="mt-1.5 max-w-md text-xs text-slate-500">
                The engine checks format compatibility, reuses compatible SQLite benchmarks or runs
                new simulations, and ranks candidates with normalized weighted scores.
              </p>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
};
