import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Dices,
  Download,
  EyeOff,
  FlaskConical,
  ScanSearch,
  Sparkles,
} from "lucide-react";
import {
  AlgorithmInfo,
  ErrorTypeInfo,
  ExhaustiveExperimentResponse,
  SimulateResponse,
  UndetectedCase,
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
import { DigitRibbon } from "@/components/DigitRibbon";
import { formatPct } from "@/lib/chart";

interface SimulatorViewProps {
  algorithms: AlgorithmInfo[];
  errorTypes: ErrorTypeInfo[];
  selectedAlgorithm: string;
  onSelectAlgorithm: (key: string) => void;
  initialNumber?: string | null;
}

const DEFAULT_NUMBERS: Record<string, string> = {
  luhn: "79927398713",
  ean13: "4006381333931",
};

export const SimulatorView: React.FC<SimulatorViewProps> = ({
  algorithms,
  errorTypes,
  selectedAlgorithm,
  onSelectAlgorithm,
  initialNumber,
}) => {
  const activeAlgo = algorithms.find((a) => a.key === selectedAlgorithm) || algorithms[0];

  const [sourceNumber, setSourceNumber] = useState<string>(
    initialNumber || DEFAULT_NUMBERS[selectedAlgorithm] || "79927398713"
  );
  const [errorType, setErrorType] = useState<string>(
    errorTypes[0]?.key || "single_substitution"
  );
  const [selectedPosition, setSelectedPosition] = useState<number | null>(null);
  const [replacementDigit, setReplacementDigit] = useState<string>("");
  const [seed, setSeed] = useState<string>("");

  const [simResult, setSimResult] = useState<SimulateResponse | null>(null);
  const [exhaustiveRes, setExhaustiveRes] = useState<ExhaustiveExperimentResponse | null>(null);
  const [activeBlindSpot, setActiveBlindSpot] = useState<UndetectedCase | null>(null);

  const [simLoading, setSimLoading] = useState(false);
  const [exhLoading, setExhLoading] = useState(false);
  const [genLoading, setGenLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialNumber) {
      setSourceNumber(initialNumber);
      setSimResult(null);
      setExhaustiveRes(null);
      setActiveBlindSpot(null);
      setSelectedPosition(null);
    }
  }, [initialNumber]);

  const handleAlgoChange = (key: string) => {
    onSelectAlgorithm(key);
    setSourceNumber(DEFAULT_NUMBERS[key] || "");
    setSimResult(null);
    setExhaustiveRes(null);
    setActiveBlindSpot(null);
    setSelectedPosition(null);
    setError(null);
  };

  const handleGenerateValid = async () => {
    if (!activeAlgo) return;
    setGenLoading(true);
    setError(null);
    try {
      const res = await api.generate({
        algorithm: activeAlgo.key,
        count: 1,
        length: activeAlgo.fixed_length ?? activeAlgo.default_length,
      });
      if (res.numbers[0]) {
        setSourceNumber(res.numbers[0]);
        setSimResult(null);
        setExhaustiveRes(null);
        setActiveBlindSpot(null);
        setSelectedPosition(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to generate identifier");
    } finally {
      setGenLoading(false);
    }
  };

  const handleSimulate = async (override?: {
    errorType?: string;
    position?: number;
    replacementDigit?: string;
  }) => {
    if (!activeAlgo) return;
    setSimLoading(true);
    setError(null);
    const chosenType = override?.errorType ?? errorType;
    const chosenPos = override?.position ?? selectedPosition ?? undefined;
    const chosenRep =
      override?.replacementDigit ??
      (chosenType === "single_substitution" && replacementDigit.trim() !== ""
        ? replacementDigit.trim()
        : undefined);
    const parsedSeed = seed.trim() !== "" ? Number(seed.trim()) : undefined;

    try {
      const res = await api.simulate({
        algorithm: activeAlgo.key,
        original_number: sourceNumber.trim(),
        error_type: chosenType,
        position: chosenPos,
        replacement_digit: chosenRep,
        seed: parsedSeed,
      });
      setSimResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed");
    } finally {
      setSimLoading(false);
    }
  };

  const handleRunExhaustive = async () => {
    if (!activeAlgo) return;
    setExhLoading(true);
    setError(null);
    setActiveBlindSpot(null);
    try {
      const res = await api.runExhaustiveExperiment({
        algorithm: activeAlgo.key,
        number: sourceNumber.trim(),
      });
      setExhaustiveRes(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Exhaustive scan failed");
    } finally {
      setExhLoading(false);
    }
  };

  const handleDemoBlindSpot = async () => {
    if (!activeAlgo) return;
    if (activeAlgo.key === "luhn") {
      // Contains "09" at positions 2,3 — valid Luhn number with 09<->90 blind spot
      const base = "4509";
      const calc = await api.computeCheckDigit("luhn", base + "1234567");
      const validNum = calc.complete_number;
      setSourceNumber(validNum);
      setErrorType("adjacent_transposition");
      setSelectedPosition(2);
      setSimLoading(true);
      try {
        const sim = await api.simulate({
          algorithm: "luhn",
          original_number: validNum,
          error_type: "adjacent_transposition",
          position: 2,
        });
        setSimResult(sim);
      } finally {
        setSimLoading(false);
      }
    } else if (activeAlgo.key === "ean13") {
      // Valid EAN-13 containing "16" (diff = 5) at positions 2,3
      const calc = await api.computeCheckDigit("ean13", "401638133393");
      const validNum = calc.complete_number;
      setSourceNumber(validNum);
      setErrorType("adjacent_transposition");
      setSelectedPosition(2);
      setSimLoading(true);
      try {
        const sim = await api.simulate({
          algorithm: "ean13",
          original_number: validNum,
          error_type: "adjacent_transposition",
          position: 2,
        });
        setSimResult(sim);
      } finally {
        setSimLoading(false);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Source Identifier Bar */}
      <Card>
        <CardContent className="pt-5">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
            <div className="space-y-1.5 md:col-span-3">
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
            <div className="space-y-1.5 md:col-span-5">
              <label className="text-xs font-medium text-slate-600">
                Valid Baseline Identifier
              </label>
              <Input
                value={sourceNumber}
                onChange={(e) => {
                  setSourceNumber(e.target.value);
                  setSelectedPosition(null);
                }}
                className="font-mono text-base tracking-wider"
                placeholder="Enter a valid identifier"
              />
            </div>
            <div className="flex flex-wrap gap-2 md:col-span-4">
              <Button
                type="button"
                variant="outline"
                onClick={handleGenerateValid}
                disabled={genLoading}
              >
                <Dices className="h-4 w-4" />
                {genLoading ? "Generating..." : "Random Valid"}
              </Button>
              {(activeAlgo?.key === "luhn" || activeAlgo?.key === "ean13") && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleDemoBlindSpot}
                  disabled={simLoading}
                >
                  <Sparkles className="h-4 w-4 text-amber-600" />
                  Load Blind Spot
                </Button>
              )}
            </div>
          </div>

          {sourceNumber.trim().length >= 2 && (
            <div className="mt-4">
              <DigitRibbon
                digits={sourceNumber.trim()}
                interactive
                selectedPositions={selectedPosition !== null ? [selectedPosition] : []}
                blindSpotPositions={activeBlindSpot?.positions || []}
                onSelectPosition={(idx) =>
                  setSelectedPosition((prev) => (prev === idx ? null : idx))
                }
                label="Interactive Digit Ribbon — click any digit to lock mutation position (click again to clear)"
              />
            </div>
          )}

          {error && (
            <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Single Mutation Simulator */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-blue-600" />
              Single-Error Simulator
            </CardTitle>
            <CardDescription>
              Inject a transcription error and verify whether length or check-digit validation catches it.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-medium text-slate-600">Error Type</label>
                <Select value={errorType} onChange={(e) => setErrorType(e.target.value)}>
                  {errorTypes.map((et) => (
                    <option key={et.key} value={et.key}>
                      {et.label}
                    </option>
                  ))}
                </Select>
                <p className="text-[11px] text-slate-500">
                  {errorTypes.find((et) => et.key === errorType)?.description}
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">
                  Position (optional)
                </label>
                <Input
                  type="number"
                  min={0}
                  max={Math.max(0, sourceNumber.trim().length)}
                  value={selectedPosition ?? ""}
                  onChange={(e) =>
                    setSelectedPosition(e.target.value === "" ? null : Number(e.target.value))
                  }
                  placeholder="Random"
                  className="font-mono"
                />
              </div>

              {errorType === "single_substitution" ? (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600">
                    Replacement Digit (optional)
                  </label>
                  <Input
                    maxLength={1}
                    value={replacementDigit}
                    onChange={(e) => setReplacementDigit(e.target.value.replace(/\D/g, ""))}
                    placeholder="Random 0–9"
                    className="font-mono"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-600">Seed (optional)</label>
                  <Input
                    type="number"
                    min={0}
                    value={seed}
                    onChange={(e) => setSeed(e.target.value)}
                    placeholder="Random"
                    className="font-mono"
                  />
                </div>
              )}
            </div>

            <Button
              type="button"
              onClick={() => handleSimulate()}
              disabled={simLoading || sourceNumber.trim().length < 2}
              className="w-full"
            >
              <FlaskConical className="h-4 w-4" />
              {simLoading ? "Simulating..." : "Simulate Error"}
            </Button>

            {simResult && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Simulation Outcome
                  </span>
                  {simResult.skipped ? (
                    <Badge variant="warning">SKIPPED NO-OP</Badge>
                  ) : simResult.detected ? (
                    <Badge variant="success">
                      CAUGHT ({simResult.detected_by})
                    </Badge>
                  ) : (
                    <Badge variant="destructive">UNDETECTED BLIND SPOT</Badge>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2 font-mono text-sm sm:grid-cols-2">
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="font-sans text-[11px] text-slate-400">Original</div>
                    <div className="mt-0.5 tracking-wider text-slate-800">
                      {simResult.original_number}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="font-sans text-[11px] text-slate-400">Mutated</div>
                    <div className="mt-0.5 tracking-wider font-semibold text-slate-900">
                      {simResult.mutated_number.split("").map((ch, i) => {
                        const changed = simResult.positions_affected.includes(i);
                        return (
                          <span
                            key={i}
                            className={
                              changed
                                ? simResult.detected
                                  ? "rounded bg-amber-100 px-0.5 text-amber-900"
                                  : "rounded bg-rose-100 px-0.5 text-rose-800"
                                : ""
                            }
                          >
                            {ch}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2 text-xs text-slate-700">
                  {simResult.skipped ? (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  ) : simResult.detected ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  )}
                  <div className="space-y-1">
                    <p className="font-medium text-slate-900">{simResult.change_summary}</p>
                    <p className="text-slate-600">
                      {simResult.skip_reason || simResult.explanation}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Right: Exhaustive Enumeration */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ScanSearch className="h-4 w-4 text-blue-600" />
                  Exhaustive Blind-Spot Scan
                </CardTitle>
                <CardDescription>
                  Tests all 9n single substitutions and (n−1) adjacent transpositions on this number.
                </CardDescription>
              </div>
              {exhaustiveRes && (
                <div className="flex gap-1.5">
                  <a
                    href={api.getReportUrl(exhaustiveRes.experiment_id, "json")}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3 w-3" />
                    JSON
                  </a>
                  <a
                    href={api.getReportUrl(exhaustiveRes.experiment_id, "csv")}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Download className="h-3 w-3" />
                    CSV
                  </a>
                </div>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            <Button
              type="button"
              onClick={handleRunExhaustive}
              disabled={exhLoading || sourceNumber.trim().length < 2}
              className="w-full"
              variant="secondary"
            >
              <ScanSearch className="h-4 w-4" />
              {exhLoading ? "Enumerating All Variants..." : "Run Exhaustive Enumeration"}
            </Button>

            {exhaustiveRes ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="text-[11px] font-medium text-slate-500">
                      Single Substitutions
                    </div>
                    <div className="mt-1 flex items-baseline justify-between">
                      <span className="font-mono text-xl font-bold text-slate-900">
                        {formatPct(exhaustiveRes.single_substitution.detection_rate)}
                      </span>
                      <span className="font-mono text-xs text-slate-500">
                        {exhaustiveRes.single_substitution.detected_total}/
                        {exhaustiveRes.single_substitution.effective_trials}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      Undetected: {exhaustiveRes.single_substitution.undetected}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                    <div className="text-[11px] font-medium text-slate-500">
                      Adjacent Transpositions
                    </div>
                    <div className="mt-1 flex items-baseline justify-between">
                      <span
                        className={`font-mono text-xl font-bold ${
                          exhaustiveRes.adjacent_transposition.undetected > 0
                            ? "text-amber-700"
                            : "text-emerald-700"
                        }`}
                      >
                        {formatPct(exhaustiveRes.adjacent_transposition.detection_rate)}
                      </span>
                      <span className="font-mono text-xs text-slate-500">
                        {exhaustiveRes.adjacent_transposition.detected_total}/
                        {exhaustiveRes.adjacent_transposition.effective_trials}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-slate-500">
                      Skipped equal pairs: {exhaustiveRes.adjacent_transposition.skipped_noop}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>
                      Undetected Transpositions ({exhaustiveRes.undetected_transpositions.length})
                    </span>
                    {exhaustiveRes.undetected_transpositions.length > 0 && (
                      <span className="text-[11px] font-normal text-slate-500">
                        Click a row to highlight on ribbon
                      </span>
                    )}
                  </div>

                  {exhaustiveRes.undetected_transpositions.length === 0 ? (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2.5 text-xs text-emerald-800">
                      All unequal adjacent digit pairs in this identifier are caught by{" "}
                      <span className="font-semibold">{exhaustiveRes.algorithm}</span>.
                    </div>
                  ) : (
                    <div className="max-h-52 space-y-1.5 overflow-auto">
                      {exhaustiveRes.undetected_transpositions.map((u, idx) => {
                        const isSelected = activeBlindSpot === u;
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setActiveBlindSpot(isSelected ? null : u)}
                            className={`w-full rounded-lg border p-2.5 text-left text-xs transition-colors ${
                              isSelected
                                ? "border-rose-400 bg-rose-50"
                                : "border-slate-200 bg-white hover:border-rose-200 hover:bg-rose-50/40"
                            }`}
                          >
                            <div className="flex items-center justify-between font-mono">
                              <span className="font-semibold text-rose-700">
                                pos [{u.positions.join(", ")}]: {u.original_digits} →{" "}
                                {u.mutated_digits}
                              </span>
                              <Badge variant="destructive">Missed</Badge>
                            </div>
                            <p className="mt-1 text-[11px] text-slate-600">{u.reason}</p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {exhaustiveRes.undetected_substitutions.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-slate-700">
                      Undetected Single Substitutions (
                      {exhaustiveRes.undetected_substitutions.length})
                    </div>
                    <div className="max-h-36 space-y-1 overflow-auto">
                      {exhaustiveRes.undetected_substitutions.map((u, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg border border-rose-200 bg-rose-50/40 p-2 text-xs"
                        >
                          <span className="font-mono font-semibold text-rose-700">
                            pos {u.positions[0]}: {u.original_digits} → {u.mutated_digits}
                          </span>
                          <p className="mt-0.5 text-[11px] text-slate-600">{u.reason}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-6 text-center">
                <ScanSearch className="mb-2 h-7 w-7 text-slate-300" />
                <p className="text-xs font-medium text-slate-700">
                  Run an exhaustive scan to discover structural blind spots in the active number
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Only number length and aggregate pair patterns are persisted—never the raw digits.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
