import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-base font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 active:translate-y-px cursor-pointer select-none [&_svg]:pointer-events-none [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-tb-blue text-white shadow-sm hover:bg-[#2566e0]",
        secondary:
          "bg-tb-yellow text-tb-navy shadow-sm hover:bg-[#f4c622]",
        accent:
          "bg-tb-orange text-white shadow-sm hover:bg-[#f07621]",
        success:
          "bg-tb-mint text-tb-navy shadow-sm hover:bg-[#53c994]",
        destructive:
          "bg-tb-coral text-white shadow-sm hover:bg-[#f25555]",
        outline:
          "border-2 border-border bg-white text-tb-navy hover:bg-muted",
        ghost:
          "text-tb-navy hover:bg-muted",
      },
      size: {
        default: "h-12 px-5 py-2.5",
        sm: "h-10 rounded-lg px-3.5 text-sm",
        lg: "h-14 rounded-2xl px-7 text-lg",
        icon: "size-12",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => {
    return (
      <button
        ref={ref}
        type={type}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
