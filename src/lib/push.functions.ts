import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";

export const saveSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    endpoint: z.string().url().max(2000),
    p256dh: z.string().min(1).max(2000),
    auth: z.string().min(1).max(2000),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const admin: any = supabaseAdmin;
    const { error } = await admin.from("push_subscriptions").upsert(
      { endpoint: data.endpoint, p256dh: data.p256dh, auth: data.auth, user_id: context.userId },
      { onConflict: "endpoint" }
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeSubscription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ endpoint: z.string().url().max(2000) }).parse(d))
  .handler(async ({ data, context }) => {
    const admin: any = supabaseAdmin;
    const { error } = await admin.from("push_subscriptions").delete().eq("user_id", context.userId).eq("endpoint", data.endpoint);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const syncReminders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({
    reminders: z.array(z.object({
      title: z.string().max(200), body: z.string().max(500), time: z.string().max(10), days: z.array(z.number().int().min(0).max(6)), enabled: z.boolean(), kind: z.string().max(20),
    })).max(100),
  }).parse(d))
  .handler(async ({ data, context }) => {
    const admin: any = supabaseAdmin;
    // Clear existing and re-insert (no stable id mapping; label = title)
    await admin.from("reminders").delete().eq("user_id", context.userId);
    for (const r of data.reminders) {
      await admin.from("reminders").insert({ user_id: context.userId, kind: r.kind, label: r.title, at_time: r.time, days: r.days, enabled: r.enabled });
    }
    return { ok: true, count: data.reminders.length };
  });

export const getPushStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const admin: any = supabaseAdmin;
    const { data } = await admin.from("push_subscriptions").select("id,endpoint,created_at").eq("user_id", context.userId);
    return { subscriptions: data ?? [], enabled: (data ?? []).length > 0, publicKeyReady: !!process.env.VITE_VAPID_PUBLIC_KEY };
  });

export const sendTestPush = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { sendToUser } = await import("@/lib/push-server");
    const res = await sendToUser(context.userId, { title: "Augur push is on", body: "You will get study and prediction reminders even when the app is closed.", url: "/settings" });
    return res;
  });
