import React from "react";
import { CalculationStep } from "@/api/client";
import { cn } from "@/lib/utils";

interface DigitRibbonProps {
  digits: string;
  steps?: CalculationStep[];
  selectedPositions?: number[];
  blindSpotPositions?: number[];
  highlightedPosition?: number | null;
  onHoverPosition?: (index: number | null) => void;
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
  highlightedPosition = null,
  onHoverPosition,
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
        <div className="flex items-center justify-between text-xs text-[#94A3B8]">
          <span className="font-medium text-[#CBD5E1]">{label}</span>
          <span className="font-mono text-[11px] tabular-nums text-[#8B98AC]">
            {digits.length} digits
          </span>
        </div>
      )}
      <div
        role={interactive ? "group" : undefined}
        aria-label={label || "Digit positions"}
        className="flex flex-wrap gap-1.5 rounded-xl border border-[#1F2736] bg-[#090C11] p-3"
      >
        {digits.split("").map((ch, idx) => {
          const isLast = idx === digits.length - 1;
          const isSelected = selectedPositions.includes(idx);
          const isBlindSpot = blindSpotPositions.includes(idx);
          const isHovered = highlightedPosition === idx;
          const step = stepByPos.get(idx);

          const tileClasses = cn(
            "relative flex min-w-[2.75rem] flex-col items-center rounded-lg border px-1.5 py-2 transition-colors duration-150 select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#3B82F6]",
            interactive && "cursor-pointer hover:border-[#3B82F6] hover:bg-[#172554]/45",
            !isSelected && !isBlindSpot && !isHovered && "border-[#222B3B] bg-[#131926]",
            isHovered && !isSelected && !isBlindSpot && "border-[#3B82F6] bg-[#172554]/50",
            highlightCheckDigit &&
              isLast &&
              !checkDigitInvalid &&
              !isSelected &&
              !isBlindSpot &&
              "border-[#065F46] bg-[#064E3B]/35",
            highlightCheckDigit &&
              isLast &&
              checkDigitInvalid &&
              !isSelected &&
              !isBlindSpot &&
              "border-[#991B1B] bg-[#7F1D1D]/35",
            isSelected && "border-[#3B82F6] bg-[#1D4ED8]/25 ring-2 ring-[#3B82F6]/35",
            isBlindSpot && "border-[#EF4444] bg-[#7F1D1D]/40 ring-2 ring-[#EF4444]/30"
          );

          const Tag = interactive ? "button" : "div";

          return (
            <Tag
              key={`${idx}-${ch}`}
              type={interactive ? "button" : undefined}
              onClick={interactive && onSelectPosition ? () => onSelectPosition(idx) : undefined}
              onMouseEnter={() => onHoverPosition?.(idx)}
              onMouseLeave={() => onHoverPosition?.(null)}
              aria-pressed={interactive ? isSelected : undefined}
              aria-label={
                interactive
                  ? `Position ${idx}, digit ${ch}${isSelected ? ", selected" : ""}`
                  : undefined
              }
              className={tileClasses}
              title={step ? step.note : `Position ${idx}: digit ${ch}`}
            >
              <span className="font-mono text-[10px] tabular-nums text-[#8B98AC]">
                {String(idx).padStart(2, "0")}
              </span>
              <span
                className={cn(
                  "my-1 font-mono text-lg font-bold leading-none tabular-nums",
                  isBlindSpot
                    ? "text-[#FCA5A5]"
                    : isSelected
                    ? "text-[#93C5FD]"
                    : highlightCheckDigit && isLast && checkDigitInvalid
                    ? "text-[#FCA5A5]"
                    : highlightCheckDigit && isLast
                    ? "text-[#6EE7B7]"
                    : "text-[#F8FAFC]"
                )}
              >
                {ch}
              </span>
              {step ? (
                <span
                  className={cn(
                    "font-mono text-[10px] tabular-nums",
                    step.weight > 1 ? "text-[#93C5FD]" : "text-[#8B98AC]"
                  )}
                >
                  ×{step.weight}→{step.adjusted_value}
                </span>
              ) : highlightCheckDigit && isLast ? (
                <span
                  className={cn(
                    "text-[9px] font-semibold uppercase tracking-wider",
                    checkDigitInvalid ? "text-[#FCA5A5]" : "text-[#6EE7B7]"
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
