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
      for (const s of steps) map.set(s.position, s);
    }
    return map;
  }, [steps]);

  if (!digits) return null;

  return (
    <div className="space-y-1.5">
      {label && (
        <div className="flex items-center justify-between text-xs text-neutral-500">
          <span>{label}</span>
          <span className="font-mono tabular-nums">{digits.length} digits</span>
        </div>
      )}
      <div
        role={interactive ? "group" : undefined}
        aria-label={label || "Digits"}
        className="flex flex-wrap gap-1.5"
      >
        {digits.split("").map((ch, idx) => {
          const isLast = idx === digits.length - 1;
          const isSelected = selectedPositions.includes(idx);
          const isBlindSpot = blindSpotPositions.includes(idx);
          const step = stepByPos.get(idx);

          const classes = cn(
            "flex min-w-[2.35rem] flex-col items-center rounded-md border px-1.5 py-1.5 transition-colors select-none",
            interactive && "cursor-pointer hover:border-blue-500 hover:bg-blue-50/50",
            !isSelected && !isBlindSpot && "border-neutral-200 bg-white",
            highlightCheckDigit &&
              isLast &&
              !checkDigitInvalid &&
              !isSelected &&
              !isBlindSpot &&
              "border-emerald-300 bg-emerald-50/60",
            highlightCheckDigit &&
              isLast &&
              checkDigitInvalid &&
              !isSelected &&
              !isBlindSpot &&
              "border-rose-300 bg-rose-50/70",
            isSelected && "border-blue-600 bg-blue-50 ring-2 ring-blue-600/20",
            isBlindSpot && "border-rose-600 bg-rose-50 ring-2 ring-rose-600/20"
          );

          const Tag = interactive ? "button" : "div";

          return (
            <Tag
              key={`${idx}-${ch}`}
              type={interactive ? "button" : undefined}
              onClick={interactive && onSelectPosition ? () => onSelectPosition(idx) : undefined}
              aria-pressed={interactive ? isSelected : undefined}
              className={classes}
              title={step ? step.note : `Position ${idx}: ${ch}`}
            >
              <span className="font-mono text-[10px] tabular-nums text-neutral-400">{idx}</span>
              <span
                className={cn(
                  "font-mono text-base font-semibold leading-tight tabular-nums",
                  isBlindSpot
                    ? "text-rose-700"
                    : isSelected
                    ? "text-blue-700"
                    : highlightCheckDigit && isLast && checkDigitInvalid
                    ? "text-rose-700"
                    : highlightCheckDigit && isLast
                    ? "text-emerald-700"
                    : "text-neutral-900"
                )}
              >
                {ch}
              </span>
              {step ? (
                <span className="font-mono text-[10px] tabular-nums text-neutral-400">
                  ×{step.weight}
                </span>
              ) : highlightCheckDigit && isLast ? (
                <span className="text-[9px] font-medium uppercase text-emerald-700">CD</span>
              ) : null}
            </Tag>
          );
        })}
      </div>
    </div>
  );
};
