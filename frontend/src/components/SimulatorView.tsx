import React, { useEffect, useId, useState } from "react";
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
  const errTypeId = useId();
  const posId = useId();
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

  const handleSimulate = async () => {
    if (!activeAlgo) return;
    setSimLoading(true);
    setError(null);
    const parsedSeed = seed.trim() !== "" ? Number(seed.trim()) : undefined;
    try {
      const res = await api.simulate({
        algorithm: activeAlgo.key,
        original_number: sourceNumber.trim(),
        error_type: errorType,
        position: selectedPosition ?? undefined,
        replacement_digit:
          errorType === "single_substitution" && replacementDigit.trim() !== ""
            ? replacementDigit.trim()
            : undefined,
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
    setError(null);
    if (activeAlgo.key === "luhn") {
      const calc = await api.computeCheckDigit("luhn", "45091234567");
      const validNum = calc.complete_number;
      setSourceNumber(validNum);
      setErrorType("adjacent_transposition");
      setSelectedPosition(2);
      setSimLoading(true);
      try {
        setSimResult(
          await api.simulate({
            algorithm: "luhn",
            original_number: validNum,
            error_type: "adjacent_transposition",
            position: 2,
          })
        );
      } finally {
        setSimLoading(false);
      }
    } else if (activeAlgo.key === "ean13") {
      const calc = await api.computeCheckDigit("ean13", "401638133393");
      const validNum = calc.complete_number;
      setSourceNumber(validNum);
      setErrorType("adjacent_transposition");
      setSelectedPosition(2);
      setSimLoading(true);
      try {
        setSimResult(
          await api.simulate({
            algorithm: "ean13",
            original_number: validNum,
            error_type: "adjacent_transposition",
            position: 2,
          })
        );
      } finally {
        setSimLoading(false);
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Baseline Specimen Controls */}
      <section className="rounded-lg border border-[#DCDAD1] bg-white p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12 md:items-end">
          <div className="space-y-1.5 md:col-span-3">
            <label htmlFor={algoId} className="block text-xs font-medium text-[#3D4249]">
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
          <div className="space-y-1.5 md:col-span-5">
            <label htmlFor={baseId} className="block text-xs font-medium text-[#3D4249]">
              Valid Baseline Identifier
            </label>
            <Input
              id={baseId}
              value={sourceNumber}
              onChange={(e) => {
                setSourceNumber(e.target.value);
                setSelectedPosition(null);
              }}
              className="font-mono text-base tracking-[0.1em]"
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
                <Sparkles className="h-4 w-4 text-[#B45309]" />
                Test Blind Spot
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
              label="Specimen Strip — click any digit cell to lock the target position"
            />
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-3 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
          >
            {error}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Single-Error Injection */}
        <section className="rounded-lg border border-[#DCDAD1] bg-white lg:col-span-6">
          <div className="border-b border-[#ECEAE3] px-5 py-4">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#14171A]">
              Single-Error Injection
            </h2>
            <p className="mt-0.5 text-xs text-[#525860]">
              Mutate the baseline and inspect whether length or check-digit rules catch it.
            </p>
          </div>
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor={errTypeId} className="block text-xs font-medium text-[#3D4249]">
                  Transcription Error Model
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
                <p className="text-[11px] text-[#525860]">
                  {errorTypes.find((et) => et.key === errorType)?.description ||
                    "Swap two unequal non-adjacent digits separated by at least one position."}
                </p>
              </div>

              <div className="space-y-1.5">
                <label htmlFor={posId} className="block text-xs font-medium text-[#3D4249]">
                  Position (optional)
                </label>
                <Input
                  id={posId}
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
                  <label htmlFor={repId} className="block text-xs font-medium text-[#3D4249]">
                    Replacement Digit (optional)
                  </label>
                  <Input
                    id={repId}
                    maxLength={1}
                    value={replacementDigit}
                    onChange={(e) => setReplacementDigit(e.target.value.replace(/\D/g, ""))}
                    placeholder="Random 0–9"
                    className="font-mono"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label htmlFor={seedId} className="block text-xs font-medium text-[#3D4249]">
                    Seed (optional)
                  </label>
                  <Input
                    id={seedId}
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
              onClick={handleSimulate}
              disabled={simLoading || sourceNumber.trim().length < 2}
              className="w-full"
            >
              <FlaskConical className="h-4 w-4" />
              {simLoading ? "Simulating..." : "Inject & Validate Error"}
            </Button>

            {simResult && (
              <div className="space-y-3 rounded-lg border border-[#DCDAD1] bg-[#F6F5F1] p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#525860]">Simulation Result</span>
                  {simResult.skipped ? (
                    <Badge variant="warning">SKIPPED NO-OP</Badge>
                  ) : simResult.detected ? (
                    <Badge variant="success">CAUGHT ({simResult.detected_by})</Badge>
                  ) : (
                    <Badge variant="destructive">UNDETECTED BLIND SPOT</Badge>
                  )}
                </div>

                <div className="divide-y divide-[#DCDAD1] rounded-md border border-[#DCDAD1] bg-white font-mono text-sm">
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="font-sans text-[11px] font-medium text-[#757B84]">
                      Original
                    </span>
                    <span className="tracking-[0.12em] text-[#3D4249]">
                      {simResult.original_number}
                    </span>
                  </div>
                  <div className="flex items-center justify-between px-3 py-2">
                    <span className="font-sans text-[11px] font-medium text-[#757B84]">
                      Mutated
                    </span>
                    <span className="font-semibold tracking-[0.12em] text-[#14171A]">
                      {simResult.mutated_number.split("").map((ch, i) => {
                        const changed = simResult.positions_affected.includes(i);
                        return (
                          <span
                            key={i}
                            className={
                              changed
                                ? simResult.detected
                                  ? "rounded bg-[#FFFBEB] px-0.5 text-[#B45309] underline decoration-[#B45309]"
                                  : "rounded bg-[#FEF2F2] px-0.5 text-[#B91C1C] underline decoration-[#B91C1C]"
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

                <div className="flex items-start gap-2 text-xs text-[#3D4249]">
                  {simResult.skipped ? (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                  ) : simResult.detected ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#0F766E]" />
                  ) : (
                    <EyeOff className="mt-0.5 h-4 w-4 shrink-0 text-[#B91C1C]" />
                  )}
                  <div className="space-y-1">
                    <p className="font-semibold text-[#14171A]">{simResult.change_summary}</p>
                    <p className="text-[#525860]">
                      {simResult.skip_reason || simResult.explanation}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Exhaustive Scan */}
        <section className="rounded-lg border border-[#DCDAD1] bg-white lg:col-span-6">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#ECEAE3] px-5 py-4">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#14171A]">
                Exhaustive Blind-Spot Scan
              </h2>
              <p className="mt-0.5 text-xs text-[#525860]">
                Tests all 9n single substitutions and (n−1) adjacent transpositions on this specimen.
              </p>
            </div>
            {exhaustiveRes && (
              <div className="flex gap-1.5">
                <a
                  href={api.getReportUrl(exhaustiveRes.experiment_id, "json")}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-[#DCDAD1] bg-[#F6F5F1] px-2.5 py-1 text-xs font-medium text-[#14171A] hover:bg-[#EEEDE7]"
                >
                  <Download className="h-3 w-3" />
                  JSON
                </a>
                <a
                  href={api.getReportUrl(exhaustiveRes.experiment_id, "csv")}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-[#DCDAD1] bg-[#F6F5F1] px-2.5 py-1 text-xs font-medium text-[#14171A] hover:bg-[#EEEDE7]"
                >
                  <Download className="h-3 w-3" />
                  CSV
                </a>
              </div>
            )}
          </div>

          <div className="space-y-4 p-5">
            <Button
              type="button"
              onClick={handleRunExhaustive}
              disabled={exhLoading || sourceNumber.trim().length < 2}
              className="w-full"
              variant="secondary"
            >
              <ScanSearch className="h-4 w-4" />
              {exhLoading ? "Enumerating All Variants..." : "Run Exhaustive Scan"}
            </Button>

            {exhaustiveRes ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 divide-x divide-[#DCDAD1] rounded-lg border border-[#DCDAD1] bg-[#F6F5F1]">
                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-[#525860]">
                      Single Substitutions
                    </div>
                    <div className="mt-1 flex items-baseline justify-between">
                      <span className="font-mono text-xl font-bold tabular-nums text-[#14171A]">
                        {formatPct(exhaustiveRes.single_substitution.detection_rate)}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-[#525860]">
                        {exhaustiveRes.single_substitution.detected_total}/
                        {exhaustiveRes.single_substitution.effective_trials}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#757B84]">
                      Missed: {exhaustiveRes.single_substitution.undetected}
                    </div>
                  </div>

                  <div className="p-3.5">
                    <div className="text-[11px] font-medium text-[#525860]">
                      Adjacent Transpositions
                    </div>
                    <div className="mt-1 flex items-baseline justify-between">
                      <span
                        className={`font-mono text-xl font-bold tabular-nums ${
                          exhaustiveRes.adjacent_transposition.undetected > 0
                            ? "text-[#B45309]"
                            : "text-[#0F766E]"
                        }`}
                      >
                        {formatPct(exhaustiveRes.adjacent_transposition.detection_rate)}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-[#525860]">
                        {exhaustiveRes.adjacent_transposition.detected_total}/
                        {exhaustiveRes.adjacent_transposition.effective_trials}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#757B84]">
                      Equal-pair no-ops: {exhaustiveRes.adjacent_transposition.skipped_noop}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#14171A]">
                    <span>
                      Undetected Transpositions ({exhaustiveRes.undetected_transpositions.length})
                    </span>
                    {exhaustiveRes.undetected_transpositions.length > 0 && (
                      <span className="text-[11px] font-normal text-[#525860]">
                        Select row to inspect on specimen
                      </span>
                    )}
                  </div>

                  {exhaustiveRes.undetected_transpositions.length === 0 ? (
                    <div className="rounded-md border border-[#99F6E4] bg-[#F0FDFA] px-3 py-2.5 text-xs text-[#0F766E]">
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
                            className={`w-full rounded-md border p-2.5 text-left text-xs transition-colors ${
                              isSelected
                                ? "border-[#B91C1C] bg-[#FEF2F2]"
                                : "border-[#DCDAD1] bg-white hover:border-[#FCA5A5] hover:bg-[#FEF2F2]/50"
                            }`}
                          >
                            <div className="flex items-center justify-between font-mono">
                              <span className="font-semibold text-[#B91C1C]">
                                pos [{u.positions.join(", ")}]: {u.original_digits} →{" "}
                                {u.mutated_digits}
                              </span>
                              <Badge variant="destructive">Missed</Badge>
                            </div>
                            <p className="mt-1 text-[11px] text-[#525860]">{u.reason}</p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {exhaustiveRes.undetected_substitutions.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[#14171A]">
                      Undetected Single Substitutions (
                      {exhaustiveRes.undetected_substitutions.length})
                    </div>
                    <div className="max-h-36 space-y-1 overflow-auto">
                      {exhaustiveRes.undetected_substitutions.map((u, idx) => (
                        <div
                          key={idx}
                          className="rounded-md border border-[#FECACA] bg-[#FEF2F2]/60 p-2 text-xs"
                        >
                          <span className="font-mono font-semibold text-[#B91C1C]">
                            pos {u.positions[0]}: {u.original_digits} → {u.mutated_digits}
                          </span>
                          <p className="mt-0.5 text-[11px] text-[#525860]">{u.reason}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex min-h-[200px] flex-col items-center justify-center rounded-lg border border-dashed border-[#C8C5BA] bg-[#F6F5F1] p-6 text-center">
                <ScanSearch className="mb-2 h-6 w-6 text-[#757B84]" />
                <p className="text-xs font-medium text-[#3D4249]">
                  Run an exhaustive scan to enumerate every single-digit and adjacent-pair blind spot
                </p>
                <p className="mt-1 text-[11px] text-[#757B84]">
                  Only specimen length and aggregate pair patterns are stored—never raw digits.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
