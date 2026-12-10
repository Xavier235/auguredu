import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { makeReferenceCode, REFERENCE_REGEX, isValidReferral, priceFor } from "@/lib/payments-config";

const planSchema = z.enum(["lecturer_monthly", "lecturer_yearly", "pro_monthly", "pro_yearly"]);

// Only accept common receipt formats (matches storage path suffix)
const ALLOWED_EXT = /\.(png|jpe?g|webp|heic|heif|pdf)$/i;

const submitSchema = z.object({
  plan: planSchema,
  amountNaira: z.number().int().min(500, "Amount too low").max(10_000_000, "Amount too high"),
  receiptPath: z
    .string()
    .min(6, "Missing receipt")
    .max(400)
    .regex(ALLOWED_EXT, "Receipt must be an image (PNG/JPG/WEBP/HEIC) or a PDF"),
  referenceCode: z.string().trim().toUpperCase().regex(REFERENCE_REGEX, "Invalid payment reference").optional(),
  referralCode: z.string().trim().max(40).optional(),
  senderName: z
    .string()
    .trim()
    .min(2, "Sender name too short")
    .max(120)
    .regex(/^[\p{L}\p{M}'\-.\s]+$/u, "Sender name has invalid characters")
    .optional(),
  note: z.string().trim().max(500).optional(),
});

export const submitPaymentRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => submitSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;

    // Enforce path ownership: receiptPath must live under this user's folder
    if (!data.receiptPath.startsWith(`${userId}/`)) {
      throw new Error("Invalid receipt path");
    }

    // Confirm the uploaded object actually exists in storage
    const folder = data.receiptPath.substring(0, data.receiptPath.lastIndexOf("/"));
    const filename = data.receiptPath.substring(data.receiptPath.lastIndexOf("/") + 1);
    const { data: listing, error: listErr } = await (supabase as any).storage
      .from("receipts")
      .list(folder, { search: filename, limit: 1 });
    if (listErr) throw new Error(listErr.message);
    const obj = (listing ?? []).find((o: any) => o.name === filename);
    if (!obj) throw new Error("Receipt file not found in storage");
    const sizeBytes = obj?.metadata?.size ?? 0;
    if (sizeBytes > 10 * 1024 * 1024) throw new Error("Receipt exceeds 10 MB limit");
    if (sizeBytes > 0 && sizeBytes < 2 * 1024) throw new Error("Receipt looks empty or too small");

    const reference = data.referenceCode ?? makeReferenceCode(userId);

    // Price is recomputed on the server so the referral discount cannot be faked.
    const referralValid = isValidReferral(data.referralCode);
    const expected = priceFor(data.plan, data.referralCode);
    const noteParts = [data.note?.trim(), referralValid ? `Referral code applied: ${data.referralCode!.trim().toUpperCase()} (60% off)` : null].filter(Boolean);

    const { data: row, error } = await (supabase as any)
      .from("payment_requests")
      .insert({
        user_id: userId,
        plan: data.plan,
        amount_naira: expected,
        receipt_path: data.receiptPath,
        reference_code: reference,
        sender_name: data.senderName ?? null,
        note: noteParts.length ? noteParts.join(" · ") : null,
        status: "pending",
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    await (supabase as any).from("notifications").insert({
      user_id: userId,
      kind: "payment",
      title: "Receipt submitted",
      body: `Reference ${reference} is now pending review. You'll be notified once it's approved.`,
      href: "/notes-market",
    });

    return row;
  });

/** Admin helper: look up a submission by its payment reference code. */
export const findPaymentByReference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ reference: z.string().trim().toUpperCase().max(32) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { data: rows, error } = await (context.supabase as any)
      .from("payment_requests")
      .select("*")
      .eq("reference_code", data.reference)
      .limit(5);
    if (error) throw new Error(error.message);
    return (rows ?? []) as any[];
  });

export const listMyPaymentRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await (context.supabase as any)
      .from("payment_requests")
      .select("*")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as any[];
  });

async function ensureAdmin(supabase: any, userId: string) {
  // Admin roles live in user_roles (readable for own rows) — the old has_role RPC is now server-only.
  const { data, error } = await supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .eq("role", "admin")
    .limit(1);
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Forbidden — admin only");
}

export const listAllPaymentRequests = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ status: z.enum(["pending", "approved", "rejected", "all"]).default("pending") }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    let q = (context.supabase as any).from("payment_requests").select("*").order("created_at", { ascending: false });
    if (data.status !== "all") q = q.eq("status", data.status);
    const { data: rows, error } = await q;
    if (error) throw new Error(error.message);
    // Attach profile display info + signed receipt URLs
    const ids = (rows ?? []).map((r: any) => r.user_id);
    let profiles: Record<string, any> = {};
    if (ids.length) {
      const { data: p } = await context.supabase
        .from("profiles")
        .select("id, display_name, avatar_url, school")
        .in("id", ids);
      for (const row of (p as any[]) ?? []) profiles[row.id] = row;
    }
    const out: any[] = [];
    for (const r of rows ?? []) {
      const { data: signed } = await (context.supabase as any).storage
        .from("receipts")
        .createSignedUrl(r.receipt_path, 60 * 60);
      out.push({
        ...r,
        receipt_url: signed?.signedUrl ?? null,
        profile: profiles[r.user_id] ?? null,
      });
    }
    return out;
  });

export const decidePaymentRequest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        decision: z.enum(["approved", "rejected"]),
        adminNotes: z.string().max(500).optional(),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await ensureAdmin(context.supabase, context.userId);
    const { error } = await (context.supabase as any)
      .from("payment_requests")
      .update({
        status: data.decision,
        admin_notes: data.adminNotes ?? null,
        reviewed_by: context.userId,
      })
      .eq("id", data.id);
    if (error) throw new Error(error.message);
    try {
      const { data: rows } = await (context.supabase as any).from("payment_requests").select("user_id,plan").eq("id", data.id).limit(1);
      const row = (rows as any[])?.[0];
      if (row?.user_id) {
        await (context.supabase as any).from("notifications").insert({
          user_id: row.user_id,
          kind: "payment",
          title: data.decision === "approved" ? "Premium activated" : "Premium request rejected",
          body: data.decision === "approved"
            ? `Your payment (${row.plan}) was confirmed. Premium is now active — your points help sellers earn too.`
            : `Your payment (${row.plan}) was rejected. ${data.adminNotes ?? "Check the Pricing page."}`,
          href: "/notes-market",
        });
      }
    } catch {}
    return { ok: true };
  });

export const amIAdmin = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .limit(1);
    return { admin: !!data?.length };
  });
