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
  title = "Arithmetic Step Ledger",
}) => {
  if (!steps.length) return null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-[#14171A]">{title}</h4>
        <div className="flex items-center gap-4 font-mono text-xs tabular-nums text-[#525860]">
          {totalSum !== null && (
            <span>
              Sum: <strong className="text-[#14171A]">{totalSum}</strong>
            </span>
          )}
          {remainder !== null && remainder !== undefined && (
            <span>
              Mod 10 Remainder:{" "}
              <strong className={remainder === 0 ? "text-[#0F766E]" : "text-[#B91C1C]"}>
                {remainder}
              </strong>
            </span>
          )}
        </div>
      </div>

      <div className="max-h-72 overflow-auto rounded-lg border border-[#DCDAD1] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 border-b border-[#DCDAD1] bg-[#F6F5F1] text-[11px] font-semibold text-[#525860]">
            <tr>
              <th className="px-3 py-2">Pos</th>
              <th className="px-3 py-2 text-right">Digit</th>
              <th className="px-3 py-2 text-right">Weight</th>
              <th className="px-3 py-2 text-right">Product</th>
              <th className="px-3 py-2 text-right">Folded</th>
              <th className="px-3 py-2 text-right">Running</th>
              <th className="px-3 py-2">Step Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECEAE3] font-mono tabular-nums">
            {steps.map((s) => (
              <tr key={`${s.position}-${s.running_total}`} className="hover:bg-[#F6F5F1]/70">
                <td className="px-3 py-1.5 text-[#757B84]">
                  {String(s.position).padStart(2, "0")}
                </td>
                <td className="px-3 py-1.5 text-right font-semibold text-[#14171A]">{s.digit}</td>
                <td className="px-3 py-1.5 text-right text-[#525860]">×{s.weight}</td>
                <td className="px-3 py-1.5 text-right text-[#525860]">{s.raw_product}</td>
                <td className="px-3 py-1.5 text-right font-semibold text-[#1D4ED8]">
                  {s.adjusted_value}
                </td>
                <td className="px-3 py-1.5 text-right text-[#14171A]">{s.running_total}</td>
                <td className="px-3 py-1.5 font-sans text-[#525860]">{s.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
