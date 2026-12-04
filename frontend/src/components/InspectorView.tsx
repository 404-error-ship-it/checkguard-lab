import React, { useEffect, useId, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Dices,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  AlgorithmInfo,
  CheckDigitResponse,
  ValidateResponse,
  api,
} from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { DigitRibbon } from "@/components/DigitRibbon";
import { StepTraceTable } from "@/components/StepTraceTable";

interface InspectorViewProps {
  algorithms: AlgorithmInfo[];
  selectedAlgorithm: string;
  onSelectAlgorithm: (key: string) => void;
  onSendToSimulator: (algorithm: string, number: string) => void;
}

const SAMPLE_NUMBERS: Record<string, { full: string; payload: string }> = {
  luhn: { full: "79927398713", payload: "7992739871" },
  ean13: { full: "4006381333931", payload: "400638133393" },
};

const QUICK_VECTORS = [
  { label: "Luhn Valid", algorithm: "luhn", number: "79927398713" },
  { label: "Luhn Mismatch", algorithm: "luhn", number: "4111111111111112" },
  { label: "EAN-13 Valid", algorithm: "ean13", number: "4006381333931" },
  { label: "EAN-13 Leading Zero", algorithm: "ean13", number: "0012345678905" },
];

export const InspectorView: React.FC<InspectorViewProps> = ({
  algorithms,
  selectedAlgorithm,
  onSelectAlgorithm,
  onSendToSimulator,
}) => {
  const activeAlgo = algorithms.find((a) => a.key === selectedAlgorithm) || algorithms[0];
  const algoSelectId = useId();
  const numberInputId = useId();
  const payloadInputId = useId();

  const [mode, setMode] = useState<"validate" | "compute">("validate");
  const [numberInput, setNumberInput] = useState<string>("79927398713");
  const [payloadInput, setPayloadInput] = useState<string>("7992739871");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validateRes, setValidateRes] = useState<ValidateResponse | null>(null);
  const [checkDigitRes, setCheckDigitRes] = useState<CheckDigitResponse | null>(null);
  const [copied, setCopied] = useState(false);

  // Immediately verify the default vector on mount so first viewport shows live evidence
  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      if (!activeAlgo) return;
      const preset = SAMPLE_NUMBERS[activeAlgo.key]?.full || "79927398713";
      try {
        const res = await api.validate(activeAlgo.key, preset);
        if (active) setValidateRes(res);
      } catch {
        // user can trigger manually on transient error
      }
    };
    bootstrap();
    return () => {
      active = false;
    };
    // Run only on initial mount when algorithms load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAlgoChange = async (key: string) => {
    onSelectAlgorithm(key);
    setError(null);
    const preset = SAMPLE_NUMBERS[key];
    if (preset) {
      setNumberInput(preset.full);
      setPayloadInput(preset.payload);
      setLoading(true);
      try {
        if (mode === "validate") {
          setValidateRes(await api.validate(key, preset.full));
        } else {
          setCheckDigitRes(await api.computeCheckDigit(key, preset.payload));
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Evaluation failed");
      } finally {
        setLoading(false);
      }
    } else {
      setValidateRes(null);
      setCheckDigitRes(null);
    }
  };

  const handleValidate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeAlgo) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.validate(activeAlgo.key, numberInput.trim());
      setValidateRes(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Validation request failed");
    } finally {
      setLoading(false);
    }
  };

  const handleCompute = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!activeAlgo) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.computeCheckDigit(activeAlgo.key, payloadInput.trim());
      setCheckDigitRes(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check-digit computation failed");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateSample = async () => {
    if (!activeAlgo) return;
    setLoading(true);
    setError(null);
    try {
      const gen = await api.generate({
        algorithm: activeAlgo.key,
        count: 1,
        length: activeAlgo.fixed_length ?? activeAlgo.default_length,
      });
      const sample = gen.numbers[0];
      if (sample) {
        setNumberInput(sample);
        setPayloadInput(sample.slice(0, -1));
        if (mode === "validate") {
          setValidateRes(await api.validate(activeAlgo.key, sample));
        } else {
          setCheckDigitRes(await api.computeCheckDigit(activeAlgo.key, sample.slice(0, -1)));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sample generation failed");
    } finally {
      setLoading(false);
    }
  };

  const copyValue = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Control Column */}
      <div className="space-y-4 lg:col-span-5">
        <section className="rounded-lg border border-[#DCDAD1] bg-white">
          <div className="border-b border-[#ECEAE3] px-5 py-4">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#14171A]">
              Identifier Verification Bench
            </h2>
            <p className="mt-0.5 text-xs text-[#525860]">
              Preserve leading zeros and inspect exact check-digit arithmetic via the API.
            </p>
          </div>

          <div className="space-y-4 p-5">
            <div className="space-y-1.5">
              <label htmlFor={algoSelectId} className="block text-xs font-medium text-[#3D4249]">
                Standard / Algorithm
              </label>
              <Select
                id={algoSelectId}
                value={activeAlgo?.key || ""}
                onChange={(e) => handleAlgoChange(e.target.value)}
              >
                {algorithms.map((algo) => (
                  <option key={algo.key} value={algo.key}>
                    {algo.name} ({algo.key})
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid grid-cols-2 rounded-md border border-[#DCDAD1] bg-[#EEEDE7] p-0.5">
              <button
                type="button"
                onClick={() => {
                  setMode("validate");
                  setError(null);
                }}
                className={`rounded-[5px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mode === "validate"
                    ? "bg-white text-[#14171A] shadow-sm"
                    : "text-[#525860] hover:text-[#14171A]"
                }`}
              >
                Verify Number
              </button>
              <button
                type="button"
                onClick={async () => {
                  setMode("compute");
                  setError(null);
                  if (!checkDigitRes && activeAlgo && payloadInput.trim()) {
                    try {
                      setCheckDigitRes(
                        await api.computeCheckDigit(activeAlgo.key, payloadInput.trim())
                      );
                    } catch {
                      // ignore
                    }
                  }
                }}
                className={`rounded-[5px] px-3 py-1.5 text-xs font-semibold transition-colors ${
                  mode === "compute"
                    ? "bg-white text-[#14171A] shadow-sm"
                    : "text-[#525860] hover:text-[#14171A]"
                }`}
              >
                Compute Check Digit
              </button>
            </div>

            {mode === "validate" ? (
              <form onSubmit={handleValidate} className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={numberInputId}
                      className="text-xs font-medium text-[#3D4249]"
                    >
                      Complete Identifier
                    </label>
                    <span className="font-mono text-[11px] tabular-nums text-[#757B84]">
                      {numberInput.trim().length} chars
                    </span>
                  </div>
                  <Input
                    id={numberInputId}
                    value={numberInput}
                    onChange={(e) => setNumberInput(e.target.value)}
                    placeholder={
                      activeAlgo?.fixed_length
                        ? `Enter ${activeAlgo.fixed_length}-digit identifier`
                        : "Enter numeric identifier"
                    }
                    className="h-10 font-mono text-base tracking-[0.12em]"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={loading || !numberInput.trim()} className="flex-1">
                    <ShieldCheck className="h-4 w-4" />
                    {loading ? "Verifying..." : "Verify Identifier"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleGenerateSample}
                    disabled={loading}
                  >
                    <Dices className="h-4 w-4" />
                    Generate Valid
                  </Button>
                </div>

                <div className="pt-1">
                  <div className="mb-1.5 text-[11px] font-medium text-[#757B84]">
                    Reference test vectors
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_VECTORS.map((v) => (
                      <button
                        key={v.label}
                        type="button"
                        onClick={async () => {
                          onSelectAlgorithm(v.algorithm);
                          setNumberInput(v.number);
                          setPayloadInput(v.number.slice(0, -1));
                          setLoading(true);
                          setError(null);
                          try {
                            setValidateRes(await api.validate(v.algorithm, v.number));
                          } catch (err) {
                            setError(err instanceof Error ? err.message : "Validation failed");
                          } finally {
                            setLoading(false);
                          }
                        }}
                        className="rounded-md border border-[#DCDAD1] bg-[#F6F5F1] px-2.5 py-1 text-[11px] font-medium text-[#3D4249] transition-colors hover:border-[#C8C5BA] hover:bg-[#EEEDE7]"
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                </div>
              </form>
            ) : (
              <form onSubmit={handleCompute} className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={payloadInputId}
                      className="text-xs font-medium text-[#3D4249]"
                    >
                      Payload Digits (without check digit)
                    </label>
                    <span className="font-mono text-[11px] tabular-nums text-[#757B84]">
                      {payloadInput.trim().length}
                      {activeAlgo?.fixed_length
                        ? ` / ${activeAlgo.fixed_length - 1} required`
                        : " chars"}
                    </span>
                  </div>
                  <Input
                    id={payloadInputId}
                    value={payloadInput}
                    onChange={(e) => setPayloadInput(e.target.value)}
                    placeholder={
                      activeAlgo?.fixed_length
                        ? `Enter ${activeAlgo.fixed_length - 1} payload digits`
                        : "Enter numeric payload"
                    }
                    className="h-10 font-mono text-base tracking-[0.12em]"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={loading || !payloadInput.trim()} className="flex-1">
                    <Calculator className="h-4 w-4" />
                    {loading ? "Computing..." : "Compute Check Digit"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleGenerateSample}
                    disabled={loading}
                  >
                    <Dices className="h-4 w-4" />
                    Random Payload
                  </Button>
                </div>
              </form>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
              >
                {error}
              </div>
            )}
          </div>
        </section>

        {activeAlgo && (
          <section className="rounded-lg border border-[#DCDAD1] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#14171A]">{activeAlgo.name}</h3>
              <Badge variant="outline" className="font-mono">
                {activeAlgo.fixed_length
                  ? `Fixed ${activeAlgo.fixed_length} digits`
                  : `${activeAlgo.min_length}–${activeAlgo.max_length ?? "∞"} digits`}
              </Badge>
            </div>
            <p className="text-xs leading-relaxed text-[#525860]">{activeAlgo.description}</p>
            {activeAlgo.known_weaknesses.length > 0 && (
              <div className="rounded-md border border-[#FDE68A] bg-[#FFFBEB] p-3 space-y-1.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#B45309]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Structural Blind Spots
                </div>
                <ul className="list-disc space-y-1 pl-4 text-xs leading-relaxed text-[#92400E]">
                  {activeAlgo.known_weaknesses.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Right Specimen & Trace Column */}
      <div className="lg:col-span-7">
        <section className="h-full rounded-lg border border-[#DCDAD1] bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECEAE3] px-5 py-4">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#14171A]">
                Specimen Inspection &amp; Step Trace
              </h2>
              <p className="mt-0.5 text-xs text-[#525860]">
                Position weights, digit folding, and modulo-10 verification output.
              </p>
            </div>
            {mode === "validate" && validateRes && (
              <Badge variant={validateRes.is_valid ? "success" : "destructive"}>
                {validateRes.is_valid ? "VALID CHECKSUM" : `INVALID (${validateRes.detected_by})`}
              </Badge>
            )}
            {mode === "compute" && checkDigitRes && (
              <Badge variant="default">Check Digit: {checkDigitRes.check_digit}</Badge>
            )}
          </div>

          <div className="space-y-5 p-5">
            {mode === "validate" && validateRes && (
              <>
                <div
                  className={`flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between ${
                    validateRes.is_valid
                      ? "border-[#99F6E4] bg-[#F0FDFA]"
                      : "border-[#FECACA] bg-[#FEF2F2]"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {validateRes.is_valid ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
                    ) : (
                      <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#B91C1C]" />
                    )}
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-[#14171A]">
                        {validateRes.is_valid
                          ? "Checksum passed modulo-10 verification"
                          : validateRes.error_message || "Identifier failed verification"}
                      </p>
                      <p className="text-xs text-[#3D4249]">{validateRes.explanation}</p>
                    </div>
                  </div>
                  {validateRes.is_valid && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => onSendToSimulator(validateRes.algorithm, numberInput.trim())}
                      className="shrink-0"
                    >
                      Simulate Errors
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  )}
                </div>

                {!validateRes.is_valid &&
                  validateRes.actual_check_digit !== null &&
                  validateRes.expected_check_digit !== null && (
                    <div className="grid grid-cols-2 divide-y divide-[#DCDAD1] rounded-lg border border-[#DCDAD1] bg-[#F6F5F1] sm:grid-cols-4 sm:divide-x sm:divide-y-0">
                      <div className="p-3">
                        <div className="text-[11px] text-[#525860]">Detected By</div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-[#14171A]">
                          {validateRes.detected_by}
                        </div>
                      </div>
                      <div className="p-3">
                        <div className="text-[11px] text-[#525860]">Actual Digit</div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-[#B91C1C]">
                          {validateRes.actual_check_digit}
                        </div>
                      </div>
                      <div className="p-3">
                        <div className="text-[11px] text-[#525860]">Expected Digit</div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-[#0F766E]">
                          {validateRes.expected_check_digit}
                        </div>
                      </div>
                      <div className="p-3">
                        <div className="text-[11px] text-[#525860]">Remainder</div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-[#14171A]">
                          {validateRes.remainder ?? "—"}
                        </div>
                      </div>
                    </div>
                  )}

                {validateRes.steps.length > 0 && (
                  <>
                    <DigitRibbon
                      digits={numberInput.trim()}
                      steps={validateRes.steps}
                      checkDigitInvalid={!validateRes.is_valid}
                      label="Specimen Digit Weighting"
                    />
                    <StepTraceTable
                      steps={validateRes.steps}
                      totalSum={validateRes.total_sum}
                      remainder={validateRes.remainder}
                    />
                  </>
                )}
              </>
            )}

            {mode === "compute" && checkDigitRes && (
              <>
                <div className="flex flex-col gap-3 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-[#1E40AF]">
                      Computed Complete Identifier
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-xl font-bold tracking-[0.1em] text-[#14171A]">
                      <span>{checkDigitRes.complete_number.slice(0, -1)}</span>
                      <span className="rounded border border-[#5EEAD4] bg-[#F0FDFA] px-1.5 py-0.5 text-[#0F766E]">
                        {checkDigitRes.check_digit}
                      </span>
                    </div>
                    <p className="text-xs text-[#3D4249]">{checkDigitRes.explanation}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => copyValue(checkDigitRes.complete_number)}
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-[#0F766E]" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? "Copied" : "Copy"}
                    </Button>
                    <Button
                      size="sm"
                      onClick={() =>
                        onSendToSimulator(checkDigitRes.algorithm, checkDigitRes.complete_number)
                      }
                    >
                      Test in Simulator
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>

                <DigitRibbon
                  digits={checkDigitRes.complete_number}
                  steps={checkDigitRes.steps}
                  label="Payload Weights & Appended Check Digit"
                />
                <StepTraceTable steps={checkDigitRes.steps} totalSum={checkDigitRes.total_sum} />
              </>
            )}

            {((mode === "validate" && !validateRes) ||
              (mode === "compute" && !checkDigitRes)) && (
              <div className="flex min-h-[220px] flex-col items-center justify-center rounded-lg border border-dashed border-[#C8C5BA] bg-[#F6F5F1] p-8 text-center">
                <p className="text-sm font-medium text-[#3D4249]">
                  {loading ? "Evaluating identifier..." : "Enter a number on the left to inspect its trace"}
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
