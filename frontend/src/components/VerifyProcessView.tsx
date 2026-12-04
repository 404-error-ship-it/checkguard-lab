import React, { Suspense, lazy, useEffect, useId, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Dices,
  ScanBarcode,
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
import { Input } from "@/components/ui/input";
import { DigitRibbon } from "@/components/DigitRibbon";
import { HowItWorksFlow } from "@/components/HowItWorksFlow";
import DecryptedText from "@/components/DecryptedText";
import SpecularButton from "@/components/SpecularButton";
import type { ScannedBarcodePayload } from "@/components/BarcodeScanner";

const BarcodeScanner = lazy(() =>
  import("@/components/BarcodeScanner").then((m) => ({ default: m.BarcodeScanner }))
);
import { cn } from "@/lib/utils";

interface VerifyProcessViewProps {
  algorithms: AlgorithmInfo[];
  selectedAlgorithm: string;
  onSelectAlgorithm: (key: string) => void;
  onSendToErrorLab: (algorithm: string, number: string) => void;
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

export const VerifyProcessView: React.FC<VerifyProcessViewProps> = ({
  algorithms,
  selectedAlgorithm,
  onSelectAlgorithm,
  onSendToErrorLab,
}) => {
  const activeAlgo = algorithms.find((a) => a.key === selectedAlgorithm) || algorithms[0];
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
  const [scannerOpen, setScannerOpen] = useState(false);

  const runValidate = async (algoKey: string, value: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.validate(algoKey, value);
      setValidateRes(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Validation failed");
    } finally {
      setLoading(false);
    }
  };

  const runCompute = async (algoKey: string, payload: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.computeCheckDigit(algoKey, payload);
      setCheckDigitRes(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Check-digit computation failed");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!activeAlgo) return;
    const preset = SAMPLE_NUMBERS[activeAlgo.key]?.full || "79927398713";
    runValidate(activeAlgo.key, preset);
    // Run on initial mount only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAlgoChange = async (key: string) => {
    onSelectAlgorithm(key);
    const preset = SAMPLE_NUMBERS[key];
    if (preset) {
      setNumberInput(preset.full);
      setPayloadInput(preset.payload);
      if (mode === "validate") {
        await runValidate(key, preset.full);
      } else {
        await runCompute(key, preset.payload);
      }
    } else {
      setValidateRes(null);
      setCheckDigitRes(null);
    }
  };

  const handleGenerateSample = async () => {
    if (!activeAlgo) return;
    setLoading(true);
    setError(null);
    const req = {
      algorithm: activeAlgo.key,
      count: 1,
      length: activeAlgo.fixed_length ?? activeAlgo.default_length,
    };
    try {
      const gen = await api.generate(req);
      const sample = gen.numbers[0];
      if (sample) {
        setNumberInput(sample);
        setPayloadInput(sample.slice(0, -1));
        if (mode === "validate") {
          await runValidate(activeAlgo.key, sample);
        } else {
          await runCompute(activeAlgo.key, sample.slice(0, -1));
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sample generation failed");
      setLoading(false);
    }
  };

  const copyValue = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopied(true);
      setTimeout(() => setCopied(false), 1400);
    } catch {
      // ignore clipboard blocks
    }
  };

  const activeSteps =
    mode === "validate" ? validateRes?.steps ?? [] : checkDigitRes?.steps ?? [];
  const activeTotalSum =
    mode === "validate" ? validateRes?.total_sum ?? null : checkDigitRes?.total_sum ?? null;
  const activeRemainder = mode === "validate" ? validateRes?.remainder ?? null : 0;

  return (
    <div className="space-y-5">
      {/* Control Panel */}
      <section className="rounded-xl border border-[#222B3B] bg-[#111622] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#1D2534]">
          <div>
            <h2 className="text-[16px] font-semibold tracking-[-0.015em] text-[#F1F5F9]">
              Verify &amp; Step-by-Step Trace
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">
              Inspect digit weights, modulo-10 arithmetic, and leading-zero preservation in real time.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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

            <div
              role="group"
              aria-label="Evaluation mode"
              className="flex rounded-lg border border-[#222B3B] bg-[#090C11] p-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  setMode("validate");
                  setError(null);
                  if (activeAlgo && numberInput.trim()) {
                    runValidate(activeAlgo.key, numberInput.trim());
                  }
                }}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  mode === "validate"
                    ? "bg-[#1C2538] text-[#F1F5F9]"
                    : "text-[#94A3B8] hover:text-[#F1F5F9]"
                )}
              >
                Verify Number
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("compute");
                  setError(null);
                  if (activeAlgo && payloadInput.trim()) {
                    runCompute(activeAlgo.key, payloadInput.trim());
                  }
                }}
                className={cn(
                  "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                  mode === "compute"
                    ? "bg-[#1C2538] text-[#F1F5F9]"
                    : "text-[#94A3B8] hover:text-[#F1F5F9]"
                )}
              >
                Compute Check Digit
              </button>
            </div>
          </div>
        </div>

        <div className="pt-4 space-y-3">
          {mode === "validate" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (activeAlgo) runValidate(activeAlgo.key, numberInput.trim());
              }}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="flex-1 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor={numberInputId} className="text-xs font-medium text-[#CBD5E1]">
                    Complete Identifier
                  </label>
                  <span className="font-mono text-[11px] tabular-nums text-[#8B98AC]">
                    {numberInput.trim().length} digits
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
                  className="h-10 font-mono text-base tracking-[0.14em]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <SpecularButton
                  type="submit"
                  size="sm"
                  radius={10}
                  tint="#2563EB"
                  tintOpacity={0.32}
                  textColor="#F8FAFC"
                  lineColor="#93C5FD"
                  baseColor="#2563EB"
                  glow={0.8}
                  proximity={220}
                  disabled={loading || !numberInput.trim()}
                  className="h-10"
                >
                  <ShieldCheck className="h-4 w-4" />
                  {loading ? "Verifying..." : "Verify"}
                </SpecularButton>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleGenerateSample}
                  disabled={loading}
                  className="h-10"
                >
                  <Dices className="h-4 w-4" />
                  Random Valid
                </Button>
                <Button
                  type="button"
                  variant={scannerOpen ? "secondary" : "outline"}
                  onClick={() => setScannerOpen((prev) => !prev)}
                  aria-expanded={scannerOpen}
                  className="h-10"
                >
                  <ScanBarcode className="h-4 w-4 text-[#60A5FA]" />
                  {scannerOpen ? "Hide Scanner" : "Scan Barcode"}
                </Button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (activeAlgo) runCompute(activeAlgo.key, payloadInput.trim());
              }}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="flex-1 space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor={payloadInputId} className="text-xs font-medium text-[#CBD5E1]">
                    Payload Digits (check digit omitted)
                  </label>
                  <span className="font-mono text-[11px] tabular-nums text-[#8B98AC]">
                    {payloadInput.trim().length}
                    {activeAlgo?.fixed_length ? ` / ${activeAlgo.fixed_length - 1} required` : " chars"}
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
                  className="h-10 font-mono text-base tracking-[0.14em]"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <SpecularButton
                  type="submit"
                  size="sm"
                  radius={10}
                  tint="#2563EB"
                  tintOpacity={0.32}
                  textColor="#F8FAFC"
                  lineColor="#93C5FD"
                  baseColor="#2563EB"
                  glow={0.8}
                  proximity={220}
                  disabled={loading || !payloadInput.trim()}
                  className="h-10"
                >
                  <Calculator className="h-4 w-4" />
                  {loading ? "Computing..." : "Compute Check Digit"}
                </SpecularButton>
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleGenerateSample}
                  disabled={loading}
                  className="h-10"
                >
                  <Dices className="h-4 w-4" />
                  Random Payload
                </Button>
              </div>
            </form>
          )}

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="mr-1 text-[11px] text-[#8B98AC]">Test vectors:</span>
            {QUICK_VECTORS.map((v) => (
              <button
                key={v.label}
                type="button"
                onClick={async () => {
                  setMode("validate");
                  onSelectAlgorithm(v.algorithm);
                  setNumberInput(v.number);
                  setPayloadInput(v.number.slice(0, -1));
                  await runValidate(v.algorithm, v.number);
                }}
                className="rounded-md border border-[#222B3B] bg-[#090C11] px-2.5 py-1 text-[11px] font-medium text-[#CBD5E1] transition-colors hover:border-[#3B82F6] hover:text-white"
              >
                {v.label}
              </button>
            ))}
          </div>

          {scannerOpen && (
            <Suspense
              fallback={
                <div className="rounded-xl border border-[#222B3B] bg-[#0D111A] p-4 text-xs text-[#94A3B8]">
                  Loading barcode scanner engine...
                </div>
              }
            >
              <BarcodeScanner
                onScan={async (scanned: ScannedBarcodePayload) => {
                  setMode("validate");
                  onSelectAlgorithm(scanned.suggestedAlgorithm);
                  setNumberInput(scanned.digits);
                  setPayloadInput(scanned.digits.slice(0, -1));
                  setScannerOpen(false);
                  await runValidate(scanned.suggestedAlgorithm, scanned.digits);
                }}
                onClose={() => setScannerOpen(false)}
              />
            </Suspense>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-[#7F1D1D] bg-[#7F1D1D]/25 px-3 py-2 text-xs text-[#FCA5A5]"
            >
              {error}
            </div>
          )}
        </div>
      </section>

      {/* Live Outcome Banner */}
      {mode === "validate" && validateRes && (
        <section
          aria-live="polite"
          className={cn(
            "flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between",
            validateRes.is_valid
              ? "border-[#065F46] bg-[#064E3B]/25"
              : "border-[#7F1D1D] bg-[#7F1D1D]/25"
          )}
        >
          <div className="flex items-start gap-3">
            {validateRes.is_valid ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#34D399]" />
            ) : (
              <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#F87171]" />
            )}
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#F1F5F9]">
                  <DecryptedText
                    key={`${validateRes.algorithm}-${validateRes.is_valid}-${validateRes.length}-${validateRes.remainder ?? "x"}`}
                    text={
                      validateRes.is_valid
                        ? "Valid Checksum"
                        : validateRes.error_message || "Verification Failed"
                    }
                    animateOn="view"
                    effect="scramble"
                    sequential={true}
                    speed={28}
                    scrambleColor={validateRes.is_valid ? "#34D399" : "#F87171"}
                    characters="0123456789ABCDEF"
                  />
                </span>
                <Badge variant={validateRes.is_valid ? "success" : "destructive"}>
                  {validateRes.is_valid ? "MOD 10 == 0" : `CAUGHT BY ${validateRes.detected_by}`}
                </Badge>
              </div>
              <p className="text-xs text-[#CBD5E1]">{validateRes.explanation}</p>
            </div>
          </div>

          {validateRes.is_valid ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => onSendToErrorLab(validateRes.algorithm, numberInput.trim())}
              className="shrink-0"
            >
              Inject Errors
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          ) : (
            validateRes.actual_check_digit !== null &&
            validateRes.expected_check_digit !== null && (
              <div className="flex shrink-0 items-center gap-3 rounded-lg border border-[#273142] bg-[#090C11] px-3 py-2 font-mono text-xs tabular-nums">
                <div>
                  <span className="text-[#8B98AC]">Actual </span>
                  <strong className="text-[#F87171]">{validateRes.actual_check_digit}</strong>
                </div>
                <span className="text-[#475569]">/</span>
                <div>
                  <span className="text-[#8B98AC]">Expected </span>
                  <strong className="text-[#34D399]">{validateRes.expected_check_digit}</strong>
                </div>
              </div>
            )
          )}
        </section>
      )}

      {mode === "compute" && checkDigitRes && (
        <section className="flex flex-col gap-3 rounded-xl border border-[#1E3A8A] bg-[#172554]/25 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="text-xs font-medium text-[#93C5FD]">Computed Complete Identifier</div>
            <div className="flex items-center gap-1.5 font-mono text-xl font-bold tracking-[0.12em] text-[#F8FAFC]">
              <span>{checkDigitRes.complete_number.slice(0, -1)}</span>
              <span className="rounded-md border border-[#065F46] bg-[#064E3B]/50 px-2 py-0.5 text-[#6EE7B7]">
                {checkDigitRes.check_digit}
              </span>
            </div>
            <p className="text-xs text-[#CBD5E1]">{checkDigitRes.explanation}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => copyValue(checkDigitRes.complete_number)}
            >
              {copied ? <Check className="h-3.5 w-3.5 text-[#34D399]" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy"}
            </Button>
            <Button
              size="sm"
              onClick={() =>
                onSendToErrorLab(checkDigitRes.algorithm, checkDigitRes.complete_number)
              }
            >
              Inject Errors
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </section>
      )}

      {/* Visual Process Pipeline ("How It Works") */}
      <HowItWorksFlow
        algorithmKey={activeAlgo?.key || "luhn"}
        mode={mode}
        steps={activeSteps}
        totalSum={activeTotalSum}
        remainder={activeRemainder}
        checkDigit={checkDigitRes?.check_digit ?? null}
      />

      {/* Digit Weights & Folded Values */}
      {activeSteps.length > 0 && (
        <section className="space-y-3 rounded-xl border border-[#222B3B] bg-[#111622] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-[#CBD5E1]">
              {mode === "validate"
                ? "Digit Weights & Folded Values"
                : "Payload Weights & Appended Check Digit"}
            </h4>
            <div className="flex items-center gap-4 font-mono text-xs tabular-nums text-[#94A3B8]">
              {activeTotalSum !== null && (
                <span>
                  Sum: <strong className="text-[#F1F5F9]">{activeTotalSum}</strong>
                </span>
              )}
              {mode === "validate" && activeRemainder !== null && (
                <span>
                  Mod 10 Remainder:{" "}
                  <strong className={activeRemainder === 0 ? "text-[#34D399]" : "text-[#F87171]"}>
                    {activeRemainder}
                  </strong>
                </span>
              )}
            </div>
          </div>

          <DigitRibbon
            digits={
              mode === "validate"
                ? numberInput.trim()
                : checkDigitRes?.complete_number || payloadInput.trim()
            }
            steps={activeSteps}
            checkDigitInvalid={mode === "validate" ? !validateRes?.is_valid : false}
          />
        </section>
      )}

      {/* Known Blind Spots */}
      {activeAlgo && activeAlgo.known_weaknesses.length > 0 && (
        <section className="rounded-xl border border-[#78350F]/60 bg-[#78350F]/15 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#FCD34D]">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Mathematical Blind Spots ({activeAlgo.name})
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs leading-relaxed text-[#E2E8F0]">
            {activeAlgo.known_weaknesses.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};
