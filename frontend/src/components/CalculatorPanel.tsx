import { useState } from "react";
import { Calculator } from "lucide-react";
import { api, AlgorithmInfo, CheckDigitResponse } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { StepTraceTable } from "@/components/StepTraceTable";

interface CalculatorPanelProps {
  algorithms: AlgorithmInfo[];
}

export function CalculatorPanel({ algorithms }: CalculatorPanelProps) {
  const [algorithm, setAlgorithm] = useState<string>(algorithms[0]?.key || "luhn");
  const [payload, setPayload] = useState<string>("7992739871");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CheckDigitResponse | null>(null);

  const selectedAlgo = algorithms.find((a) => a.key === algorithm) || algorithms[0];

  const handleCalculate = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.computeCheckDigit(selectedAlgo?.key || algorithm, payload);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Calculation failed");
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Calculator className="h-4 w-4 text-blue-600" />
          Check-Digit Calculator
        </CardTitle>
        <CardDescription>
          Computes the trailing check digit from a numeric payload with full step-by-step arithmetic explanation.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[200px_1fr_auto]">
          <Select
            aria-label="Calculator algorithm"
            value={selectedAlgo?.key || algorithm}
            onChange={(e) => {
              const next = e.target.value;
              setAlgorithm(next);
              setPayload(next === "ean13" ? "400638133393" : "7992739871");
            }}
          >
            {algorithms.map((a) => (
              <option key={a.key} value={a.key}>
                {a.name}
              </option>
            ))}
          </Select>
          <Input
            aria-label="Payload digits without check digit"
            value={payload}
            onChange={(e) => setPayload(e.target.value)}
            placeholder="Payload without check digit"
            className="font-mono"
          />
          <Button onClick={handleCalculate} disabled={loading}>
            {loading ? "Computing..." : "Compute Check Digit"}
          </Button>
        </div>

        {error && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant="default">Check Digit: {result.check_digit}</Badge>
              <span className="text-sm text-slate-700">
                Complete Identifier:{" "}
                <span className="rounded bg-white px-2 py-0.5 font-mono font-semibold text-slate-900 border border-slate-200">
                  {result.complete_number}
                </span>
              </span>
            </div>
            <p className="text-sm text-slate-700">{result.explanation}</p>
            <StepTraceTable steps={result.steps} title="Payload Weighting Steps" />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
