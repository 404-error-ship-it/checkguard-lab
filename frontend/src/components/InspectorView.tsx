import React, { useEffect, useId, useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Dices,
  XCircle,
} from "lucide-react";
import {
  AlgorithmInfo,
  CheckDigitResponse,
  ValidateResponse,
  api,
} from "@/api/client";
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
  { label: "Luhn Invalid", algorithm: "luhn", number: "4111111111111112" },
  { label: "EAN-13 Valid", algorithm: "ean13", number: "4006381333931" },
  { label: "EAN-13 Leading 0", algorithm: "ean13", number: "0012345678905" },
];

export const InspectorView: React.FC<InspectorViewProps> = ({
  algorithms,
  selectedAlgorithm,
  onSelectAlgorithm,
  onSendToSimulator,
}) => {
  const activeAlgo = algorithms.find((a) => a.key === selectedAlgorithm) || algorithms[0];
  const algoId = useId();
  const inputId = useId();

  const [mode, setMode] = useState<"validate" | "compute">("validate");
  const [numberInput, setNumberInput] = useState("79927398713");
  const [payloadInput, setPayloadInput] = useState("7992739871");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validateRes, setValidateRes] = useState<ValidateResponse | null>(null);
  const [checkDigitRes, setCheckDigitRes] = useState<CheckDigitResponse | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    if (activeAlgo) {
      const preset = SAMPLE_NUMBERS[activeAlgo.key]?.full || "79927398713";
      api
        .validate(activeAlgo.key, preset)
        .then((res) => {
          if (active) setValidateRes(res);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAlgoChange = async (key: string) => {
    onSelectAlgorithm(key);
    setError(null);
    const preset = SAMPLE_NUMBERS[key];
    if (!preset) return;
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
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeAlgo) return;
    setLoading(true);
    setError(null);
    try {
      if (mode === "validate") {
        setValidateRes(await api.validate(activeAlgo.key, numberInput.trim()));
      } else {
        setCheckDigitRes(await api.computeCheckDigit(activeAlgo.key, payloadInput.trim()));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = async () => {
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
      setError(err instanceof Error ? err.message : "Failed to generate number");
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
      // ignore
    }
  };

  const activeSteps = mode === "validate" ? validateRes?.steps || [] : checkDigitRes?.steps || [];
  const activeDigits =
    mode === "validate" ? numberInput.trim() : checkDigitRes?.complete_number || "";

  return (
    <div className="space-y-6">
      {/* Input Card */}
      <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg bg-neutral-100 p-0.5">
            <button
              type="button"
              onClick={() => {
                setMode("validate");
                setError(null);
              }}
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                mode === "validate"
                  ? "bg-white text-neutral-900 shadow-sm"
                  : "text-neutral-600 hover:text-neutral-900"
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
              className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                mode === "compute"
                  ? "bg-white text-neutral-900 shadow-sm"
                  : "text-neutral-600 hover:text-neutral-900"
              }`}
            >
              Compute Check Digit
            </button>
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={loading}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-900 disabled:opacity-50"
          >
            <Dices className="h-3.5 w-3.5" />
            Generate valid sample
          </button>
        </div>

        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-3 sm:grid-cols-[190px_1fr_auto]">
          <div>
            <label htmlFor={algoId} className="sr-only">
              Algorithm
            </label>
            <Select
              id={algoId}
              value={activeAlgo?.key || ""}
              onChange={(e) => handleAlgoChange(e.target.value)}
            >
              {algorithms.map((algo) => (
                <option key={algo.key} value={algo.key}>
                  {algo.name}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <label htmlFor={inputId} className="sr-only">
              {mode === "validate" ? "Number to verify" : "Payload digits"}
            </label>
            <Input
              id={inputId}
              value={mode === "validate" ? numberInput : payloadInput}
              onChange={(e) =>
                mode === "validate"
                  ? setNumberInput(e.target.value)
                  : setPayloadInput(e.target.value)
              }
              placeholder={
                mode === "validate"
                  ? "Enter number with check digit"
                  : "Enter payload without check digit"
              }
              className="font-mono text-base tracking-wider"
            />
          </div>

          <Button
            type="submit"
            disabled={
              loading || (mode === "validate" ? !numberInput.trim() : !payloadInput.trim())
            }
          >
            {loading ? "Checking..." : mode === "validate" ? "Verify" : "Compute"}
          </Button>
        </form>

        {mode === "validate" && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-neutral-400 mr-1">Try:</span>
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
                className="rounded-md bg-neutral-100 px-2.5 py-1 text-[11px] font-medium text-neutral-700 hover:bg-neutral-200"
              >
                {v.label}
              </button>
            ))}
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs text-rose-600">
            {error}
          </p>
        )}
      </div>

      {/* Verdict & Visual Result */}
      {mode === "validate" && validateRes && (
        <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              {validateRes.is_valid ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              )}
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-base font-semibold text-neutral-900">
                    {validateRes.is_valid
                      ? "Valid Identifier"
                      : validateRes.error_message || "Invalid Identifier"}
                  </span>
                  {!validateRes.is_valid && validateRes.detected_by && (
                    <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700">
                      {validateRes.detected_by}
                    </span>
                  )}
                </div>
                <p className="text-xs text-neutral-500">{validateRes.explanation}</p>
              </div>
            </div>

            {validateRes.is_valid && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onSendToSimulator(validateRes.algorithm, numberInput.trim())}
              >
                Simulate errors
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>

          {activeSteps.length > 0 && (
            <DigitRibbon
              digits={activeDigits}
              steps={activeSteps}
              checkDigitInvalid={!validateRes.is_valid}
            />
          )}

          {activeSteps.length > 0 && (
            <details className="group border-t border-neutral-100 pt-3">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-900">
                <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
                Show step-by-step calculation ({activeSteps.length} steps)
              </summary>
              <div className="mt-3">
                <StepTraceTable
                  steps={activeSteps}
                  totalSum={validateRes.total_sum}
                  remainder={validateRes.remainder}
                />
              </div>
            </details>
          )}
        </div>
      )}

      {mode === "compute" && checkDigitRes && (
        <div className="rounded-xl border border-neutral-200 bg-white p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-neutral-500">Complete Identifier</div>
              <div className="mt-0.5 flex items-center gap-1.5 font-mono text-2xl font-semibold tracking-wider text-neutral-900">
                <span>{checkDigitRes.complete_number.slice(0, -1)}</span>
                <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-emerald-700">
                  {checkDigitRes.check_digit}
                </span>
              </div>
              <p className="mt-1 text-xs text-neutral-500">{checkDigitRes.explanation}</p>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => copyValue(checkDigitRes.complete_number)}
              >
                {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? "Copied" : "Copy"}
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  onSendToSimulator(checkDigitRes.algorithm, checkDigitRes.complete_number)
                }
              >
                Simulate errors
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <DigitRibbon digits={checkDigitRes.complete_number} steps={checkDigitRes.steps} />

          <details className="group border-t border-neutral-100 pt-3">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-neutral-600 hover:text-neutral-900">
              <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
              Show step-by-step calculation ({checkDigitRes.steps.length} steps)
            </summary>
            <div className="mt-3">
              <StepTraceTable
                steps={checkDigitRes.steps}
                totalSum={checkDigitRes.total_sum}
              />
            </div>
          </details>
        </div>
      )}

      {/* Algorithm Notes (Collapsed by Default) */}
      {activeAlgo && (
        <details className="group rounded-xl border border-neutral-200 bg-white px-5 py-3.5">
          <summary className="flex cursor-pointer list-none items-center justify-between text-xs font-medium text-neutral-600 hover:text-neutral-900">
            <span>
              About {activeAlgo.name} (
              {activeAlgo.fixed_length
                ? `fixed ${activeAlgo.fixed_length} digits`
                : `${activeAlgo.min_length}–${activeAlgo.max_length ?? "∞"} digits`}
              )
            </span>
            <ChevronDown className="h-3.5 w-3.5 transition-transform group-open:rotate-180" />
          </summary>
          <div className="mt-3 space-y-2 border-t border-neutral-100 pt-3 text-xs text-neutral-600">
            <p>{activeAlgo.description}</p>
            {activeAlgo.known_weaknesses.length > 0 && (
              <ul className="list-disc space-y-1 pl-4 text-amber-800">
                {activeAlgo.known_weaknesses.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        </details>
      )}
    </div>
  );
};
