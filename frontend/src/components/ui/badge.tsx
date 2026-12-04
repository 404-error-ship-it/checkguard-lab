import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold tracking-tight transition-colors",
  {
    variants: {
      variant: {
        default: "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]",
        success: "border-[#99F6E4] bg-[#F0FDFA] text-[#0F766E]",
        destructive: "border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]",
        warning: "border-[#FDE68A] bg-[#FFFBEB] text-[#B45309]",
        outline: "border-[#DCDAD1] bg-[#F6F5F1] text-[#3D4249]",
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
