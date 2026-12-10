import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";
import { GEMINI_FAST_MODEL, geminiText } from "@/lib/gemini";

// Oga AI note review — server-only. Every seller note (and every edit, which
// the DB trigger pushes back to pending_review) is read by Oga AI before it
// can appear on the public market board. AI checks quality + policy only;
// it cannot prove who wrote the note, and never claims to.

const MODEL = GEMINI_FAST_MODEL;

const SYSTEM = `You are Oga AI, the content reviewer for Augur.edu's Notes Market. You read a student's study note in full and decide whether it may go live on the marketplace.

You judge CONTENT QUALITY and POLICY only. You cannot prove who wrote the note and must never claim authorship is verified — say nothing about authorship in your reason.

APPROVE only if the note is a substantive, coherent study aid: on-topic for its course/subject, readable, with real teaching content (definitions, worked steps, summaries, drills). Minor mistakes, uneven style or short-but-useful notes are still approvable.

HIGH-PRICE BAR: a note priced at 1,000 pts or more must be LONG, DETAILED and VERY NECESSARY (full topics covered in order, step-by-step worked examples, drills with answers, exam tips). A short summary, cheat-sheet outline or generic notes at 1,000+ pts must be REJECTED with a specific fix reason. At 1,500 pts the bar is highest: near-complete, detailed handout only. The deterministic length gate below already enforces word/section minimums; you independently judge whether the content is genuinely detailed and necessary.

REJECT if any of these apply:
- Gibberish, spam, placeholder/lorem text, or too little real content to be useful.
- A dump of verbatim past exam questions/papers or copied copyrighted text instead of original study notes.
- Claims to be official past questions, leaked papers, or guaranteed marks.
- Answers to a live/current exam, exam malpractice help, or personal data (phone numbers, addresses, private emails).
- Hateful, illegal, sexual, or otherwise harmful content.
- Fake or misleading claims (e.g. "official WAEC/JAMB answers", impersonating a lecturer or school).

Return ONLY valid JSON, no code fences:
{"decision":"approved"|"rejected","reason":"one short seller-facing sentence, plain language, no authorship claims"}
For approved, reason should be brief, e.g. "Clear, useful study notes — live now."`;

async function notifySeller(admin: any, sellerId: string | null, title: string, body: string, kind: string) {
  if (!sellerId) return;
  try {
    await admin.from("notifications").insert({
      user_id: sellerId, kind, title, body, href: "/notes-market",
    });
  } catch { /* best-effort */ }
}

export const reviewSubmittedNote = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const admin: any = supabaseAdmin;
    const { data: row, error: readErr } = await admin
      .from("notes_market_listings")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (readErr || !row) throw new Error("Note not found");
    if (row.seller_id !== (context as any).userId) throw new Error("Forbidden — you can only review your own note");

    const status = String(row.review_status ?? "approved");
    if (status === "approved") return { status: "approved" as const, reason: null as string | null };
    if (status === "rejected") return { status: "rejected" as const, reason: (row.review_note as string | null) ?? null };

    // Signed attachment URL for AI reading (private bucket), if any.
    let attachmentUrl: string | null = null;
    if (row.attachment_path) {
      try {
        const { data: signed } = await admin.storage
          .from("note-attachments")
          .createSignedUrl(row.attachment_path, 60 * 60);
        attachmentUrl = signed?.signedUrl ?? null;
      } catch { attachmentUrl = null; }
    }

    const priceNaira = Math.floor(Number(row.price_naira ?? 0) || 0);
    const fullContent = String(row.content ?? "");
    const words = fullContent.trim().split(/\s+/).filter(Boolean).length;
    const sections = fullContent.split(/\n+/).map((l: string) => l.trim()).filter((l: string) => l.length > 4).length;
    const gateReject = (reason: string) => {
      return { status: "rejected" as const, reason };
    };
    if (priceNaira >= 1000) {
      const needWords = priceNaira >= 1500 ? 2000 : 1200;
      const needSections = priceNaira >= 1500 ? 8 : 5;
      if (words < needWords || sections < needSections) {
        const reason = `At ${priceNaira.toLocaleString()} pts this note must be long, detailed and very necessary — currently ${words.toLocaleString()} words / ${sections} sections. Add full topics, worked examples and drills (need ${needWords.toLocaleString()}+ words and ${needSections}+ sections), or lower the price to 800 pts or below.`;
        const { error: gErr } = await admin.from("notes_market_listings").update({
          review_status: "rejected", review_note: reason, review_method: "oga_ai",
          ai_model: MODEL, reviewed_at: new Date().toISOString(), reviewed_by: null,
        }).eq("id", data.id).eq("review_status", "pending_review");
        if (gErr) throw new Error(gErr.message);
        await notifySeller(admin, row.seller_id, "Oga AI needs changes on your note: " + row.title, reason + " Fix it and resubmit — every update is read again before going live.", "payment");
        return gateReject(reason);
      }
    }

    const content = String(row.content ?? "").slice(0, 12000);
    const userPrompt = [
      `Title: ${row.title}`,
      `Course code: ${row.course_code}`,
      `Subject: ${row.subject}`,
      `Exam board: ${row.exam_board ?? "university"}`,
      `Price: ₦${row.price_naira ?? 0}`,
      `Description: ${row.description ?? ""}`,
      attachmentUrl ? `Attachment file: ${row.attachment_name ?? "file"} (use it as part of the note)` : "Attachment: none",
      "",
      "--- FULL NOTE TEXT ---",
      content,
    ].join("\n");

    let raw: string;
    try {
      raw = await geminiText(SYSTEM, userPrompt, MODEL);
    } catch (e) {
      // AI unavailable — keep pending, never auto-approve.
      return { status: "pending" as const, reason: "Oga AI is still reviewing — usually a few minutes, up to about 30 minutes." };
    }

    const match = raw.match(/\{[\s\S]*\}/);
    let parsed: { decision?: string; reason?: string } | null = null;
    try { parsed = match ? JSON.parse(match[0]) : null; } catch { parsed = null; }
    if (!parsed || (parsed.decision !== "approved" && parsed.decision !== "rejected")) {
      return { status: "pending" as const, reason: "Oga AI is still reviewing — usually a few minutes, up to about 30 minutes." };
    }

    const decision = parsed.decision as "approved" | "rejected";
    const reason = String(parsed.reason ?? "").trim().slice(0, 500) || (decision === "approved" ? "Clear, useful study notes — live now." : "This note needs changes before it can go live.");

    const { error: updErr } = await admin
      .from("notes_market_listings")
      .update({
        review_status: decision,
        review_note: reason,
        review_method: "oga_ai",
        ai_model: MODEL,
        reviewed_at: new Date().toISOString(),
        reviewed_by: null,
      })
      .eq("id", data.id)
      .eq("review_status", "pending_review");
    if (updErr) throw new Error(updErr.message);

    await notifySeller(
      admin,
      row.seller_id,
      decision === "approved" ? "Oga AI approved your note — it's live: " + row.title : "Oga AI needs changes on your note: " + row.title,
      decision === "approved"
        ? "Oga AI read your note and approved it. It is now live on the market board, ready to sell."
        : reason + " Fix it and resubmit — every update is read again before going live.",
      decision === "approved" ? "note_sale" : "payment"
    );

    return { status: decision, reason };
  });
