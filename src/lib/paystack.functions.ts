import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { PLANS, priceFor, makeReferenceCode, REFERRAL_DISCOUNT, type PlanId } from "@/lib/payments-config";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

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
          // Settles in the business Paystack account — no split to any subaccount.
          settles_to: "business_paystack_account",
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
 * On success, this activates the paid plan immediately: it records the
 * transaction in payment_requests, updates profiles.subscription_tier and
 * subscription_expires_at, and sends the user a payment notification.
 */
export const verifyPaystackPayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ reference: z.string().trim().min(5).max(64) }).parse(d))
  .handler(async ({ data, context }) => {
    const reference = data.reference.trim();
    const { userId } = context as unknown as { userId: string; supabase: any };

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

    const metadata = json.data.metadata ?? {};
    const planParse = planSchema.safeParse(metadata.plan);
    if (!planParse.success) {
      return {
        mock: false as const,
        status: "failed" as const,
        reference,
        message: "Payment verified, but it did not include a valid plan.",
        data: json.data ?? null,
      };
    }
    const planId = planParse.data as PlanId;
    const plan = PLANS[planId];

    if (metadata.user_id && String(metadata.user_id) !== userId) {
      return {
        mock: false as const,
        status: "failed" as const,
        reference,
        message: "Payment verified, but it does not belong to this account.",
        data: json.data ?? null,
      };
    }

    const amountKobo = Number(json.data.amount ?? 0);
    const expectedFullKobo = plan.priceNaira * 100;
    const expectedDiscountKobo = Math.round(plan.priceNaira * (1 - REFERRAL_DISCOUNT)) * 100;
    // Paystack adds its processing fee on top (e.g. ₦8,000 -> ₦8,223.36), so
    // accept paid >= expected and paid <= expected * 1.06 (6% fee margin).
    const FEE_MARGIN = 1.06;
    const isFullValid = amountKobo >= expectedFullKobo && amountKobo <= Math.round(expectedFullKobo * FEE_MARGIN);
    const isDiscountValid = amountKobo >= expectedDiscountKobo && amountKobo <= Math.round(expectedDiscountKobo * FEE_MARGIN);
    const currency = String(json.data.currency ?? "NGN").toUpperCase();
    if (
      !Number.isFinite(amountKobo) ||
      currency !== "NGN" ||
      (!isFullValid && !isDiscountValid)
    ) {
      return {
        mock: false as const,
        status: "failed" as const,
        reference,
        message: "Payment verified, but the paid amount does not match the selected plan.",
        data: json.data ?? null,
      };
    }

    const amountNaira = Math.round(amountKobo / 100);
    const tier = plan.tier;
    const expiresAt = new Date(
      Date.now() + (plan.period === "year" ? 365 : 30) * 24 * 60 * 60 * 1000,
    ).toISOString();

    try {
      const admin = supabaseAdmin as any;

      const { data: existingRows, error: existingError } = await admin
        .from("payment_requests")
        .select("*")
        .eq("reference_code", reference)
        .limit(2);
      if (existingError) throw new Error(existingError.message);

      const existing = (existingRows ?? [])[0] as any | undefined;
      if (existing && existing.user_id !== userId) {
        return {
          mock: false as const,
          status: "failed" as const,
          reference,
          message: "Payment verified, but it does not belong to this account.",
          data: json.data ?? null,
        };
      }
      if (existing?.status === "approved") {
        return {
          mock: false as const,
          status: "success" as const,
          reference,
          amount: json.data.amount,
          currency: json.data.currency,
          email: json.data.customer?.email,
          plan: json.data.metadata,
          plan_id: planId,
          tier,
          expires_at: expiresAt,
          activated: false,
          duplicate: true,
          message: "Payment already activated for this account.",
        };
      }

      let paymentRequest = existing;
      if (paymentRequest) {
        const { data: updated, error: updateError } = await admin
          .from("payment_requests")
          .update({
            status: "approved",
            amount_naira: amountNaira,
            plan: planId,
            note: "Paystack verify: payment confirmed",
            reviewed_at: new Date().toISOString(),
          })
          .eq("id", paymentRequest.id)
          .select()
          .single();
        if (updateError) throw new Error(updateError.message);
        paymentRequest = updated;
      } else {
        const { data: inserted, error: insertError } = await admin
          .from("payment_requests")
          .insert({
            user_id: userId,
            plan: planId,
            amount_naira: amountNaira,
            receipt_path: "paystack/webhook",
            reference_code: reference,
            sender_name: json.data.customer?.email ?? null,
            note: "Paystack verify: payment confirmed",
            status: "approved",
            reviewed_at: new Date().toISOString(),
          })
          .select()
          .single();
        if (insertError) throw new Error(insertError.message);
        paymentRequest = inserted;
      }

      const { error: profileError } = await admin
        .from("profiles")
        .update({ subscription_tier: tier, subscription_expires_at: expiresAt })
        .eq("id", userId);
      if (profileError) throw new Error(profileError.message);

      try {
        await admin.from("notifications").insert({
          user_id: userId,
          kind: "payment",
          title: "Premium activated",
          body: `Your Paystack payment for ${plan.name} was confirmed. Premium is now active.`,
          href: "/notes-market",
        });
      } catch (notificationError) {
        console.error("[paystack verify] notification insert failed", notificationError);
      }

      return {
        mock: false as const,
        status: "success" as const,
        reference,
        amount: json.data.amount,
        currency: json.data.currency,
        email: json.data.customer?.email,
        plan: json.data.metadata,
        plan_id: planId,
        tier,
        expires_at: expiresAt,
        activated: true,
        duplicate: false,
        payment_request_id: paymentRequest?.id ?? null,
        message: "Payment verified and premium activated.",
      };
    } catch (activationError) {
      console.error("[paystack verify] activation failed", activationError);
      return {
        mock: false as const,
        status: "success" as const,
        reference,
        amount: json.data.amount,
        currency: json.data.currency,
        email: json.data.customer?.email,
        plan: json.data.metadata,
        plan_id: planId,
        tier,
        expires_at: expiresAt,
        activated: false,
        duplicate: false,
        message: "Payment verified, but premium activation could not be completed. Please contact support with this reference.",
      };
    }
  });


const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function fetchVerifiedTransaction(reference: string) {
  const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
    headers: { Authorization: `Bearer ${getSecretKey()}` },
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok || !json.status || json.data?.status !== "success") {
    return { ok: false as const, message: json.message || "Verification failed", data: json.data ?? null };
  }
  return { ok: true as const, message: "", data: json.data };
}

function amountWithinFeeMargin(amountKobo: number, expectedKobo: number): boolean {
  return Number.isFinite(amountKobo) && amountKobo >= expectedKobo && amountKobo <= Math.round(expectedKobo * 1.06);
}

/**
 * Verify a points-pack payment and credit points server-side.
 * The credit goes through the service-role-only credit_points_purchase RPC,
 * so the browser popup's onSuccess alone can no longer mint points.
 * When Paystack is not configured this returns mock test_mode and credits
 * nothing (the client keeps its device-local demo behaviour in that case).
 */
export const verifyPointsPurchasePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ reference: z.string().trim().min(5).max(64) }).parse(d))
  .handler(async ({ data, context }) => {
    const reference = data.reference.trim();
    const { userId } = context as unknown as { userId: string };

    if (!isConfigured()) {
      return { mock: true as const, status: "test_mode" as const, credited: false, duplicate: false, reference, points_balance: null as number | null, message: "Paystack not configured on the server — nothing was credited." };
    }

    const v = await fetchVerifiedTransaction(reference);
    if (!v.ok) {
      return { mock: false as const, status: "failed" as const, credited: false, duplicate: false, reference, points_balance: null as number | null, message: v.message };
    }
    const tx = v.data as any;
    const metadata = tx.metadata ?? {};
    const currency = String(tx.currency ?? "").toUpperCase();
    const points = Number(metadata.points);
    const amountKobo = Number(tx.amount ?? 0);
    if (
      currency !== "NGN" ||
      String(metadata.user_id ?? "") !== userId ||
      String(metadata.kind ?? "") !== "points_purchase" ||
      !Number.isInteger(points) || points < 1 || points > 1500 ||
      !amountWithinFeeMargin(amountKobo, points * 100)
    ) {
      return { mock: false as const, status: "failed" as const, credited: false, duplicate: false, reference, points_balance: null as number | null, message: "Payment verified, but it does not match this points purchase." };
    }

    try {
      const admin = supabaseAdmin as any;
      const { data: rows, error } = await admin.rpc("credit_points_purchase", {
        p_user_id: userId, p_points: points, p_amount_naira: points, p_reference: reference,
      });
      if (error) throw new Error(error.message);
      const row = Array.isArray(rows) ? rows[0] : rows;
      const already = !!row?.already_credited;
      return {
        mock: false as const,
        status: "success" as const,
        credited: !already,
        duplicate: already,
        reference,
        points_balance: row?.points_balance != null ? Number(row.points_balance) : null,
        message: already ? "Points were already credited for this payment." : "Points credited to your wallet.",
      };
    } catch (e) {
      console.error("[points purchase verify] credit failed", e);
      return { mock: false as const, status: "failed" as const, credited: false, duplicate: false, reference, points_balance: null as number | null, message: "Payment verified, but the points could not be credited. Please contact support with this reference." };
    }
  });

/**
 * Verify a cash note purchase and credit the seller server-side.
 * Price and seller are read from the listing row; the credit goes through
 * the service-role-only credit_verified_note_sale RPC. A listing that only
 * exists on this device (no database row) returns local_only so the client
 * can still unlock it locally without any wallet credit.
 */
export const verifyNotePurchasePayment = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ reference: z.string().trim().min(5).max(64), listingId: z.string().trim().min(1).max(128) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    const reference = data.reference.trim();
    const listingId = data.listingId.trim();
    const { userId } = context as unknown as { userId: string };

    if (!isConfigured()) {
      return { mock: true as const, status: "test_mode" as const, credited: false, duplicate: false, local_only: false, reference, message: "Paystack not configured on the server — nothing was credited." };
    }
    const v = await fetchVerifiedTransaction(reference);
    if (!v.ok) {
      return { mock: false as const, status: "failed" as const, credited: false, duplicate: false, local_only: false, reference, message: v.message };
    }
    const tx = v.data as any;
    const metadata = tx.metadata ?? {};
    const currency = String(tx.currency ?? "").toUpperCase();
    const amountKobo = Number(tx.amount ?? 0);
    if (
      currency !== "NGN" ||
      String(metadata.user_id ?? "") !== userId ||
      String(metadata.listing ?? "") !== listingId
    ) {
      return { mock: false as const, status: "failed" as const, credited: false, duplicate: false, local_only: false, reference, message: "Payment verified, but it does not match this note purchase." };
    }

    if (!UUID_RE.test(listingId)) {
      return { mock: false as const, status: "local_only" as const, credited: false, duplicate: false, local_only: true, reference, message: "This note only exists on this device, so there is no seller wallet to credit." };
    }

    try {
      const admin = supabaseAdmin as any;
      const { data: listing, error: listingError } = await admin
        .from("notes_market_listings")
        .select("id, price_naira, seller_id")
        .eq("id", listingId)
        .maybeSingle();
      if (listingError) throw new Error(listingError.message);
      const price = Number(listing?.price_naira ?? 0);
      if (!listing || price <= 0) {
        return { mock: false as const, status: "local_only" as const, credited: false, duplicate: false, local_only: true, reference, message: "This note has no paid seller listing on the server, so no wallet credit was made." };
      }
      if (listing.seller_id && String(listing.seller_id) === userId) {
        return { mock: false as const, status: "failed" as const, credited: false, duplicate: false, local_only: false, reference, message: "Payment verified, but you cannot buy your own note." };
      }
      if (!amountWithinFeeMargin(amountKobo, price * 100)) {
        return { mock: false as const, status: "failed" as const, credited: false, duplicate: false, local_only: false, reference, message: "Payment verified, but the paid amount does not match this note's price." };
      }

      const { data: rows, error } = await admin.rpc("credit_verified_note_sale", {
        p_buyer_id: userId, p_listing_id: listingId, p_amount_naira: price, p_reference: reference,
      });
      if (error) throw new Error(error.message);
      const row = Array.isArray(rows) ? rows[0] : rows;
      if (String(row?.status ?? "") === "blocked") {
        return { mock: false as const, status: "failed" as const, credited: false, duplicate: false, local_only: false, reference, message: "Payment verified, but the purchase could not be recorded. Please contact support with this reference." };
      }
      const already = !!row?.already_credited;
      return {
        mock: false as const,
        status: "success" as const,
        credited: !already,
        duplicate: already,
        local_only: false,
        reference,
        message: already ? "This purchase was already recorded." : "Payment verified — the seller has been credited.",
      };
    } catch (e) {
      console.error("[note purchase verify] credit failed", e);
      return { mock: false as const, status: "failed" as const, credited: false, duplicate: false, local_only: false, reference, message: "Payment verified, but the purchase could not be recorded. Please contact support with this reference." };
    }
  });

/**
 * Webhook stub — implement in a route handler with signature verification.
 * Signature: x-paystack-signature = HMAC-SHA512(raw_body, PAYSTACK_WEBHOOK_SECRET)
 * Verify before trusting payload. See src/routes/api/paystack/webhook.ts
 */
export const PAYSTACK_WEBHOOK_NOTE =
  "Implement webhook at /api/paystack/webhook with HMAC-SHA512 verification using PAYSTACK_WEBHOOK_SECRET.";
