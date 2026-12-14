import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sweepExistingChats } from "@/lib/moderation.server";

// Scheduled automatic 18+ chat scan. Runs the same sweep as the manual
// /admin "Scan and unsend 18+ messages" button, so already-sent 18+
// text/pictures are unsent and their senders struck even when the owner
// does not press the button themselves.
//
// Triggered hourly by GitHub Actions (.github/workflows/moderation-cron.yml)
// and once daily by Vercel cron (vercel.json) as a backup. Both send
// Authorization: Bearer $CRON_SECRET.
//
// Fail-closed: unlike the push cron (whose payload is harmless if public),
// this endpoint deletes messages and records strikes, so if CRON_SECRET
// is not configured it refuses to run instead of running unauthenticated.

const ADMIN_FALLBACK = "ayindeadebola9@gmail.com";

// Keep one automatic run short: it repeats hourly, so a smaller picture
// budget still covers everything over time without risking a long-running
// serverless invocation (the manual /admin sweep keeps the full budget).
const CRON_IMAGE_BUDGET = 20;

/** Resolve the owner's user id so the sweep never strikes them (same rule as the manual sweep). */
async function resolveExemptUserId(): Promise<string | null> {
  try {
    const email = (process.env.ADMIN_EMAIL || ADMIN_FALLBACK).toLowerCase().trim();
    const admin: any = supabaseAdmin;
    const { users } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const owner = (users ?? []).find(
      (u: any) => String(u?.email ?? "").toLowerCase() === email,
    );
    return owner?.id ? String(owner.id) : null;
  } catch (e) {
    console.warn("[cron moderation-sweep] owner lookup failed:", e);
    return null;
  }
}

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

async function run(request: Request): Promise<Response> {
  const secret = (process.env.CRON_SECRET || "").trim();
  if (!secret) {
    console.error("[cron moderation-sweep] CRON_SECRET not set - refusing to run");
    return jsonResponse({ error: "cron secret not configured" }, 503);
  }
  const auth = request.headers.get("authorization") || "";
  if (auth !== `Bearer ${secret}`) {
    return jsonResponse({ error: "unauthorized" }, 401);
  }

  try {
    const exemptUserId = await resolveExemptUserId();
    const result = await sweepExistingChats(exemptUserId, {
      imageBudget: CRON_IMAGE_BUDGET,
    });
    console.log("[cron moderation-sweep] done:", result);
    return jsonResponse({ ok: true, at: new Date().toISOString(), ...result }, 200);
  } catch (e: any) {
    console.error("[cron moderation-sweep] failed:", e?.message ?? e);
    return jsonResponse({ error: "sweep failed" }, 500);
  }
}

export const Route = createFileRoute("/api/cron/moderation-sweep")({
  server: {
    handlers: {
      GET: async ({ request }) => run(request),
      POST: async ({ request }) => run(request),
    },
  },
});
