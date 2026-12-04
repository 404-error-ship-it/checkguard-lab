import React from "react";
import { CalculationStep } from "@/api/client";

interface StepTraceTableProps {
  steps: CalculationStep[];
  totalSum?: number | null;
  remainder?: number | null;
  title?: string;
}

export const StepTraceTable: React.FC<StepTraceTableProps> = ({
  steps,
  totalSum = null,
  remainder,
}) => {
  if (!steps.length) return null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
        <span>Step-by-step calculation</span>
        <div className="flex gap-4 font-mono tabular-nums">
          {totalSum !== null && (
            <span>
              Sum: <strong className="text-neutral-900">{totalSum}</strong>
            </span>
          )}
          {remainder !== null && remainder !== undefined && (
            <span>
              Mod 10:{" "}
              <strong className={remainder === 0 ? "text-emerald-700" : "text-rose-700"}>
                {remainder}
              </strong>
            </span>
          )}
        </div>
      </div>

      <div className="max-h-64 overflow-auto rounded-lg border border-neutral-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 border-b border-neutral-200 bg-neutral-50 text-[11px] font-medium text-neutral-500">
            <tr>
              <th className="px-3 py-2">Pos</th>
              <th className="px-3 py-2 text-right">Digit</th>
              <th className="px-3 py-2 text-right">Weight</th>
              <th className="px-3 py-2 text-right">Folded</th>
              <th className="px-3 py-2 text-right">Total</th>
              <th className="px-3 py-2">Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100 font-mono tabular-nums">
            {steps.map((s) => (
              <tr key={`${s.position}-${s.running_total}`}>
                <td className="px-3 py-1.5 text-neutral-400">{s.position}</td>
                <td className="px-3 py-1.5 text-right font-semibold text-neutral-900">{s.digit}</td>
                <td className="px-3 py-1.5 text-right text-neutral-500">×{s.weight}</td>
                <td className="px-3 py-1.5 text-right text-blue-700">{s.adjusted_value}</td>
                <td className="px-3 py-1.5 text-right text-neutral-800">{s.running_total}</td>
                <td className="px-3 py-1.5 font-sans text-neutral-600">{s.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
