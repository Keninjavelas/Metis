import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-all focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98]",
  {
    variants: {
      variant: {
        default: "bg-[#2563eb] text-white shadow-sm hover:bg-[#1d4ed8] hover:shadow-md",
        destructive: "bg-red-500 text-white hover:bg-red-600",
        outline: "border border-border/60 bg-transparent hover:bg-secondary/5 hover:border-border text-foreground",
        secondary: "bg-secondary/10 text-secondary-foreground hover:bg-secondary/20",
        ghost: "hover:bg-secondary/10 text-secondary hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        glass: "bg-white/[0.03] border border-white/[0.08] backdrop-blur-sm text-foreground hover:bg-white/[0.08] transition-all",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        xl: "h-12 rounded-lg px-8 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    // Basic implementation since we didn't install radix slot
    // Fallback to button if asChild is not used
    const Comp = "button";
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
