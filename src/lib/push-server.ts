// Server-only Web Push sender (VAPID). Never import from client code.
import { setVapidDetails, sendNotification } from "web-push";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

let configured = false;
function ensure() {
  const pub = (process.env.VITE_VAPID_PUBLIC_KEY || "").trim();
  const priv = (process.env.VAPID_PRIVATE_KEY || "").trim();
  if (!pub || !priv) return false;
  if (!configured) {
    setVapidDetails(process.env.VAPID_SUBJECT || "mailto:ayindeadebola9@gmail.com", pub, priv);
    configured = true;
  }
  return true;
}

export type PushPayload = { title: string; body: string; url?: string };

export async function sendToUser(userId: string, payload: PushPayload) {
  if (!ensure()) { console.warn("[push] VAPID not configured"); return { sent: 0, skipped: true }; }
  const admin: any = supabaseAdmin;
  const { data: rows } = await admin.from("push_subscriptions").select("*").eq("user_id", userId);
  if (!rows?.length) return { sent: 0 };
  let sent = 0;
  for (const r of rows) {
    const sub = { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } };
    try {
      await sendNotification(sub, JSON.stringify(payload));
      sent++;
    } catch (e: any) {
      const status = e?.statusCode || e?.status;
      if (status === 410 || status === 404) {
        try { await admin.from("push_subscriptions").delete().eq("id", r.id); } catch {}
      }
      console.warn("[push] send failed", r.id, status);
    }
  }
  return { sent };
}
