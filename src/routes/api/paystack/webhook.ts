import { createFileRoute } from "@tanstack/react-router";
import { createHmac, timingSafeEqual } from "crypto";
import { PLANS, REFERRAL_DISCOUNT } from "@/lib/payments-config";

/**
 * Paystack webhook — /api/paystack/webhook
 *
 * Verification (Paystack docs, new signing mode):
 * - Header `Paystack-Signature: t=<unix seconds>,v1=whk_<keyid>:<128-char hex HMAC-SHA512>`
 * - HMAC-SHA512 of `t + "." + rawBody` with the WHOLE webhook signing
 *   secret (including the `whsec_` prefix) as key.
 * - Reject if |now - t| > 300s, or no v1 matches (401).
 * - Events may carry two v1 entries during secret rotation — check all.
 * - If the new header is present but doesn't match, reject (401) — never
 *   fall back in that case.
 * - Only when `Paystack-Signature` is absent/blank, fall back to the legacy
 *   `x-paystack-signature` (HMAC-SHA512 of raw body) for backward compat.
 * - Secret unset → log error + 500 (never accept blind).
 *
 * Env: PAYSTACK_WEBHOOK_SECRET (the whsec_ signing secret).
 * Register: https://www.auguredu.com.ng/api/paystack/webhook
 */
export const Route = createFileRoute("/api/paystack/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = (process.env.PAYSTACK_WEBHOOK_SECRET || "").trim();
        if (!secret) {
          console.error("[paystack webhook] PAYSTACK_WEBHOOK_SECRET unset");
          return new Response(JSON.stringify({ error: "webhook secret not configured" }), { status: 500, headers: { "Content-Type": "application/json" } });
        }

        // Read RAW body before JSON parsing.
        const raw = await request.text();
        const rawBytes = Buffer.from(raw, "utf8");

        let ok = false;
        const newHeader = request.headers.get("Paystack-Signature");
        const hasNewHeader = newHeader != null && newHeader.trim() !== "";

        if (hasNewHeader) {
          // Parse: split header on ","; take t and every v1;
          // split each v1 on its first ":" into key id + signature.
          const header = newHeader as string;
          const parts = header.split(",");
          let t = "";
          const v1Values: string[] = [];
          for (const part of parts) {
            const trimmed = part.trim();
            if (!trimmed) continue;
            const eq = trimmed.indexOf("=");
            if (eq === -1) continue;
            const k = trimmed.slice(0, eq).trim();
            const v = trimmed.slice(eq + 1).trim();
            if (k === "t") t = v;
            else if (k === "v1") v1Values.push(v);
          }

          if (t && v1Values.length > 0) {
            const nowSec = Math.floor(Date.now() / 1000);
            const tNum = Number(t);
            if (Number.isFinite(tNum) && Math.abs(nowSec - tNum) <= 300) {
              const expected = createHmac("sha512", secret).update(t + ".").update(rawBytes).digest();
              for (const v1 of v1Values) {
                const colon = v1.indexOf(":");
                const sigHex = colon === -1 ? v1 : v1.slice(colon + 1);
                if (!/^[0-9a-f]{128}$/.test(sigHex)) continue;
                let sigBuf: Buffer;
                try { sigBuf = Buffer.from(sigHex, "hex"); } catch { continue; }
                if (sigBuf.length !== expected.length) continue;
                try {
                  if (timingSafeEqual(sigBuf, expected)) { ok = true; break; }
                } catch { /* continue */ }
              }
            } else {
              console.warn("[paystack webhook] timestamp check failed");
            }
          } else {
            console.warn("[paystack webhook] malformed Paystack-Signature header");
          }

          if (!ok) {
            return new Response(JSON.stringify({ error: "invalid signature" }), { status: 401, headers: { "Content-Type": "application/json" } });
          }
        } else {
          // Backward compat: legacy x-paystack-signature
          const sig = request.headers.get("x-paystack-signature") || "";
          const expectedHex = createHmac("sha512", secret).update(rawBytes).digest("hex");
          try {
            ok = sig.length === expectedHex.length &&
              timingSafeEqual(Buffer.from(sig, "utf8"), Buffer.from(expectedHex, "utf8"));
          } catch { ok = false; }
          if (!ok) {
            return new Response(JSON.stringify({ error: "invalid signature" }), { status: 401, headers: { "Content-Type": "application/json" } });
          }
        }

        let payload: any = {};
        try { payload = JSON.parse(raw); } catch {
          return new Response(JSON.stringify({ error: "invalid json" }), { status: 400, headers: { "Content-Type": "application/json" } });
        }
        const event = payload.event ?? payload.data?.event ?? "unknown";
        try {
          if (event === "charge.success") {
            const data: any = payload.data || {};
            const ref: string = String(data.reference || "").trim();
            if (ref) {
              const meta = data.metadata || {};
              const planRaw: string = String(meta.plan || "").trim();
              const userIdMeta: string = String(meta.user_id || meta.userId || "").trim();
              const customerEmail: string | undefined = data.customer?.email ? String(data.customer.email) : undefined;
              const amountKobo: number = Number(data.amount ?? 0);
              const amountNaira = Math.round(amountKobo / 100);
              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
              const admin = supabaseAdmin as any;
              let { data: rows } = await admin.from("payment_requests").select("*").eq("reference_code", ref).limit(1);
              let row = rows?.[0];
              let userId: string | undefined = row?.user_id || userIdMeta || undefined;
              if (!userId && customerEmail) {
                try {
                  const { data: u } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
                  const found = u?.users?.find((x: any) => x.email?.toLowerCase() === customerEmail.toLowerCase());
                  userId = found?.id;
                } catch {}
              }
              // Amount/currency/user guards (mirror verifyPaystackPayment):
              // a signed webhook for the wrong amount, wrong currency, or a
              // different user's metadata must not activate premium.
              const currency = String(data.currency ?? "").toUpperCase();
              // Phase 2 wallet credits: points packs and cash note sales are
              // credited here (service role) after signature verification, so
              // popup onSuccess alone can never mint points or seller cash.
              const guardFailed = () =>
                new Response(JSON.stringify({ received: true, ignored: true, reason: "guard_failed" }), { status: 200, headers: { "Content-Type": "application/json" } });
              if (String(meta.kind || "").trim() === "points_purchase") {
                const pts = Number(meta.points);
                const amountOk = Number.isFinite(amountKobo) && Number.isInteger(pts) && pts >= 1 && pts <= 1500 &&
                  amountKobo >= pts * 100 && amountKobo <= Math.round(pts * 100 * 1.06);
                if (!userIdMeta || currency !== "NGN" || !amountOk) {
                  console.warn("[paystack webhook] points_purchase guard failed; not crediting", ref, { currency, amountKobo, points: meta.points, userIdMeta });
                  return guardFailed();
                }
                const { error: creditError } = await admin.rpc("credit_points_purchase", {
                  p_user_id: userIdMeta, p_points: pts, p_amount_naira: pts, p_reference: ref,
                });
                if (creditError) {
                  console.error("[paystack webhook] points credit failed", ref, creditError.message);
                  return new Response(JSON.stringify({ error: "points credit failed" }), { status: 500, headers: { "Content-Type": "application/json" } });
                }
                return new Response(JSON.stringify({ received: true }), { status: 200, headers: { "Content-Type": "application/json" } });
              }
              if (meta.listing) {
                const listingId = String(meta.listing).trim();
                const uuidOk = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(listingId);
                if (!userIdMeta || !uuidOk || currency !== "NGN") {
                  console.warn("[paystack webhook] note sale guard failed; not crediting", ref, { currency, userIdMeta, listingId });
                  return guardFailed();
                }
                const { data: listing } = await admin.from("notes_market_listings").select("id, price_naira, seller_id").eq("id", listingId).maybeSingle();
                const price = Number(listing?.price_naira ?? 0);
                const amountOk = price > 0 && Number.isFinite(amountKobo) &&
                  amountKobo >= price * 100 && amountKobo <= Math.round(price * 100 * 1.06);
                if (!listing || !amountOk || (listing.seller_id && String(listing.seller_id) === userIdMeta)) {
                  console.warn("[paystack webhook] note sale guard failed; not crediting", ref, { currency, userIdMeta, listingId, price, sellerId: listing?.seller_id, amountKobo });
                  return guardFailed();
                }
                const { data: creditData, error: creditError } = await admin.rpc("credit_verified_note_sale", {
                  p_buyer_id: userIdMeta, p_listing_id: listingId, p_amount_naira: price, p_reference: ref,
                });
                const creditStatus = Array.isArray(creditData) ? creditData[0]?.status : (creditData as any)?.status;
                if (creditError || creditStatus === "blocked") {
                  console.error("[paystack webhook] note sale credit failed", ref, creditError?.message || "credit blocked by purchase guard");
                  return new Response(JSON.stringify({ error: "note sale credit failed" }), { status: 500, headers: { "Content-Type": "application/json" } });
                }
                return new Response(JSON.stringify({ received: true }), { status: 200, headers: { "Content-Type": "application/json" } });
              }
              const planForGuard = String(row?.plan || planRaw || "").trim();
              const knownPlan = (PLANS as Record<string, { priceNaira: number } | undefined>)[planForGuard];
              if (knownPlan) {
                const expectedFullKobo = knownPlan.priceNaira * 100;
                const expectedDiscountKobo = Math.round(knownPlan.priceNaira * (1 - REFERRAL_DISCOUNT)) * 100;
                const amountOk =
                  Number.isFinite(amountKobo) &&
                  ((amountKobo >= expectedFullKobo && amountKobo <= Math.round(expectedFullKobo * 1.06)) ||
                   (amountKobo >= expectedDiscountKobo && amountKobo <= Math.round(expectedDiscountKobo * 1.06)));
                const userOk = !userIdMeta || !row?.user_id || userIdMeta === row.user_id;
                if (currency !== "NGN" || !amountOk || !userOk) {
                  console.warn("[paystack webhook] charge.success amount/user guard failed; not approving", ref, { plan: planForGuard, currency, amountKobo, userIdMeta, rowUserId: row?.user_id });
                  return new Response(JSON.stringify({ received: true, ignored: true, reason: "guard_failed" }), { status: 200, headers: { "Content-Type": "application/json" } });
                }
              } else if (row || planRaw) {
                console.warn("[paystack webhook] unknown plan; continuing legacy approval", ref, { planRaw, rowPlan: row?.plan });
              }
              if (row) {
                if (row.status === "approved") {
                  return new Response(JSON.stringify({ received: true, duplicate: true }), { status: 200, headers: { "Content-Type": "application/json" } });
                }
                const plan = row.plan || (planRaw || "pro_monthly");
                await admin.from("payment_requests").update({ status: "approved", amount_naira: amountNaira || row.amount_naira, plan }).eq("id", row.id);
              } else if (userId && planRaw) {
                const { data: inserted } = await admin.from("payment_requests").insert({ user_id: userId, plan: planRaw, amount_naira: amountNaira, receipt_path: "paystack/webhook", reference_code: ref, sender_name: customerEmail || null, note: "Paystack webhook: charge.success", status: "approved" }).select().single();
                row = inserted;
              } else {
                console.warn("[paystack webhook] could not resolve user/plan", ref, { planRaw, userIdMeta, hasRow: !!row });
              }
              if (row?.user_id) {
                const plan = row.plan as string;
                const tier = plan.startsWith("lecturer") ? "lecturer" : "pro";
                const isYearly = plan.endsWith("_yearly");
                const exp = new Date(Date.now() + (isYearly ? 365 : 30) * 24 * 60 * 60 * 1000).toISOString();
                try {
                  await admin.from("profiles").update({ subscription_tier: tier, subscription_expires_at: exp }).eq("id", row.user_id);
                } catch (e) { console.error("[paystack webhook] profiles update failed", e); }
                try {
                  await admin.from("notifications").insert({ user_id: row.user_id, kind: "payment", title: "Premium activated", body: `Your payment (${plan}) was confirmed. Premium is now active.`, href: "/notes-market" });
                } catch (e) { console.error("[paystack webhook] notification insert failed", e); }
              }
            }
          } else {
            console.log("[paystack webhook] unhandled event:", event);
          }
        } catch (err) {
          console.error("[paystack webhook] handler error", err);
        }
        return new Response(JSON.stringify({ received: true, event }), { status: 200, headers: { "Content-Type": "application/json" } });
      },
    },
  },
});
