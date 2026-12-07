import { createFileRoute } from "@tanstack/react-router";
import { createHmac } from "crypto";

/**
 * Paystack webhook stub — /api/paystack/webhook
 * Verify signature with PAYSTACK_WEBHOOK_SECRET (HMAC-SHA512 of raw body).
 * On charge.success: update subscription (TODO: wire to Supabase profiles).
 *
 * Add PAYSTACK_WEBHOOK_SECRET in Vercel/Supabase env and register this URL in Paystack dashboard:
 * https://auguredu.lovable.app/api/paystack/webhook
 */
export const Route = createFileRoute("/api/paystack/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = (process.env.PAYSTACK_WEBHOOK_SECRET || "").trim();
        if (!secret) {
          return new Response(JSON.stringify({ error: "webhook secret not configured" }), { status: 501 });
        }
        const raw = await request.text();
        const sig = request.headers.get("x-paystack-signature") || "";
        const expected = createHmac("sha512", secret).update(raw).digest("hex");
        if (sig !== expected) {
          return new Response(JSON.stringify({ error: "invalid signature" }), { status: 401 });
        }
        let payload: any = {};
        try {
          payload = JSON.parse(raw);
        } catch {
          return new Response(JSON.stringify({ error: "invalid json" }), { status: 400 });
        }
        // TODO: handle events:
        // - charge.success → verify amount/metadata, insert payment_requests (status approved), update profiles.subscription_tier
        // - transfer / invoice events as needed
        return new Response(JSON.stringify({ ok: true, event: payload.event, ref: payload.data?.reference }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
