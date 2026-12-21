import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";
import { isNoteAttachmentEntitled } from "@/lib/notes-attachment-entitlement";

// Signed download link for a note's attached file (private bucket).
// The public listing view deliberately hides attachment_path, so the buyer
// cannot ask storage for the file directly. This server function checks
// entitlement first (seller / admin / free approved note / paid buyer) and
// only then mints a short-lived signed URL with the service-role client.
// Anyone not entitled simply gets { url: null } and the app falls back to
// downloading the note text it already shows on screen.
const ADMIN_FALLBACK = "ayindeadebola9@gmail.com";

async function callerIsAdmin(context: any): Promise<boolean> {
  const allowed = (process.env.ADMIN_EMAIL || ADMIN_FALLBACK).toLowerCase().trim();
  try {
    const { data } = await context.supabase.auth.getUser();
    if (data?.user?.email && data.user.email.toLowerCase() === allowed) return true;
  } catch {}
  try {
    const admin: any = supabaseAdmin;
    const { data } = await admin.auth.admin.getUserById(context.userId);
    if (data?.user?.email && data.user.email.toLowerCase() === allowed) return true;
  } catch {}
  return false;
}

export const getNoteAttachmentUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ listingId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const userId = (context as any).userId as string;
    const admin: any = supabaseAdmin;
    const { data: row } = await admin
      .from("notes_market_listings")
      .select("id,seller_id,attachment_path,attachment_name,price_naira,review_status")
      .eq("id", data.listingId)
      .maybeSingle();
    if (!row?.attachment_path) return { url: null as string | null, attachmentName: null as string | null };

    let hasPaidPurchase = false;
    if (row.seller_id !== userId) {
      const { data: purchase } = await admin
        .from("notes_market_purchases")
        .select("id")
        .eq("listing_id", data.listingId)
        .eq("buyer_id", userId)
        .eq("status", "paid")
        .maybeSingle();
      hasPaidPurchase = !!purchase;
    }

    const entitled = isNoteAttachmentEntitled({
      userId,
      isAdmin: await callerIsAdmin(context as any),
      sellerId: row.seller_id,
      priceNaira: Number(row.price_naira ?? 0),
      reviewStatus: row.review_status,
      hasPaidPurchase,
    });
    if (!entitled) return { url: null as string | null, attachmentName: null as string | null };

    const { data: signed } = await admin.storage
      .from("note-attachments")
      .createSignedUrl(row.attachment_path, 300, { download: row.attachment_name || undefined });
    return { url: signed?.signedUrl ?? null, attachmentName: (row.attachment_name as string | null) ?? null };
  });
