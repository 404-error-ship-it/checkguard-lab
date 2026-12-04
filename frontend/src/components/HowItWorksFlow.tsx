import React from "react";
import { ArrowRight, Calculator, Divide, FoldHorizontal, ScanLine } from "lucide-react";
import { CalculationStep } from "@/api/client";

interface HowItWorksFlowProps {
  algorithmKey: string;
  mode: "validate" | "compute";
  steps: CalculationStep[];
  totalSum: number | null;
  remainder: number | null;
  checkDigit?: string | null;
}

export const HowItWorksFlow: React.FC<HowItWorksFlowProps> = ({
  algorithmKey,
  mode,
  steps,
  totalSum,
  remainder,
  checkDigit,
}) => {
  const isLuhn = algorithmKey === "luhn";
  const foldedCount = steps.filter((s) => s.raw_product > 9).length;

  const stages = isLuhn
    ? [
        {
          title: "1. Right-to-Left Scan",
          detail:
            mode === "validate"
              ? "Start from the rightmost check digit (×1) and walk leftward across the payload."
              : "Walk payload digits from right to left; the rightmost payload digit gets doubled.",
          icon: ScanLine,
          liveStat: `${steps.length} digits scanned`,
        },
        {
          title: "2. Double & Fold (> 9)",
          detail:
            "Every second position doubles (×2). If the product hits 10–18, subtract 9 (same as summing its two digits).",
          icon: FoldHorizontal,
          liveStat: `${foldedCount} digit${foldedCount === 1 ? "" : "s"} folded`,
        },
        {
          title: mode === "validate" ? "3. Sum & Mod 10" : "3. Solve Check Digit",
          detail:
            mode === "validate"
              ? "Total all folded contributions. Valid identifiers divide cleanly by 10 (remainder 0)."
              : "Pick (10 − (sum % 10)) % 10 so appending it makes the final sum a multiple of 10.",
          icon: mode === "validate" ? Divide : Calculator,
          liveStat:
            totalSum !== null
              ? mode === "validate"
                ? `${totalSum} % 10 = ${remainder ?? 0}`
                : `Check digit = ${checkDigit ?? "?"}`
              : "Ready",
        },
      ]
    : [
        {
          title: "1. Alternating 1× / 3× Weights",
          detail:
            "Multiply the 12 payload digits from left to right by alternating weights: 1 for even index, 3 for odd.",
          icon: ScanLine,
          liveStat: `${steps.length} weighted terms`,
        },
        {
          title: "2. Direct Accumulation",
          detail:
            mode === "validate"
              ? "Sum all 12 payload products plus the 13th check digit directly (no folding above 9)."
              : "Sum the 12 weighted products without digit folding.",
          icon: FoldHorizontal,
          liveStat: totalSum !== null ? `Running total: ${totalSum}` : "Linear sum",
        },
        {
          title: mode === "validate" ? "3. Mod 10 Verification" : "3. Compute 13th Digit",
          detail:
            mode === "validate"
              ? "Total weighted sum mod 10 must equal 0; length must be exactly 13 digits."
              : "Choose check digit = (10 − (sum % 10)) % 10 to complete the 13-digit barcode.",
          icon: mode === "validate" ? Divide : Calculator,
          liveStat:
            totalSum !== null
              ? mode === "validate"
                ? `${totalSum} % 10 = ${remainder ?? 0}`
                : `Check digit = ${checkDigit ?? "?"}`
              : "Ready",
        },
      ];

  return (
    <section
      aria-label="How the algorithm works"
      className="rounded-xl border border-[#222B3B] bg-[#111622] p-5"
    >
      <div className="mb-3.5">
        <h3 className="text-[15px] font-semibold tracking-[-0.015em] text-[#F1F5F9]">
          How {isLuhn ? "Luhn (Mod 10)" : "EAN-13 (1×/3× Weights)"} Works
        </h3>
        <p className="mt-0.5 text-xs text-[#94A3B8]">
          Step-by-step arithmetic applied to your active identifier.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {stages.map((item, idx) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="flex flex-col justify-between rounded-xl border border-[#1F2736] bg-[#0D111A] p-3.5"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[#252E3F] bg-[#141A27] text-[#60A5FA]">
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  {idx < stages.length - 1 && (
                    <ArrowRight className="hidden h-3.5 w-3.5 text-[#475569] md:block" />
                  )}
                </div>
                <div className="mt-2.5 text-[13px] font-semibold text-[#F1F5F9]">{item.title}</div>
                <p className="mt-1 text-xs leading-relaxed text-[#94A3B8]">{item.detail}</p>
              </div>
              <div className="mt-3 border-t border-[#1C2433] pt-2 font-mono text-[11px] tabular-nums text-[#60A5FA]">
                {item.liveStat}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
