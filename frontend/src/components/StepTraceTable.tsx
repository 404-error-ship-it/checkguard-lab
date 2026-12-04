import React from "react";
import { CalculationStep } from "@/api/client";
import { cn } from "@/lib/utils";

interface StepTraceTableProps {
  steps: CalculationStep[];
  totalSum?: number | null;
  remainder?: number | null;
  highlightedPosition?: number | null;
  onHoverPosition?: (pos: number | null) => void;
  title?: string;
}

export const StepTraceTable: React.FC<StepTraceTableProps> = ({
  steps,
  totalSum = null,
  remainder,
  highlightedPosition = null,
  onHoverPosition,
  title = "Arithmetic Step Trace",
}) => {
  if (!steps.length) return null;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-semibold text-[#CBD5E1]">{title}</h4>
        <div className="flex items-center gap-4 font-mono text-xs tabular-nums text-[#94A3B8]">
          {totalSum !== null && (
            <span>
              Sum: <strong className="text-[#F1F5F9]">{totalSum}</strong>
            </span>
          )}
          {remainder !== null && remainder !== undefined && (
            <span>
              Mod 10 Remainder:{" "}
              <strong className={remainder === 0 ? "text-[#34D399]" : "text-[#F87171]"}>
                {remainder}
              </strong>
            </span>
          )}
        </div>
      </div>

      <div className="max-h-72 overflow-auto rounded-xl border border-[#1F2736] bg-[#090C11]">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 border-b border-[#1F2736] bg-[#111622] text-[11px] font-semibold text-[#94A3B8]">
            <tr>
              <th className="px-3 py-2">Pos</th>
              <th className="px-3 py-2 text-right">Digit</th>
              <th className="px-3 py-2 text-right">Weight</th>
              <th className="px-3 py-2 text-right">Product</th>
              <th className="px-3 py-2 text-right">Folded</th>
              <th className="px-3 py-2 text-right">Running</th>
              <th className="px-3 py-2">Calculation Note</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#181E2B] font-mono tabular-nums">
            {steps.map((s) => {
              const isHighlighted = highlightedPosition === s.position;
              return (
                <tr
                  key={`${s.position}-${s.running_total}`}
                  onMouseEnter={() => onHoverPosition?.(s.position)}
                  onMouseLeave={() => onHoverPosition?.(null)}
                  className={cn(
                    "transition-colors",
                    isHighlighted ? "bg-[#1D4ED8]/20" : "hover:bg-[#131926]"
                  )}
                >
                  <td className="px-3 py-1.5 text-[#8B98AC]">
                    {String(s.position).padStart(2, "0")}
                  </td>
                  <td className="px-3 py-1.5 text-right font-semibold text-[#F1F5F9]">{s.digit}</td>
                  <td className="px-3 py-1.5 text-right text-[#94A3B8]">×{s.weight}</td>
                  <td className="px-3 py-1.5 text-right text-[#94A3B8]">{s.raw_product}</td>
                  <td className="px-3 py-1.5 text-right font-semibold text-[#60A5FA]">
                    {s.adjusted_value}
                  </td>
                  <td className="px-3 py-1.5 text-right text-[#F1F5F9]">{s.running_total}</td>
                  <td className="px-3 py-1.5 font-sans text-[#94A3B8]">{s.note}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
