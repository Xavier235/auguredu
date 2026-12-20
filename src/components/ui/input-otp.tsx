import * as React from "react";
import { OTPInput, OTPInputContext } from "input-otp";
import { Minus } from "lucide-react";

import { cn } from "@/lib/utils";

const InputOTP = React.forwardRef<
  React.ElementRef<typeof OTPInput>,
  React.ComponentPropsWithoutRef<typeof OTPInput>
>(({ className, containerClassName, ...props }, ref) => (
  <OTPInput
    ref={ref}
    containerClassName={cn(
      "flex items-center gap-2 has-[:disabled]:opacity-50",
      containerClassName,
    )}
    className={cn("disabled:cursor-not-allowed", className)}
    {...props}
  />
));
InputOTP.displayName = "InputOTP";

const InputOTPGroup = React.forwardRef<
  React.ElementRef<"div">,
  React.ComponentPropsWithoutRef<"div">
>(({ className, ...props }, ref) => (
  <div ref={ref} className={cn("flex items-center gap-2", className)} {...props} />
));
InputOTPGroup.displayName = "InputOTPGroup";

const InputOTPSlot = React.forwardRef<
  React.ElementRef<"div">,
  React.ComponentPropsWithoutRef<"div"> & { index: number }
>(({ index, className, ...props }, ref) => {
  const inputOTPContext = React.useContext(OTPInputContext);
  const { char, hasFakeCaret, isActive } = inputOTPContext.slots[index];

  return (
    <div
      ref={ref}
      data-augur-otp-slot="true"
      className={cn(
        "relative flex h-11 w-9 items-center justify-center rounded-xl sm:w-11 border border-input bg-card text-base font-semibold shadow-sm transition-[border-color,box-shadow,background-color] duration-150",
        char && "border-primary/60 bg-primary/5",
        isActive && "z-10 border-primary ring-2 ring-ring/70",
        className,
      )}
      {...props}
    >
      {char ? <span key={char} className="augur-otp-pop">{char}</span> : char}
      {hasFakeCaret && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="h-4 w-px animate-caret-blink bg-foreground duration-1000" />
        </div>
      )}
    </div>
  );
});
InputOTPSlot.displayName = "InputOTPSlot";

const InputOTPSeparator = React.forwardRef<
  React.ElementRef<"div">,
  React.ComponentPropsWithoutRef<"div">
>(({ ...props }, ref) => (
  <div ref={ref} role="separator" {...props}>
    <Minus className="h-4 w-4 text-muted-foreground" />
  </div>
));
InputOTPSeparator.displayName = "InputOTPSeparator";

/**
 * Shared wrong-code feedback for code-entry screens: tiles turn red
 * (.augur-otp-error on a wrapper) and the wrapper shakes once
 * (.augur-shake). Typing again clears the red. Timers are cleaned up
 * on unmount. Both animations are still under prefers-reduced-motion.
 */
export function useCodeEntryFeedback() {
  const [error, setError] = React.useState(false);
  const [shaking, setShaking] = React.useState(false);
  const timer = React.useRef<number | null>(null);
  React.useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );
  const trigger = React.useCallback(() => {
    setError(true);
    setShaking(true);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setShaking(false), 520);
  }, []);
  const clear = React.useCallback(() => setError(false), []);
  const reset = React.useCallback(() => {
    setError(false);
    setShaking(false);
  }, []);
  return { error, shaking, trigger, clear, reset };
}

export { InputOTP, InputOTPGroup, InputOTPSlot, InputOTPSeparator };
