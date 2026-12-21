import { useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, CreditCard, XCircle, Clock } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useServerFn } from "@tanstack/react-start";
import {
  initializePaystackPayment,
  verifyPaystackPayment,
} from "@/lib/paystack.functions";
import { loadPaystackScript, getPaystackPublicKey, isPaystackConfigured, nairaToKobo } from "@/lib/paystack";
import { PLANS, priceFor, formatNaira, type PlanId } from "@/lib/payments-config";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { paymentPhasePresentation, type PaymentPhase } from "@/lib/payment-phase";
import { SuccessCheck } from "@/components/micro-interactions";

interface Props {
  planId: PlanId;
  referralCode?: string;
  className?: string;
  size?: "sm" | "default" | "lg";
  onSuccess?: (reference: string) => void;
}

export function PaystackButton({ planId, referralCode, className, size = "default", onSuccess }: Props) {
  const { user } = useAuth();
  const init = useServerFn(initializePaystackPayment);
  const verify = useServerFn(verifyPaystackPayment);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<PaymentPhase>("idle");
  // Synchronous in-flight guard: a fast double-tap can land before React
  // re-renders the disabled button, so the guard cannot rely on state alone.
  const inFlightRef = useRef(false);

  const plan = PLANS[planId];
  const amountNaira = priceFor(planId, referralCode || null);
  const amountKobo = nairaToKobo(amountNaira);
  const presentation = paymentPhasePresentation(status);

  async function handlePay() {
    if (inFlightRef.current) return;
    if (!user) {
      toast.error("Please sign in to pay");
      return;
    }
    inFlightRef.current = true;
    setLoading(true);
    // Starting state lands on the tap itself, in parallel with the
    // server init and popup below — no animation or wait is added
    // before Paystack opens, so the popup keeps its direct gesture.
    setStatus("starting");
    const finish = () => {
      inFlightRef.current = false;
      setLoading(false);
    };
    // One terminal outcome per attempt: Paystack must never toast
    // "cancelled" after a success (or vice versa) if callbacks overlap.
    let settled = false;
    try {
      // Initialize server-side (secret stays on server)
      const initRes: any = await init({ data: { plan: planId, referralCode: referralCode || undefined } });

      // Mock mode: keys not configured
      if (initRes?.mock) {
        toast.info(
          `Test mode: ${formatNaira(amountNaira)} for ${plan.name} — add Paystack keys to go live. Ref: ${initRes.reference}`,
          { duration: 6000 },
        );
        setStatus("success");
        onSuccess?.(initRes.reference);
        finish();
        return;
      }

      // Live: open Paystack popup (v2 inline API)
      const pubKey = getPaystackPublicKey();
      if (!pubKey) {
        throw new Error("VITE_PAYSTACK_PUBLIC_KEY not set. Add it to .env (pk_test_… for test).");
      }
      const loaded = await loadPaystackScript();
      if (!loaded || !window.PaystackPop) throw new Error("Paystack script failed to load");

      const email = user.email || initRes.email || "";
      if (!email) throw new Error("Your account email is missing");

      const popup = new window.PaystackPop();
      popup.newTransaction({
        key: pubKey,
        email,
        amount: amountKobo,
        currency: "NGN",
        ref: initRes.reference,
        reference: initRes.reference,
        metadata: { plan: planId, user_id: user.id },
        onCancel: () => {
          if (settled) return;
          settled = true;
          setStatus("cancelled");
          finish();
          toast.info("Payment cancelled. Nothing was taken — you can try again when ready.");
        },
        onError: (err: any) => {
          if (settled) return;
          settled = true;
          setStatus("failed");
          finish();
          toast.error(err?.message || "Payment failed. Nothing was taken — please try again.");
        },
        onSuccess: async (res: any) => {
          settled = true;
          // Popup success is not payment success: show confirming
          // while the server verification call is actually in flight.
          setStatus("confirming");
          const reference = res.reference || initRes.reference;
          let v: any = null;
          let verifyError: any = null;
          try {
            v = await verify({ data: { reference } });
          } catch (e: any) {
            // Signal lost while confirming: verify is idempotent server-side
            // (same reference), so one quiet retry is safe and never re-charges.
            verifyError = e;
            await new Promise((r) => setTimeout(r, 1500));
            try {
              v = await verify({ data: { reference } });
              verifyError = null;
            } catch (e2: any) {
              verifyError = e2;
            }
          }
          try {
            if (v?.status === "success" || v?.mock) {
              setStatus("success");
              toast.success(
                v?.mock ? `Test payment confirmed — ${formatNaira(amountNaira)}` : `Payment confirmed — ${formatNaira(amountNaira)}`,
              );
              onSuccess?.(reference);
            } else if (verifyError) {
              // Money may have moved but confirmation did not arrive. Never
              // invite a second payment: the webhook activates the plan too.
              setStatus("uncertain");
              toast.error(
                `Your payment went through, but we could not confirm it yet because of a connection problem. Please do not pay again — your plan should appear shortly (refresh this page if it does not). Reference: ${reference}`,
                { duration: 10000 },
              );
            } else {
              setStatus("failed");
              toast.error(v?.message || "Payment could not be confirmed. If money left your account, contact support with your reference.");
            }
          } finally {
            finish();
          }
        },
      });

      // Handle popup immediately (common pattern)
      if (!isPaystackConfigured() && !pubKey) {
        throw new Error("Paystack public key not configured");
      }
    } catch (e: any) {
      const msg = e?.message || "";
      setStatus(/script|popup|blocked/i.test(msg) ? "blocked" : "failed");
      const isNetwork = e instanceof TypeError || /fetch|network|load failed/i.test(msg);
      toast.error(
        isNetwork
          ? "No connection right now — nothing was charged. Check your internet and try again."
          : msg || "Payment failed. Nothing was taken — please try again.",
      );
      finish();
    }
  }

  return (
    <div className={cn("inline-flex flex-col gap-2", className)}>
      <Button
        onClick={handlePay}
        disabled={loading || status === "success" || status === "uncertain"}
        size={size}
        className={cn(
          "group relative overflow-hidden transition-all duration-200",
          "hover:-translate-y-0.5 hover:shadow-lg hover:shadow-primary/20",
          "active:scale-[0.97] active:translate-y-0",
          status === "success" && "bg-emerald-600 hover:bg-emerald-600",
        )}
      >
        {/* shine sweep */}
        <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full" />
        {status === "starting" ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Starting payment…
          </>
        ) : status === "confirming" ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Confirming your payment…
          </>
        ) : loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Processing…
          </>
        ) : status === "success" ? (
          <>
            <SuccessCheck className="h-5 w-5" />
            Paid ✓
          </>
        ) : status === "uncertain" ? (
          <>
            <Clock className="h-4 w-4" />
            Payment sent — confirming, please don’t pay again
          </>
        ) : status === "failed" || status === "cancelled" || status === "blocked" ? (
          <>
            <XCircle className="h-4 w-4" />
            Try again — {formatNaira(amountNaira)}
          </>
        ) : (
          <>
            <CreditCard className="h-4 w-4 transition-transform group-hover:scale-110" />
            Pay {formatNaira(amountNaira)} with Paystack
          </>
        )}
      </Button>
      {status !== "idle" && (
        <p role="status" aria-live={presentation.ariaLive} className="text-center text-xs text-muted-foreground">
          {presentation.detail}
        </p>
      )}
      <p className="text-center text-[11px] text-muted-foreground">
        Naira · Bank transfer, card & USSD · Secured by Paystack
      </p>
    </div>
  );
}
