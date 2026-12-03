import React, { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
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
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
  { label: "Luhn Valid (79927398713)", algorithm: "luhn", number: "79927398713" },
  { label: "Luhn Invalid (4111...1112)", algorithm: "luhn", number: "4111111111111112" },
  { label: "EAN-13 Valid (4006381333931)", algorithm: "ean13", number: "4006381333931" },
  { label: "EAN-13 Leading 0 (0012345678905)", algorithm: "ean13", number: "0012345678905" },
];

export const InspectorView: React.FC<InspectorViewProps> = ({
  algorithms,
  selectedAlgorithm,
  onSelectAlgorithm,
  onSendToSimulator,
}) => {
  const activeAlgo = algorithms.find((a) => a.key === selectedAlgorithm) || algorithms[0];

  const [mode, setMode] = useState<"validate" | "compute">("validate");
  const [numberInput, setNumberInput] = useState<string>("79927398713");
  const [payloadInput, setPayloadInput] = useState<string>("7992739871");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validateRes, setValidateRes] = useState<ValidateResponse | null>(null);
  const [checkDigitRes, setCheckDigitRes] = useState<CheckDigitResponse | null>(null);
  const [copied, setCopied] = useState(false);

  const handleAlgoChange = (key: string) => {
    onSelectAlgorithm(key);
    setValidateRes(null);
    setCheckDigitRes(null);
    setError(null);
    const preset = SAMPLE_NUMBERS[key];
    if (preset) {
      setNumberInput(preset.full);
      setPayloadInput(preset.payload);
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
          const v = await api.validate(activeAlgo.key, sample);
          setValidateRes(v);
        } else {
          const c = await api.computeCheckDigit(activeAlgo.key, sample.slice(0, -1));
          setCheckDigitRes(c);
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
      {/* Left Column: Controls & Algorithm Specification */}
      <div className="space-y-5 lg:col-span-5">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-600" />
              Identifier Workbench
            </CardTitle>
            <CardDescription>
              Validate complete numbers or derive check digits via the backend engine.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-600">Algorithm</label>
              <Select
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

            <div className="grid grid-cols-2 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("validate");
                  setError(null);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                  mode === "validate"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Validate Number
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("compute");
                  setError(null);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-all ${
                  mode === "compute"
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Compute Check Digit
              </button>
            </div>

            {mode === "validate" ? (
              <form onSubmit={handleValidate} className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-600">
                      Complete Identifier (with check digit)
                    </label>
                    <span className="text-[11px] font-mono text-slate-400">
                      len: {numberInput.trim().length}
                    </span>
                  </div>
                  <Input
                    value={numberInput}
                    onChange={(e) => setNumberInput(e.target.value)}
                    placeholder={
                      activeAlgo?.fixed_length
                        ? `Enter ${activeAlgo.fixed_length}-digit number`
                        : "Enter numeric identifier"
                    }
                    className="font-mono text-base tracking-wider"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={loading || !numberInput.trim()} className="flex-1">
                    <ShieldCheck className="h-4 w-4" />
                    {loading ? "Validating..." : "Validate"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleGenerateSample}
                    disabled={loading}
                    title="Generate a fresh valid number from backend"
                  >
                    <Dices className="h-4 w-4" />
                    Generate Valid
                  </Button>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {QUICK_VECTORS.map((v) => (
                    <button
                      key={v.label}
                      type="button"
                      onClick={async () => {
                        onSelectAlgorithm(v.algorithm);
                        setNumberInput(v.number);
                        setLoading(true);
                        setError(null);
                        try {
                          const res = await api.validate(v.algorithm, v.number);
                          setValidateRes(res);
                        } catch (err) {
                          setError(
                            err instanceof Error ? err.message : "Validation request failed"
                          );
                        } finally {
                          setLoading(false);
                        }
                      }}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-600 transition-colors hover:bg-slate-100"
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              </form>
            ) : (
              <form onSubmit={handleCompute} className="space-y-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-600">
                      Payload Digits (without check digit)
                    </label>
                    <span className="text-[11px] font-mono text-slate-400">
                      len: {payloadInput.trim().length}
                      {activeAlgo?.fixed_length
                        ? ` / ${activeAlgo.fixed_length - 1} required`
                        : ""}
                    </span>
                  </div>
                  <Input
                    value={payloadInput}
                    onChange={(e) => setPayloadInput(e.target.value)}
                    placeholder={
                      activeAlgo?.fixed_length
                        ? `Enter ${activeAlgo.fixed_length - 1} payload digits`
                        : "Enter numeric payload"
                    }
                    className="font-mono text-base tracking-wider"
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
              <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}
          </CardContent>
        </Card>

        {activeAlgo && (
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm">{activeAlgo.name} Specification</CardTitle>
                <Badge variant="outline" className="font-mono">
                  {activeAlgo.fixed_length
                    ? `Fixed ${activeAlgo.fixed_length} digits`
                    : `${activeAlgo.min_length}–${activeAlgo.max_length ?? "∞"} digits`}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs text-slate-600">
              <p className="leading-relaxed">{activeAlgo.description}</p>
              {activeAlgo.known_weaknesses.length > 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-800">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Known Algebraic Blind Spots
                  </div>
                  <ul className="list-disc space-y-1 pl-4 text-amber-900/90">
                    {activeAlgo.known_weaknesses.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Right Column: Live Trace & Visual Ribbon */}
      <div className="lg:col-span-7">
        <Card className="h-full">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Evaluation & Step Trace</CardTitle>
                <CardDescription>
                  Position weights, digit folding, and check-digit verification.
                </CardDescription>
              </div>
              {mode === "validate" && validateRes && (
                <Badge variant={validateRes.is_valid ? "success" : "destructive"}>
                  {validateRes.is_valid ? "VALID" : `INVALID (${validateRes.detected_by})`}
                </Badge>
              )}
              {mode === "compute" && checkDigitRes && (
                <Badge variant="default">Check Digit: {checkDigitRes.check_digit}</Badge>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-5">
            {mode === "validate" && validateRes && (
              <>
                <div
                  className={`flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between ${
                    validateRes.is_valid
                      ? "border-emerald-200 bg-emerald-50/60"
                      : "border-rose-200 bg-rose-50/60"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {validateRes.is_valid ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                    ) : (
                      <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
                    )}
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-slate-900">
                        {validateRes.is_valid
                          ? "Identifier passed check-digit verification"
                          : validateRes.error_message || "Identifier failed verification"}
                      </p>
                      <p className="text-xs text-slate-600">{validateRes.explanation}</p>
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
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[11px] text-slate-500">Detected By</div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                          {validateRes.detected_by}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[11px] text-slate-500">Actual Check Digit</div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-rose-600">
                          {validateRes.actual_check_digit}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[11px] text-slate-500">Expected Check Digit</div>
                        <div className="mt-0.5 font-mono text-sm font-bold text-emerald-600">
                          {validateRes.expected_check_digit}
                        </div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                        <div className="text-[11px] text-slate-500">Remainder</div>
                        <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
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
                      label="Digit-by-Digit Weighting"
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
                <div className="flex flex-col gap-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="text-xs font-medium uppercase tracking-wider text-blue-700">
                      Complete Valid Identifier
                    </div>
                    <div className="flex items-center gap-2 font-mono text-xl font-bold tracking-wider text-slate-900">
                      <span>{checkDigitRes.complete_number.slice(0, -1)}</span>
                      <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-emerald-800">
                        {checkDigitRes.check_digit}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600">{checkDigitRes.explanation}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => copyValue(checkDigitRes.complete_number)}
                    >
                      <Copy className="h-3.5 w-3.5" />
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
              <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 p-8 text-center">
                <ShieldCheck className="mb-2 h-8 w-8 text-slate-300" />
                <p className="text-sm font-medium text-slate-700">
                  Run {mode === "validate" ? "validation" : "check-digit calculation"} to inspect
                  the weighted step trace
                </p>
                <p className="mt-1 max-w-md text-xs text-slate-500">
                  Leading zeros are preserved throughout validation and trace generation. Numbers are
                  processed strictly in-memory and never logged or stored.
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
