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
        <div className="flex items-center justify-between text-xs text-[#525860]">
          <span className="font-medium">{label}</span>
          <span className="font-mono text-[11px] tabular-nums text-[#757B84]">
            {digits.length} digits
          </span>
        </div>
      )}
      <div
        role={interactive ? "group" : undefined}
        aria-label={label || "Digit specimen positions"}
        className="flex flex-wrap gap-1 rounded-lg border border-[#DCDAD1] bg-[#EEEDE7] p-2.5"
      >
        {digits.split("").map((ch, idx) => {
          const isLast = idx === digits.length - 1;
          const isSelected = selectedPositions.includes(idx);
          const isBlindSpot = blindSpotPositions.includes(idx);
          const step = stepByPos.get(idx);

          const tileClasses = cn(
            "relative flex min-w-[2.6rem] flex-col items-center rounded-md border px-1.5 py-1.5 transition-colors duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]",
            interactive && "cursor-pointer hover:border-[#1D4ED8] hover:bg-[#EFF6FF]",
            !isSelected && !isBlindSpot && "border-[#DCDAD1] bg-white",
            highlightCheckDigit &&
              isLast &&
              !checkDigitInvalid &&
              !isSelected &&
              !isBlindSpot &&
              "border-[#5EEAD4] bg-[#F0FDFA]",
            highlightCheckDigit &&
              isLast &&
              checkDigitInvalid &&
              !isSelected &&
              !isBlindSpot &&
              "border-[#FCA5A5] bg-[#FEF2F2]",
            isSelected && "border-[#1D4ED8] bg-[#EFF6FF] ring-2 ring-[#1D4ED8]/25",
            isBlindSpot && "border-[#B91C1C] bg-[#FEF2F2] ring-2 ring-[#B91C1C]/25"
          );

          const Tag = interactive ? "button" : "div";

          return (
            <Tag
              key={`${idx}-${ch}`}
              type={interactive ? "button" : undefined}
              onClick={interactive && onSelectPosition ? () => onSelectPosition(idx) : undefined}
              aria-pressed={interactive ? isSelected : undefined}
              aria-label={
                interactive
                  ? `Position ${idx}, digit ${ch}${isSelected ? ", selected" : ""}`
                  : undefined
              }
              className={tileClasses}
              title={step ? step.note : `Position ${idx}: digit ${ch}`}
            >
              <span className="font-mono text-[10px] tabular-nums text-[#757B84]">
                {String(idx).padStart(2, "0")}
              </span>
              <span
                className={cn(
                  "my-0.5 font-mono text-lg font-bold leading-none tabular-nums",
                  isBlindSpot
                    ? "text-[#B91C1C]"
                    : isSelected
                    ? "text-[#1D4ED8]"
                    : highlightCheckDigit && isLast && checkDigitInvalid
                    ? "text-[#B91C1C]"
                    : highlightCheckDigit && isLast
                    ? "text-[#0F766E]"
                    : "text-[#14171A]"
                )}
              >
                {ch}
              </span>
              {step ? (
                <span className="font-mono text-[10px] tabular-nums text-[#525860]">
                  ×{step.weight}→{step.adjusted_value}
                </span>
              ) : highlightCheckDigit && isLast ? (
                <span
                  className={cn(
                    "text-[9px] font-semibold uppercase tracking-wider",
                    checkDigitInvalid ? "text-[#B91C1C]" : "text-[#0F766E]"
                  )}
                >
                  CD
                </span>
              ) : (
                <span className="text-[10px] text-transparent" aria-hidden="true">
                  ·
                </span>
              )}
            </Tag>
          );
        })}
      </div>
    </div>
  );
};
