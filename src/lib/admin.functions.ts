import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";

const ADMIN_FALLBACK = "ayindeadebola9@gmail.com";

async function getCallerEmail(context: any): Promise<string> {
  // Prefer Supabase getUser via authenticated client
  try {
    const { data } = await context.supabase.auth.getUser();
    if (data?.user?.email) return data.user.email.toLowerCase();
  } catch {}
  // Fallback via service-role admin lookup by userId
  try {
    const admin: any = supabaseAdmin;
    const { data } = await admin.auth.admin.getUserById(context.userId);
    if (data?.user?.email) return data.user.email.toLowerCase();
  } catch {}
  return "";
}

async function requireAdmin(context: any) {
  const allowed = (process.env.ADMIN_EMAIL || ADMIN_FALLBACK).toLowerCase().trim();
  const email = await getCallerEmail(context);
  if (email !== allowed) throw new Error("Forbidden — admin only");
  return email;
}

export const isAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    try {
      const email = await getCallerEmail(context as any);
      const allowed = (process.env.ADMIN_EMAIL || ADMIN_FALLBACK).toLowerCase().trim();
      return { admin: email === allowed, email: email || null };
    } catch {
      return { admin: false, email: null };
    }
  });

export const getAdminStats = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context as any);
    const admin: any = supabaseAdmin;
    const now = new Date();
    const sevenAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const { data: profiles } = await admin.from("profiles").select("id,subscription_tier,subscription_expires_at,created_at,display_name,school").order("created_at", { ascending: false }).limit(200);
    const { data: approved } = await admin.from("payment_requests").select("id,user_id,plan,amount_naira,status,created_at").eq("status", "approved").order("created_at", { ascending: false }).limit(200);
    const { data: recentPayments } = await admin.from("payment_requests").select("id,user_id,plan,amount_naira,status,created_at,reference_code").order("created_at", { ascending: false }).limit(10);
    const { data: recentUsers } = await admin.from("profiles").select("id,display_name,school,subscription_tier,subscription_expires_at,created_at").order("created_at", { ascending: false }).limit(10);

    const allProfiles = profiles ?? [];
    const premiumActive = allProfiles.filter((p: any) => p.subscription_tier !== "free" && (!p.subscription_expires_at || new Date(p.subscription_expires_at) > now));
    const revenue = (approved ?? []).reduce((s: number, r: any) => s + Number(r.amount_naira || 0), 0);
    const signups = allProfiles.filter((p: any) => p.created_at && new Date(p.created_at) >= new Date(sevenAgo));

    // Daily signups last 7 days for chart
    const buckets: Record<string, number> = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now); d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      buckets[key] = 0;
    }
    for (const p of allProfiles) {
      if (!p.created_at) continue;
      const k = new Date(p.created_at).toISOString().slice(0, 10);
      if (k in buckets) buckets[k] += 1;
    }
    const daily = Object.entries(buckets).map(([date, count]) => ({ date, signups: count }));

    return {
      totalUsers: allProfiles.length,
      premiumActive: premiumActive.length,
      revenueNaira: revenue,
      signupsLast7: signups.length,
      recentPayments: recentPayments ?? [],
      recentUsers: recentUsers ?? [],
      daily,
    };
  });

export const setUserTier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      userId: z.string().uuid(),
      tier: z.enum(["free", "pro", "lecturer"]),
      months: z.number().int().min(0).max(120).nullable().optional(),
    }).parse(d)
  )
  .handler(async ({ data, context }) => {
    await requireAdmin(context as any);
    const admin: any = supabaseAdmin;
    const expires = data.tier === "free" || data.months === null || data.months === undefined || data.months === 0 ? null : new Date(Date.now() + data.months * 30 * 24 * 60 * 60 * 1000).toISOString();
    // months null/0 = lifetime => expires_at stays null
    const update = data.tier === "free"
      ? { subscription_tier: "free", subscription_expires_at: null }
      : data.months && data.months > 0
        ? { subscription_tier: data.tier, subscription_expires_at: expires }
        : { subscription_tier: data.tier, subscription_expires_at: null };
    const { data: profile, error } = await admin.from("profiles").update(update).eq("id", data.userId).select().single();
    if (error) throw new Error(error.message);
    // Notify user
    try {
      await admin.from("notifications").insert({
        user_id: data.userId,
        kind: "payment",
        title: data.tier === "free" ? "Premium revoked" : "Premium updated",
        body: data.tier === "free" ? "Your premium access has been removed." : `Your access is now ${data.tier === "lecturer" ? "Professor" : "Basic"}${update.subscription_expires_at ? " — expires " + new Date(update.subscription_expires_at).toLocaleDateString() : " (lifetime)"}.`,
        href: "/notes-market",
      });
    } catch {}
    return profile;
  });
