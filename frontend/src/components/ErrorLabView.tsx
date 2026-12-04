import React, { useEffect, useId, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Dices,
  EyeOff,
  FlaskConical,
  ScanSearch,
  Sparkles,
} from "lucide-react";
import {
  AlgorithmInfo,
  ErrorTypeInfo,
  ExecutionEvent,
  ExhaustiveExperimentResponse,
  SimulateResponse,
  UndetectedCase,
  api,
} from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { DigitRibbon } from "@/components/DigitRibbon";
import { formatPct } from "@/lib/chart";
import { cn } from "@/lib/utils";

interface ErrorLabViewProps {
  algorithms: AlgorithmInfo[];
  errorTypes: ErrorTypeInfo[];
  selectedAlgorithm: string;
  onSelectAlgorithm: (key: string) => void;
  initialNumber?: string | null;
  onExecution: (event: Omit<ExecutionEvent, "id" | "timestamp">) => void;
  onExperimentSaved?: () => void;
}

const DEFAULT_NUMBERS: Record<string, string> = {
  luhn: "79927398713",
  ean13: "4006381333931",
};

export const ErrorLabView: React.FC<ErrorLabViewProps> = ({
  algorithms,
  errorTypes,
  selectedAlgorithm,
  onSelectAlgorithm,
  initialNumber,
  onExecution,
  onExperimentSaved,
}) => {
  const activeAlgo = algorithms.find((a) => a.key === selectedAlgorithm) || algorithms[0];
  const baseId = useId();
  const errTypeId = useId();
  const repId = useId();
  const seedId = useId();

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
    const t0 = performance.now();
    const req = {
      algorithm: activeAlgo.key,
      count: 1,
      length: activeAlgo.fixed_length ?? activeAlgo.default_length,
    };
    try {
      const res = await api.generate(req);
      onExecution({
        operation: "generate",
        algorithm: activeAlgo.key,
        method: "POST",
        endpoint: "/api/v1/generate",
        status: 200,
        latencyMs: Math.round((performance.now() - t0) * 10) / 10,
        requestPayload: req,
        responsePayload: res,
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

  const runSimulation = async (override?: {
    algo?: string;
    num?: string;
    err?: string;
    pos?: number;
  }) => {
    if (!activeAlgo) return;
    const algoKey = override?.algo || activeAlgo.key;
    const origNum = (override?.num ?? sourceNumber).trim();
    const errKey = override?.err || errorType;
    const posVal = override?.pos !== undefined ? override.pos : selectedPosition ?? undefined;
    const parsedSeed = seed.trim() !== "" ? Number(seed.trim()) : undefined;
    const req = {
      algorithm: algoKey,
      original_number: origNum,
      error_type: errKey,
      position: posVal,
      replacement_digit:
        errKey === "single_substitution" && replacementDigit.trim() !== ""
          ? replacementDigit.trim()
          : undefined,
      seed: parsedSeed,
    };

    setSimLoading(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await api.simulate(req);
      setSimResult(res);
      onExecution({
        operation: "simulate",
        algorithm: algoKey,
        method: "POST",
        endpoint: "/api/v1/simulate",
        status: 200,
        latencyMs: Math.round((performance.now() - t0) * 10) / 10,
        requestPayload: req,
        responsePayload: res,
      });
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
    const req = { algorithm: activeAlgo.key, number: sourceNumber.trim() };
    const t0 = performance.now();
    try {
      const res = await api.runExhaustiveExperiment(req);
      setExhaustiveRes(res);
      onExperimentSaved?.();
      onExecution({
        operation: "exhaustive",
        algorithm: activeAlgo.key,
        method: "POST",
        endpoint: "/api/v1/experiments/exhaustive",
        status: 200,
        latencyMs: Math.round((performance.now() - t0) * 10) / 10,
        requestPayload: req,
        responsePayload: res,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Exhaustive scan failed");
    } finally {
      setExhLoading(false);
    }
  };

  const handleDemoBlindSpot = async () => {
    if (!activeAlgo) return;
    setError(null);
    if (activeAlgo.key === "luhn") {
      const calc = await api.computeCheckDigit("luhn", "45091234567");
      const validNum = calc.complete_number;
      setSourceNumber(validNum);
      setErrorType("adjacent_transposition");
      setSelectedPosition(2);
      await runSimulation({
        algo: "luhn",
        num: validNum,
        err: "adjacent_transposition",
        pos: 2,
      });
    } else if (activeAlgo.key === "ean13") {
      const calc = await api.computeCheckDigit("ean13", "401638133393");
      const validNum = calc.complete_number;
      setSourceNumber(validNum);
      setErrorType("adjacent_transposition");
      setSelectedPosition(2);
      await runSimulation({
        algo: "ean13",
        num: validNum,
        err: "adjacent_transposition",
        pos: 2,
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Baseline Configuration */}
      <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1D2534] pb-4">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#F1F5F9]">
              Transcription Error &amp; Blind-Spot Lab
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Click any digit to target a mutation, test blind spots, or scan every possible error.
            </p>
          </div>

          <div
            role="group"
            aria-label="Algorithm selector"
            className="flex rounded-lg border border-[#222B3B] bg-[#090C11] p-0.5"
          >
            {algorithms.map((algo) => (
              <button
                key={algo.key}
                type="button"
                onClick={() => handleAlgoChange(algo.key)}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  activeAlgo?.key === algo.key
                    ? "bg-[#2563EB] text-white"
                    : "text-[#94A3B8] hover:text-[#F1F5F9]"
                )}
              >
                {algo.name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1.5">
            <label htmlFor={baseId} className="block text-xs font-medium text-[#CBD5E1]">
              Valid Baseline Identifier
            </label>
            <Input
              id={baseId}
              value={sourceNumber}
              onChange={(e) => {
                setSourceNumber(e.target.value);
                setSelectedPosition(null);
              }}
              className="h-10 font-mono text-base tracking-[0.12em]"
              placeholder="Enter a valid identifier"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleGenerateValid}
              disabled={genLoading}
              className="h-10"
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
                className="h-10"
              >
                <Sparkles className="h-4 w-4 text-[#FBBF24]" />
                Demo Blind Spot
              </Button>
            )}
          </div>
        </div>

        <DigitRibbon
          digits={sourceNumber.trim()}
          interactive
          selectedPositions={selectedPosition !== null ? [selectedPosition] : []}
          blindSpotPositions={activeBlindSpot ? activeBlindSpot.positions : []}
          onSelectPosition={(idx) =>
            setSelectedPosition((prev) => (prev === idx ? null : idx))
          }
          label="Click a digit tile to pin mutation position (optional)"
        />

        {/* Mutation Parameters */}
        <div className="grid grid-cols-1 gap-3 border-t border-[#1D2534] pt-4 sm:grid-cols-12 sm:items-end">
          <div className="space-y-1.5 sm:col-span-5">
            <label htmlFor={errTypeId} className="block text-xs font-medium text-[#CBD5E1]">
              Error Class
            </label>
            <Select
              id={errTypeId}
              value={errorType}
              onChange={(e) => setErrorType(e.target.value)}
            >
              {errorTypes.map((et) => (
                <option key={et.key} value={et.key}>
                  {et.label}
                </option>
              ))}
              <option value="non_adjacent_transposition">Non-Adjacent Transposition</option>
            </Select>
          </div>

          {errorType === "single_substitution" && (
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor={repId} className="block text-xs font-medium text-[#CBD5E1]">
                New Digit
              </label>
              <Input
                id={repId}
                maxLength={1}
                value={replacementDigit}
                onChange={(e) => setReplacementDigit(e.target.value.replace(/\D/g, ""))}
                placeholder="Auto"
                className="font-mono text-center"
              />
            </div>
          )}

          <div
            className={cn(
              "space-y-1.5",
              errorType === "single_substitution" ? "sm:col-span-2" : "sm:col-span-4"
            )}
          >
            <label htmlFor={seedId} className="block text-xs font-medium text-[#CBD5E1]">
              RNG Seed
            </label>
            <Input
              id={seedId}
              type="number"
              value={seed}
              onChange={(e) => setSeed(e.target.value)}
              placeholder="Random"
              className="font-mono"
            />
          </div>

          <div className="flex flex-wrap gap-2 sm:col-span-3">
            <Button
              type="button"
              onClick={() => runSimulation()}
              disabled={simLoading || !sourceNumber.trim()}
              className="flex-1"
            >
              <FlaskConical className="h-4 w-4" />
              {simLoading ? "Running..." : "Inject Error"}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-xs text-[#8B98AC]">
            Want full coverage instead of a single error? Scan every substitution and adjacent swap.
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRunExhaustive}
            disabled={exhLoading || !sourceNumber.trim()}
          >
            <ScanSearch className="h-3.5 w-3.5" />
            {exhLoading ? "Scanning..." : "Exhaustive Blind-Spot Scan"}
          </Button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-[#7F1D1D] bg-[#7F1D1D]/25 px-3 py-2 text-xs text-[#FCA5A5]"
          >
            {error}
          </div>
        )}
      </section>

      {/* Single Mutation Outcome */}
      {simResult && (
        <section
          aria-live="polite"
          className={cn(
            "rounded-xl border p-5 space-y-4",
            simResult.skipped
              ? "border-[#78350F] bg-[#78350F]/20"
              : simResult.detected
              ? "border-[#065F46] bg-[#064E3B]/20"
              : "border-[#7F1D1D] bg-[#7F1D1D]/20"
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              {simResult.skipped ? (
                <AlertCircle className="h-5 w-5 text-[#FBBF24]" />
              ) : simResult.detected ? (
                <CheckCircle2 className="h-5 w-5 text-[#34D399]" />
              ) : (
                <EyeOff className="h-5 w-5 text-[#F87171]" />
              )}
              <span className="text-sm font-semibold text-[#F1F5F9]">
                {simResult.skipped
                  ? "Skipped No-Op Mutation"
                  : simResult.detected
                  ? `Caught by ${simResult.detected_by === "length_check" ? "Length Check" : "Check Digit"}`
                  : "Slipped Through Undetected"}
              </span>
            </div>
            <Badge
              variant={
                simResult.skipped ? "warning" : simResult.detected ? "success" : "destructive"
              }
            >
              {simResult.change_summary}
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-[#222B3B] bg-[#090C11] p-3">
              <div className="mb-1 text-[11px] font-medium text-[#8B98AC]">Original Baseline</div>
              <div className="font-mono text-base tracking-[0.14em] text-[#CBD5E1]">
                {simResult.original_number.split("").map((ch, idx) => {
                  const affected = simResult.positions_affected.includes(idx);
                  return (
                    <span
                      key={idx}
                      className={cn(
                        affected && "rounded bg-[#1D4ED8]/30 px-1 text-[#93C5FD] font-bold"
                      )}
                    >
                      {ch}
                    </span>
                  );
                })}
              </div>
            </div>
            <div className="rounded-lg border border-[#222B3B] bg-[#090C11] p-3">
              <div className="mb-1 text-[11px] font-medium text-[#8B98AC]">Mutated Identifier</div>
              <div className="font-mono text-base tracking-[0.14em] text-[#F1F5F9]">
                {simResult.mutated_number.split("").map((ch, idx) => {
                  const affected = simResult.positions_affected.includes(idx);
                  return (
                    <span
                      key={idx}
                      className={cn(
                        affected &&
                          (simResult.detected
                            ? "rounded bg-[#065F46]/45 px-1 text-[#6EE7B7] font-bold"
                            : "rounded bg-[#7F1D1D]/55 px-1 text-[#FCA5A5] font-bold")
                      )}
                    >
                      {ch}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[#CBD5E1]">{simResult.explanation}</p>
        </section>
      )}

      {/* Exhaustive Enumeration Results */}
      {exhaustiveRes && (
        <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold text-[#F1F5F9]">
                Exhaustive Scan Summary
              </h3>
              <p className="text-xs text-[#94A3B8]">
                Every single-digit substitution and adjacent swap tested on this identifier.
              </p>
            </div>
            <Badge variant="outline" className="font-mono">
              {exhaustiveRes.algorithm.toUpperCase()} · {exhaustiveRes.number_length} digits
            </Badge>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-[#1F2736] bg-[#090C11] p-4">
              <div className="text-xs text-[#94A3B8]">Single-Digit Substitutions</div>
              <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-2xl font-bold text-[#34D399]">
                  {formatPct(exhaustiveRes.single_substitution.detection_rate)}
                </span>
                <span className="text-xs text-[#8B98AC]">
                  {exhaustiveRes.single_substitution.detected_total} /{" "}
                  {exhaustiveRes.single_substitution.effective_trials} caught
                </span>
              </div>
            </div>
            <div className="rounded-lg border border-[#1F2736] bg-[#090C11] p-4">
              <div className="text-xs text-[#94A3B8]">Adjacent Transpositions</div>
              <div className="mt-1 flex items-baseline justify-between font-mono tabular-nums">
                <span className="text-2xl font-bold text-[#FBBF24]">
                  {formatPct(exhaustiveRes.adjacent_transposition.detection_rate)}
                </span>
                <span className="text-xs text-[#8B98AC]">
                  {exhaustiveRes.adjacent_transposition.detected_total} /{" "}
                  {exhaustiveRes.adjacent_transposition.effective_trials} caught (
                  {exhaustiveRes.adjacent_transposition.skipped_noop} equal pairs skipped)
                </span>
              </div>
            </div>
          </div>

          {exhaustiveRes.undetected_transpositions.length > 0 ? (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-[#FCA5A5]">
                Undetected Blind Spots ({exhaustiveRes.undetected_transpositions.length} — click to highlight digits)
              </div>
              <div className="space-y-1.5">
                {exhaustiveRes.undetected_transpositions.map((u, i) => {
                  const selected =
                    activeBlindSpot?.positions.join(",") === u.positions.join(",");
                  return (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setActiveBlindSpot(selected ? null : u)}
                      className={cn(
                        "flex w-full flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors",
                        selected
                          ? "border-[#EF4444] bg-[#7F1D1D]/35 text-white"
                          : "border-[#1F2736] bg-[#090C11] text-[#CBD5E1] hover:border-[#EF4444]/60"
                      )}
                    >
                      <span className="font-mono font-semibold text-[#FCA5A5]">
                        Pos {u.positions.join(" & ")}: {u.original_digits} → {u.mutated_digits}
                      </span>
                      <span className="text-[#94A3B8]">{u.reason}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-[#065F46] bg-[#064E3B]/20 px-3 py-2 text-xs text-[#6EE7B7]">
              Zero undetected adjacent transpositions on this specific digit pattern!
            </div>
          )}
        </section>
      )}
    </div>
  );
};
