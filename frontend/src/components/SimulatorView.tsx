import React, { useEffect, useId, useState } from "react";
import { CheckCircle2, Dices, Download, EyeOff, Sparkles } from "lucide-react";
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
  const algoId = useId();
  const baseId = useId();
  const errId = useId();

  const [sourceNumber, setSourceNumber] = useState(
    initialNumber || DEFAULT_NUMBERS[selectedAlgorithm] || "79927398713"
  );
  const [errorType, setErrorType] = useState(errorTypes[0]?.key || "single_substitution");
  const [selectedPosition, setSelectedPosition] = useState<number | null>(null);
  const [replacementDigit, setReplacementDigit] = useState("");

  const [simResult, setSimResult] = useState<SimulateResponse | null>(null);
  const [exhaustiveRes, setExhaustiveRes] = useState<ExhaustiveExperimentResponse | null>(null);
  const [activeBlindSpot, setActiveBlindSpot] = useState<UndetectedCase | null>(null);

  const [simLoading, setSimLoading] = useState(false);
  const [exhLoading, setExhLoading] = useState(false);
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

  const handleGenerate = async () => {
    if (!activeAlgo) return;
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
    }
  };

  const handleSimulate = async () => {
    if (!activeAlgo) return;
    setSimLoading(true);
    setError(null);
    try {
      setSimResult(
        await api.simulate({
          algorithm: activeAlgo.key,
          original_number: sourceNumber.trim(),
          error_type: errorType,
          position: selectedPosition ?? undefined,
          replacement_digit:
            errorType === "single_substitution" && replacementDigit.trim()
              ? replacementDigit.trim()
              : undefined,
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Simulation failed");
    } finally {
      setSimLoading(false);
    }
  };

  const handleExhaustive = async () => {
    if (!activeAlgo) return;
    setExhLoading(true);
    setError(null);
    setActiveBlindSpot(null);
    try {
      setExhaustiveRes(
        await api.runExhaustiveExperiment({
          algorithm: activeAlgo.key,
          number: sourceNumber.trim(),
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Exhaustive scan failed");
    } finally {
      setExhLoading(false);
    }
  };

  const handleDemoBlindSpot = async () => {
    if (!activeAlgo) return;
    setError(null);
    setSimLoading(true);
    try {
      const payload = activeAlgo.key === "ean13" ? "401638133393" : "45091234567";
      const calc = await api.computeCheckDigit(activeAlgo.key, payload);
      setSourceNumber(calc.complete_number);
      setErrorType("adjacent_transposition");
      setSelectedPosition(2);
      setSimResult(
        await api.simulate({
          algorithm: activeAlgo.key,
          original_number: calc.complete_number,
          error_type: "adjacent_transposition",
          position: 2,
        })
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Blind spot demo failed");
    } finally {
      setSimLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Baseline & Controls */}
      <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[170px_1fr_auto]">
          <div>
            <label htmlFor={algoId} className="sr-only">
              Algorithm
            </label>
            <Select
              id={algoId}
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
          <div>
            <label htmlFor={baseId} className="sr-only">
              Valid baseline identifier
            </label>
            <Input
              id={baseId}
              value={sourceNumber}
              onChange={(e) => {
                setSourceNumber(e.target.value);
                setSelectedPosition(null);
              }}
              placeholder="Enter valid identifier"
              className="font-mono text-base tracking-wider"
            />
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={handleGenerate}>
              <Dices className="h-4 w-4" />
              Random
            </Button>
            {(activeAlgo?.key === "luhn" || activeAlgo?.key === "ean13") && (
              <Button type="button" variant="secondary" onClick={handleDemoBlindSpot}>
                <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                Blind Spot
              </Button>
            )}
          </div>
        </div>

        {sourceNumber.trim().length >= 2 && (
          <DigitRibbon
            digits={sourceNumber.trim()}
            interactive
            selectedPositions={selectedPosition !== null ? [selectedPosition] : []}
            blindSpotPositions={activeBlindSpot?.positions || []}
            onSelectPosition={(idx) =>
              setSelectedPosition((prev) => (prev === idx ? null : idx))
            }
            label="Click any digit to lock target position (optional)"
          />
        )}

        <div className="grid grid-cols-1 gap-3 border-t border-neutral-100 pt-4 sm:grid-cols-[1fr_110px_auto_auto]">
          <div>
            <label htmlFor={errId} className="sr-only">
              Error type
            </label>
            <Select id={errId} value={errorType} onChange={(e) => setErrorType(e.target.value)}>
              {errorTypes.map((et) => (
                <option key={et.key} value={et.key}>
                  {et.label}
                </option>
              ))}
              <option value="non_adjacent_transposition">Non-Adjacent Transposition</option>
            </Select>
          </div>

          <Input
            aria-label="Replacement digit"
            maxLength={1}
            disabled={errorType !== "single_substitution"}
            value={replacementDigit}
            onChange={(e) => setReplacementDigit(e.target.value.replace(/\D/g, ""))}
            placeholder={errorType === "single_substitution" ? "New digit" : "Auto"}
            className="font-mono"
          />

          <Button
            type="button"
            onClick={handleSimulate}
            disabled={simLoading || sourceNumber.trim().length < 2}
          >
            {simLoading ? "Simulating..." : "Inject Error"}
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleExhaustive}
            disabled={exhLoading || sourceNumber.trim().length < 2}
          >
            {exhLoading ? "Scanning..." : "Scan All Variants"}
          </Button>
        </div>

        {error && (
          <p role="alert" className="text-xs text-rose-600">
            {error}
          </p>
        )}
      </div>

      {/* Single Error Result */}
      {simResult && (
        <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {simResult.skipped ? (
                <Badge variant="warning">Skipped (no-op)</Badge>
              ) : simResult.detected ? (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Caught by {simResult.detected_by}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-700">
                  <EyeOff className="h-4 w-4" />
                  Undetected Blind Spot
                </span>
              )}
            </div>
            <span className="text-xs text-neutral-500">{simResult.change_summary}</span>
          </div>

          <div className="grid grid-cols-1 gap-2 font-mono text-sm sm:grid-cols-2">
            <div className="rounded-lg bg-neutral-50 px-3 py-2">
              <span className="mr-2 font-sans text-[11px] text-neutral-400">Before</span>
              <span className="tracking-wider text-neutral-700">{simResult.original_number}</span>
            </div>
            <div className="rounded-lg bg-neutral-50 px-3 py-2">
              <span className="mr-2 font-sans text-[11px] text-neutral-400">After</span>
              <span className="font-semibold tracking-wider text-neutral-900">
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
              </span>
            </div>
          </div>

          <p className="text-xs text-neutral-600">
            {simResult.skip_reason || simResult.explanation}
          </p>
        </div>
      )}

      {/* Exhaustive Scan Results */}
      {exhaustiveRes && (
        <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-neutral-900">Exhaustive Scan</h3>
              <p className="text-xs text-neutral-500">
                Single substitutions:{" "}
                <strong className="font-mono text-neutral-900">
                  {formatPct(exhaustiveRes.single_substitution.detection_rate)}
                </strong>{" "}
                · Adjacent transpositions:{" "}
                <strong className="font-mono text-neutral-900">
                  {formatPct(exhaustiveRes.adjacent_transposition.detection_rate)}
                </strong>
              </p>
            </div>
            <div className="flex gap-2">
              <a
                href={api.getReportUrl(exhaustiveRes.experiment_id, "json")}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              >
                <Download className="h-3 w-3" />
                JSON
              </a>
              <a
                href={api.getReportUrl(exhaustiveRes.experiment_id, "csv")}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-neutral-200 px-2.5 py-1 text-xs font-medium text-neutral-700 hover:bg-neutral-50"
              >
                <Download className="h-3 w-3" />
                CSV
              </a>
            </div>
          </div>

          {exhaustiveRes.undetected_transpositions.length === 0 ? (
            <p className="text-xs text-emerald-700">
              No undetected adjacent transpositions found in this identifier.
            </p>
          ) : (
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-neutral-600">
                Undetected transpositions ({exhaustiveRes.undetected_transpositions.length}) — click
                to highlight:
              </div>
              {exhaustiveRes.undetected_transpositions.map((u, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveBlindSpot(activeBlindSpot === u ? null : u)}
                  className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs ${
                    activeBlindSpot === u
                      ? "border-rose-400 bg-rose-50"
                      : "border-neutral-200 hover:bg-neutral-50"
                  }`}
                >
                  <span className="font-mono font-semibold text-rose-700">
                    pos [{u.positions.join(", ")}]: {u.original_digits} → {u.mutated_digits}
                  </span>
                  <span className="text-neutral-500">Missed</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
