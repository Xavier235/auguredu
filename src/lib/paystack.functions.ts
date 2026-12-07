import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { PLANS, priceFor, makeReferenceCode, type PlanId } from "@/lib/payments-config";

const planSchema = z.enum(["lecturer_monthly", "lecturer_yearly", "pro_monthly", "pro_yearly"]);

function getSecretKey(): string {
  // Server-only: never prefix with VITE_
  return (process.env.PAYSTACK_SECRET_KEY || "").trim();
}

function isConfigured() {
  return getSecretKey().startsWith("sk_test_") || getSecretKey().startsWith("sk_live_");
}

/**
 * Initialize a Paystack transaction (server-side, secret stays on server).
 * Returns authorization_url + reference for the frontend popup/redirect.
 * If keys are missing (e.g. local dev without Paystack), returns a mock response
 * so the UI can still demo the flow.
 */
export const initializePaystackPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        plan: planSchema,
        referralCode: z.string().trim().max(40).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { userId } = context as unknown as { userId: string; supabase: any };
    const supabase = (context as any).supabase;

    // Get user email for Paystack
    let email = "";
    try {
      const { data: u } = await supabase.auth.getUser();
      email = u?.user?.email ?? "";
    } catch {
      // fallback to profile or empty — Paystack requires email
    }
    if (!email) {
      // Try to fetch from profiles if needed; if still empty, throw
      throw new Error("Could not determine your email for payment. Please re-login.");
    }

    const planId = data.plan as PlanId;
    const amountNaira = priceFor(planId, data.referralCode || null);
    const amountKobo = Math.round(amountNaira * 100);
    const reference = makeReferenceCode(userId);
    const plan = PLANS[planId];

    // Not configured: mock so frontend can show test-mode UI
    if (!isConfigured()) {
      return {
        mock: true as const,
        message:
          "Paystack keys not configured — running in test/mock mode. Add PAYSTACK_SECRET_KEY and VITE_PAYSTACK_PUBLIC_KEY to .env to go live.",
        reference,
        amountNaira,
        amountKobo,
        plan: plan.name,
        email,
      };
    }

    const res = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${getSecretKey()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        amount: amountKobo,
        currency: "NGN",
        ref: reference,
        metadata: {
          plan: planId,
          user_id: userId,
          amount_naira: amountNaira,
          medium: "auguredu_paystack",
        },
        callback_url:
          (process.env.PAYSTACK_CALLBACK_URL || "").trim() || undefined,
      }),
    });

    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.status) {
      throw new Error(json.message || "Paystack initialize failed");
    }

    return {
      mock: false as const,
      authorization_url: json.data.authorization_url as string,
      access_code: json.data.access_code as string | undefined,
      reference: json.data.reference as string,
      amountNaira,
      amountKobo,
      plan: plan.name,
      email,
    };
  });

/**
 * Verify a Paystack transaction after payment.
 * Stub for now: verifies with Paystack API and returns status.
 * Next step: update profiles.subscription_tier on success (requires DB migration).
 */
export const verifyPaystackPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ reference: z.string().trim().min(5).max(64) }).parse(d))
  .handler(async ({ data }) => {
    const reference = data.reference.trim();

    if (!isConfigured()) {
      return {
        mock: true as const,
        status: "test_mode" as const,
        reference,
        message:
          "Mock verification — Paystack not configured. Add your keys to verify real payments.",
      };
    }

    const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: {
        Authorization: `Bearer ${getSecretKey()}`,
      },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.status || json.data.status !== "success") {
      return {
        mock: false as const,
        status: "failed" as const,
        reference,
        message: json.message || "Verification failed",
        data: json.data ?? null,
      };
    }

    // TODO: On success, update user's subscription in Supabase.
    // Requires: profiles table subscription_tier + subscription_expires_at
    // Example (once columns exist):
    // await supabase.from("profiles").update({ subscription_tier: ..., subscription_expires_at: ... }).eq("id", userId)

    return {
      mock: false as const,
      status: "success" as const,
      reference,
      amount: json.data.amount,
      currency: json.data.currency,
      email: json.data.customer?.email,
      plan: json.data.metadata,
      message: "Payment verified",
    };
  });

/**
 * Webhook stub — implement in a route handler with signature verification.
 * Signature: x-paystack-signature = HMAC-SHA512(raw_body, PAYSTACK_WEBHOOK_SECRET)
 * Verify before trusting payload. See src/routes/api/paystack/webhook.ts
 */
export const PAYSTACK_WEBHOOK_NOTE =
  "Implement webhook at /api/paystack/webhook with HMAC-SHA512 verification using PAYSTACK_WEBHOOK_SECRET.";
