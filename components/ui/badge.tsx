import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tracking-wide transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-tb-navy text-white",
        yellow: "border-transparent bg-tb-yellow text-tb-navy",
        blue: "border-transparent bg-tb-blue text-white",
        orange: "border-transparent bg-tb-orange text-white",
        mint: "border-transparent bg-tb-mint text-tb-navy",
        coral: "border-transparent bg-tb-coral text-white",
        lavender: "border-transparent bg-tb-lavender text-white",
        outline: "border-border bg-white text-tb-navy",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
