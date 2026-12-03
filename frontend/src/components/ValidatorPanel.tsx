import { useState } from "react";
import { CheckCircle2, ShieldAlert, XCircle } from "lucide-react";
import { api, AlgorithmInfo, ValidateResponse } from "@/api/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Select } from "@/components/ui/input";
import { StepTraceTable } from "@/components/StepTraceTable";

interface ValidatorPanelProps {
  algorithms: AlgorithmInfo[];
}

const QUICK_VECTORS = [
  { label: "Luhn 79927398713 (valid)", algorithm: "luhn", number: "79927398713" },
  { label: "Luhn 4111...1112 (invalid)", algorithm: "luhn", number: "4111111111111112" },
  { label: "EAN-13 4006381333931 (valid)", algorithm: "ean13", number: "4006381333931" },
  { label: "EAN-13 0012345678905 (leading 0)", algorithm: "ean13", number: "0012345678905" },
];

export function ValidatorPanel({ algorithms }: ValidatorPanelProps) {
  const [algorithm, setAlgorithm] = useState<string>(algorithms[0]?.key || "luhn");
  const [number, setNumber] = useState<string>("79927398713");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ValidateResponse | null>(null);

  const selectedAlgo = algorithms.find((a) => a.key === algorithm) || algorithms[0];

  const handleValidate = async (algoKey = algorithm, candidate = number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.validate(algoKey, candidate);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Validation request failed");
      setResult(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Number Validator</CardTitle>
        <CardDescription>
          Validates identifiers strictly via the backend API (preserving leading zeros and distinguishing length vs check-digit failures).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-[200px_1fr_auto]">
          <Select
            aria-label="Validation algorithm"
            value={selectedAlgo?.key || algorithm}
            onChange={(e) => setAlgorithm(e.target.value)}
          >
            {algorithms.map((a) => (
              <option key={a.key} value={a.key}>
                {a.name}
              </option>
            ))}
          </Select>
          <Input
            aria-label="Number to validate"
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder="Enter digit string (e.g. 79927398713)"
            className="font-mono"
          />
          <Button onClick={() => handleValidate()} disabled={loading}>
            {loading ? "Validating..." : "Validate"}
          </Button>
        </div>

        <div className="flex flex-wrap gap-2">
          {QUICK_VECTORS.map((v) => (
            <button
              key={v.label}
              type="button"
              onClick={() => {
                setAlgorithm(v.algorithm);
                setNumber(v.number);
                void handleValidate(v.algorithm, v.number);
              }}
              className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-600 hover:bg-slate-100"
            >
              {v.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {result.is_valid ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                ) : (
                  <XCircle className="h-5 w-5 text-rose-600" />
                )}
                <Badge variant={result.is_valid ? "success" : "destructive"}>
                  {result.is_valid ? "VALID" : "INVALID"}
                </Badge>
                {result.detected_by && (
                  <Badge variant="warning">detected_by: {result.detected_by}</Badge>
                )}
              </div>
              <div className="text-xs text-slate-500">
                Length: <span className="font-mono font-medium text-slate-800">{result.length}</span>
                {result.expected_check_digit !== null && (
                  <>
                    {" · "}Expected check digit:{" "}
                    <span className="font-mono font-semibold text-slate-800">
                      {result.expected_check_digit}
                    </span>
                  </>
                )}
              </div>
            </div>
            <p className="text-sm text-slate-700">{result.explanation}</p>
            <StepTraceTable steps={result.steps} title="Verification Trace" />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
