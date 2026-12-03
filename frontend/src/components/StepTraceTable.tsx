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
  title = "Step-by-Step Arithmetic Trace",
}) => {
  if (!steps.length) return null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {title}
        </h4>
        <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-600">
          {totalSum !== null && (
            <span>
              Total Sum: <strong className="text-slate-900">{totalSum}</strong>
            </span>
          )}
          {remainder !== null && remainder !== undefined && (
            <span>
              Mod 10 Remainder:{" "}
              <strong className={remainder === 0 ? "text-emerald-700" : "text-rose-700"}>
                {remainder}
              </strong>
            </span>
          )}
        </div>
      </div>

      <div className="max-h-72 overflow-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-3 py-2">Pos</th>
              <th className="px-3 py-2">Digit</th>
              <th className="px-3 py-2">Weight</th>
              <th className="px-3 py-2">Raw</th>
              <th className="px-3 py-2">Adjusted</th>
              <th className="px-3 py-2">Running</th>
              <th className="px-3 py-2">Operation Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
            {steps.map((s) => (
              <tr key={`${s.position}-${s.running_total}`} className="hover:bg-slate-50/80">
                <td className="px-3 py-1.5 text-slate-500">{s.position}</td>
                <td className="px-3 py-1.5 font-semibold text-slate-900">{s.digit}</td>
                <td className="px-3 py-1.5 text-slate-600">×{s.weight}</td>
                <td className="px-3 py-1.5 text-slate-600">{s.raw_product}</td>
                <td className="px-3 py-1.5 font-semibold text-blue-700">{s.adjusted_value}</td>
                <td className="px-3 py-1.5 text-slate-800">{s.running_total}</td>
                <td className="px-3 py-1.5 font-sans text-slate-600">{s.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
