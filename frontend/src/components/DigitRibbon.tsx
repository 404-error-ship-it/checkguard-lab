import React from "react";
import { CalculationStep } from "@/api/client";
import { cn } from "@/lib/utils";

interface DigitRibbonProps {
  digits: string;
  steps?: CalculationStep[];
  selectedPositions?: number[];
  blindSpotPositions?: number[];
  checkDigitInvalid?: boolean;
  highlightCheckDigit?: boolean;
  interactive?: boolean;
  onSelectPosition?: (index: number) => void;
  label?: string;
}

export const DigitRibbon: React.FC<DigitRibbonProps> = ({
  digits,
  steps,
  selectedPositions = [],
  blindSpotPositions = [],
  checkDigitInvalid = false,
  highlightCheckDigit = true,
  interactive = false,
  onSelectPosition,
  label,
}) => {
  const stepByPos = React.useMemo(() => {
    const map = new Map<number, CalculationStep>();
    if (steps) {
      for (const s of steps) {
        map.set(s.position, s);
      }
    }
    return map;
  }, [steps]);

  if (!digits) return null;

  return (
    <div className="space-y-2">
      {label && (
        <div className="flex items-center justify-between text-xs font-medium text-slate-500">
          <span>{label}</span>
          <span className="font-mono tabular-nums">{digits.length} digits</span>
        </div>
      )}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
        {digits.split("").map((ch, idx) => {
          const isLast = idx === digits.length - 1;
          const isSelected = selectedPositions.includes(idx);
          const isBlindSpot = blindSpotPositions.includes(idx);
          const step = stepByPos.get(idx);

          const tileClasses = cn(
            "group relative flex min-w-[2.5rem] flex-col items-center rounded-lg border px-1.5 py-1.5 transition-all select-none",
            interactive && "cursor-pointer hover:border-blue-400 hover:bg-blue-50/60",
            !isSelected && !isBlindSpot && "border-slate-200 bg-white",
            highlightCheckDigit &&
              isLast &&
              !checkDigitInvalid &&
              !isSelected &&
              !isBlindSpot &&
              "border-emerald-300 bg-emerald-50/70",
            highlightCheckDigit &&
              isLast &&
              checkDigitInvalid &&
              !isSelected &&
              !isBlindSpot &&
              "border-rose-400 bg-rose-50",
            isSelected && "border-blue-500 bg-blue-50 ring-2 ring-blue-200",
            isBlindSpot && "border-rose-500 bg-rose-50 ring-2 ring-rose-200"
          );

          const Tag = interactive ? "button" : "div";

          return (
            <Tag
              key={`${idx}-${ch}`}
              type={interactive ? "button" : undefined}
              onClick={interactive && onSelectPosition ? () => onSelectPosition(idx) : undefined}
              className={tileClasses}
              title={step ? step.note : `Position ${idx}: digit ${ch}`}
            >
              <span className="text-[10px] font-mono tabular-nums text-slate-400">
                {idx}
              </span>
              <span
                className={cn(
                  "my-0.5 text-lg font-bold font-mono tabular-nums leading-none",
                  isBlindSpot
                    ? "text-rose-700"
                    : isSelected
                    ? "text-blue-700"
                    : highlightCheckDigit && isLast && checkDigitInvalid
                    ? "text-rose-700"
                    : highlightCheckDigit && isLast
                    ? "text-emerald-700"
                    : "text-slate-900"
                )}
              >
                {ch}
              </span>
              {step ? (
                <span className="text-[10px] font-mono tabular-nums text-slate-500">
                  ×{step.weight}→{step.adjusted_value}
                </span>
              ) : highlightCheckDigit && isLast ? (
                <span
                  className={cn(
                    "text-[9px] font-semibold uppercase tracking-wider",
                    checkDigitInvalid ? "text-rose-600" : "text-emerald-600"
                  )}
                >
                  CD
                </span>
              ) : (
                <span className="text-[10px] text-transparent">·</span>
              )}
            </Tag>
          );
        })}
      </div>
    </div>
  );
};
