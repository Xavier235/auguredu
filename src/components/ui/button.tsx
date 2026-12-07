import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group relative inline-flex items-center justify-center gap-2 whitespace-nowrap overflow-hidden rounded-full text-sm font-semibold cursor-pointer transition-all duration-250 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#050510] hover:-translate-y-[2px] active:scale-[0.96] active:translate-y-0 disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "btn-futur btn-shine text-white shadow-[0_10px_36px_-10px_rgba(34,211,238,0.7)] hover:shadow-[0_14px_44px_-8px_rgba(34,211,238,0.85),0_0_28px_-4px_rgba(139,92,246,0.5)]",
        destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        outline:
          "border border-cyan-300/25 bg-white/[0.04] backdrop-blur text-white/90 shadow-sm hover:border-cyan-300/50 hover:bg-cyan-400/10 hover:text-white hover:shadow-[0_0_20px_-4px_rgba(34,211,238,0.5)]",
        secondary: "bg-white/[0.06] text-white/90 backdrop-blur border border-white/10 shadow-sm hover:bg-white/10 hover:border-cyan-300/30 hover:shadow-[0_0_20px_-4px_rgba(139,92,246,0.4)]",
        ghost: "text-white/70 hover:bg-white/[0.06] hover:text-white hover:shadow-[0_0_16px_-4px_rgba(34,211,238,0.3)]",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2",
        sm: "h-8 rounded-md px-3 text-xs",
        lg: "h-10 rounded-md px-8",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
