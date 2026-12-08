import { useState } from "react";
import { toast } from "sonner";
import { Loader2, CreditCard, CheckCircle2, XCircle } from "lucide-react";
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
  const [status, setStatus] = useState<"idle" | "success" | "failed">("idle");

  const plan = PLANS[planId];
  const amountNaira = priceFor(planId, referralCode || null);
  const amountKobo = nairaToKobo(amountNaira);

  async function handlePay() {
    if (!user) {
      toast.error("Please sign in to pay");
      return;
    }
    setLoading(true);
    setStatus("idle");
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
          setLoading(false);
          toast.info("Payment cancelled");
        },
        onError: (err: any) => {
          setStatus("failed");
          toast.error(err?.message || "Payment failed");
          setLoading(false);
        },
        onSuccess: async (res: any) => {
          try {
            const v: any = await verify({ data: { reference: res.reference || initRes.reference } });
            if (v?.status === "success" || v?.mock) {
              setStatus("success");
              toast.success(
                v?.mock ? `Test payment confirmed — ${formatNaira(amountNaira)}` : `Payment confirmed — ${formatNaira(amountNaira)}`,
              );
              onSuccess?.(res.reference || initRes.reference);
            } else {
              setStatus("failed");
              toast.error(v?.message || "Payment verification failed");
            }
          } catch (e: any) {
            setStatus("failed");
            toast.error(e?.message || "Verification failed");
          } finally {
            setLoading(false);
          }
        },
      });

      // Handle popup immediately (common pattern)
      if (!isPaystackConfigured() && !pubKey) {
        throw new Error("Paystack public key not configured");
      }
    } catch (e: any) {
      setStatus("failed");
      toast.error(e?.message || "Payment failed");
      setLoading(false);
    }
  }

  return (
    <div className={cn("inline-flex flex-col gap-2", className)}>
      <Button
        onClick={handlePay}
        disabled={loading}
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
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Processing…
          </>
        ) : status === "success" ? (
          <>
            <CheckCircle2 className="h-4 w-4" />
            Paid ✓
          </>
        ) : status === "failed" ? (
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
      <p className="text-center text-[11px] text-muted-foreground">
        Naira · Bank transfer, card & USSD · Secured by Paystack
      </p>
    </div>
  );
}
