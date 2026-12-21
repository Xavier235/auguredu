import { createFileRoute } from "@tanstack/react-router";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendToUser } from "@/lib/push-server";
import { notificationBodyText } from "@/lib/chat-notifications";

export const Route = createFileRoute("/api/cron/push")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const secret = (process.env.CRON_SECRET || "").trim();
        if (!secret) {
          console.error("[cron push] CRON_SECRET not set — refusing to run unauthenticated");
          return new Response(JSON.stringify({ error: "cron secret not configured" }), { status: 503, headers: { "Content-Type": "application/json" } });
        }
        const auth = request.headers.get("authorization") || "";
        if (auth !== `Bearer ${secret}`) return new Response(JSON.stringify({ error: "unauthorized" }), { status: 401, headers: { "Content-Type": "application/json" } });
        const admin: any = supabaseAdmin;
        // (a) Backfill notifications -> push
        try {
          const { data: subs } = await admin.from("push_subscriptions").select("id,user_id,last_notification_id").limit(500);
          for (const s of subs || []) {
            let q = admin.from("notifications").select("id,kind,title,body,href").eq("user_id", s.user_id).order("created_at", { ascending: true }).limit(10);
            if (s.last_notification_id) q = q.gt("id", s.last_notification_id);
            const { data: notifs } = await q;
            if (notifs?.length) {
              for (const n of notifs) {
                await sendToUser(s.user_id, { title: n.title, body: notificationBodyText(n) || "Augur update", url: n.href || "/" });
                await admin.from("push_subscriptions").update({ last_notification_id: n.id }).eq("id", s.id);
              }
            }
          }
        } catch (e) { console.error("[cron push] notifications", e); }

        // (b) Reminders in Africa/Lagos
        try {
          const now = new Date();
          const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(now);
          const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
          const hhmm = `${get("hour").padStart(2, "0")}:${get("minute").padStart(2, "0")}`;
          const today = `${get("year")}-${get("month")}-${get("day")}`;
          const { data: reminders } = await admin.from("reminders").select("*").eq("enabled", true).limit(1000);
          for (const r of reminders || []) {
            if (r.at_time !== hhmm) continue;
            if (r.last_sent_on === today) continue;
            const label: string = r.label || "Study time";
            const kind: string = r.kind || "study";
            const url = kind === "prediction" ? "/predictor" : "/quiz";
            await sendToUser(r.user_id, { title: label, body: kind === "prediction" ? "Time to check your prediction." : "Time to study with Augur.", url });
            await admin.from("reminders").update({ last_sent_on: today }).eq("id", r.id);
          }
        } catch (e) { console.error("[cron push] reminders", e); }

        return new Response(JSON.stringify({ received: true, ok: true }), { status: 200, headers: { "Content-Type": "application/json" } });
      },
    },
  },
});
