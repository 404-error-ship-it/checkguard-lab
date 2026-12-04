import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium tracking-tight transition-colors",
  {
    variants: {
      variant: {
        default: "border-[#1E3A8A] bg-[#172554]/60 text-[#93C5FD]",
        success: "border-[#065F46] bg-[#064E3B]/50 text-[#6EE7B7]",
        destructive: "border-[#7F1D1D] bg-[#7F1D1D]/35 text-[#FCA5A5]",
        warning: "border-[#78350F] bg-[#78350F]/35 text-[#FCD34D]",
        outline: "border-[#252E3F] bg-[#0D111A] text-[#CBD5E1]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}
