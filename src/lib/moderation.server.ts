// Server-side chat moderation gate for Augur.
//
// - Checks text with the pure rules in moderation.ts.
// - Checks pictures with Gemini vision (existing free Gemini key).
// - Records an offence as a strike in chat_moderation_events (service role)
//   and bans chat on the ladder: week -> month -> permanent.
// - Sweeps already-sent chats: deletes ("unsends") violating rows and,
//   best-effort, their campus-images storage objects.
//
// Server-only: import from .functions.ts server handlers or other server
// modules, never from client components.
//
// Resilience: if the chat_moderation_events table does not exist yet (the
// migration SQL has not been run in Supabase), blocking still works - text
// and explicit pictures are stopped - but strikes/bans cannot persist.
// Reads then report "not banned" and inserts are swallowed with a warning.

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { callGemini, GEMINI_FAST_MODEL } from "@/lib/gemini";
import {
  banTierForStrike,
  banUntilForStrike,
  bannedNowMessage,
  checkTextModeration,
  parseImageVerdict,
  violationMessage,
  SAFE_ASSISTANT_REDIRECT,
  type ChatBanStatus,
  type ModerationCategory,
} from "@/lib/moderation";

export type ModerationSource = "augur_ai" | "professor" | "direct" | "group" | "sweep";

export interface ModerationDecision {
  allowed: boolean;
  banned?: boolean;
  permanent?: boolean;
  bannedUntil?: string | null;
  strikes?: number;
  strikeNumber?: number;
  category?: ModerationCategory;
  message?: string;
  checkUnavailable?: boolean;
}

type Admin = any;

function admin(): Admin {
  return supabaseAdmin as any;
}

function isMissingTableError(error: any): boolean {
  const msg = String(error?.message ?? error ?? "").toLowerCase();
  const code = String(error?.code ?? "");
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    /chat_moderation_events/.test(msg) ||
    /does not exist/.test(msg) ||
    /schema cache/.test(msg) ||
    /could not find the table/.test(msg)
  );
}

function excerptOf(text: string | null | undefined): string {
  return String(text ?? "").replace(/\s+/g, " ").trim().slice(0, 160);
}

/** Current chat-ban state for a user. Never throws. */
export async function getChatBanStatus(userId: string): Promise<ChatBanStatus> {
  const clean: ChatBanStatus = { banned: false, permanent: false, bannedUntil: null, strikes: 0 };
  if (!userId) return clean;
  try {
    const { data, error } = await admin()
      .from("chat_moderation_events")
      .select("permanent, banned_until")
      .eq("user_id", userId)
      .order("created_at", { ascending: true });
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn("[moderation] ban status read failed:", error.message);
      }
      return clean;
    }
    const rows = (data ?? []) as Array<{ permanent?: boolean | null; banned_until?: string | null }>;
    const strikes = rows.length;
    const permanent = rows.some((r) => r.permanent === true);
    let latestUntil: string | null = null;
    for (const r of rows) {
      if (r.banned_until && (!latestUntil || new Date(r.banned_until) > new Date(latestUntil))) {
        latestUntil = r.banned_until;
      }
    }
    const inWindow = latestUntil ? new Date(latestUntil).getTime() > Date.now() : false;
    return {
      banned: permanent || inWindow,
      permanent,
      bannedUntil: permanent ? null : latestUntil,
      strikes,
    };
  } catch (e: any) {
    console.warn("[moderation] ban status read threw:", e?.message ?? e);
    return clean;
  }
}

async function notifyBan(userId: string, source: ModerationSource, title: string, body: string) {
  try {
    await admin().from("notifications").insert({
      user_id: userId,
      kind: "moderation",
      title,
      body,
      href: source === "direct" || source === "group" ? "/campus" : "/chat",
    });
  } catch {
    // Notification is best-effort; the strike row is the record.
  }
}

interface RecordedViolation {
  strikeNumber: number;
  permanent: boolean;
  bannedUntil: string | null;
  message: string;
}

/**
 * Record one strike for a proven 18+ offence and return the ban outcome.
 * One blocked send = one strike, even when both text and picture offend.
 */
export async function recordViolation(
  userId: string,
  source: ModerationSource,
  category: ModerationCategory,
  excerpt?: string | null,
): Promise<RecordedViolation> {
  let strikeNumber = 1;
  try {
    const status = await getChatBanStatus(userId);
    strikeNumber = (status.strikes ?? 0) + 1;
  } catch {
    strikeNumber = 1;
  }
  const tier = banTierForStrike(strikeNumber);
  const bannedUntil = banUntilForStrike(strikeNumber);
  const message = violationMessage(category, strikeNumber);
  try {
    const { error } = await admin().from("chat_moderation_events").insert({
      user_id: userId,
      source,
      category,
      action: tier.permanent ? "ban_permanent" : `ban_${tier.days}_days`,
      strike_number: strikeNumber,
      banned_until: bannedUntil,
      permanent: tier.permanent,
      excerpt: excerptOf(excerpt),
    });
    if (error) {
      if (!isMissingTableError(error)) {
        console.warn("[moderation] strike insert failed:", error.message);
      } else {
        console.warn(
          "[moderation] chat_moderation_events table missing - strike not persisted. Run the chat moderation SQL in Supabase.",
        );
      }
    }
  } catch (e: any) {
    console.warn("[moderation] strike insert threw:", e?.message ?? e);
  }
  await notifyBan(
    userId,
    source,
    tier.permanent ? "Chat access permanently removed" : "Chat banned - 18+ content",
    message,
  );
  return { strikeNumber, permanent: tier.permanent, bannedUntil, message };
}

// --- Picture checking (Gemini vision) ----------------------------------------

const IMAGE_CHECK_TIMEOUT_MS = 25000;

const IMAGE_CLASSIFIER_SYSTEM =
  "You are a strict image safety classifier for a student study chat app. " +
  "Reply with ONLY one JSON object, no other text.";

const IMAGE_CLASSIFIER_PROMPT =
  'Look at this image. Reply {"verdict":"explicit"} ONLY if it contains explicit 18+ sexual content: ' +
  "nudity presented sexually, sexual organs in a sexual context, sexual acts, pornographic imagery, " +
  "or sexualised depictions of minors. Reply {\"verdict\":\"safe\"} for everything else, including " +
  "clothed people, swimwear on its own, non-sexual textbook/medical anatomy diagrams, screenshots, " +
  "documents, food, landscapes, and ordinary photos. Do not explain.";

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error("image check timed out")), ms),
    ),
  ]);
}

/**
 * Ask Gemini whether one image URL is explicit 18+ sexual content.
 * "unknown" means the check itself failed (no key, timeout, unreadable
 * reply) - callers fail closed for pictures but record no strike.
 */
export async function classifyImage(imageUrl: string): Promise<"explicit" | "safe" | "unknown"> {
  if (!imageUrl) return "unknown";
  try {
    const raw = await withTimeout(
      callGemini(
        [
          { role: "system", content: IMAGE_CLASSIFIER_SYSTEM },
          {
            role: "user",
            content: [
              { type: "text", text: IMAGE_CLASSIFIER_PROMPT },
              { type: "image_url", image_url: { url: imageUrl } },
            ] as Array<Record<string, unknown>>,
          },
        ],
        GEMINI_FAST_MODEL,
        { maxTokens: 60 },
      ),
      IMAGE_CHECK_TIMEOUT_MS,
    );
    return parseImageVerdict(raw).verdict;
  } catch (e: any) {
    console.warn("[moderation] image check failed:", e?.message ?? e);
    return "unknown";
  }
}

// --- Pre-send gate -------------------------------------------------------------

export interface EvaluateArgs {
  userId: string;
  source: ModerationSource;
  text?: string | null;
  imageUrl?: string | null;
  imageUrls?: string[];
  /** Set false only for read-only previews; offences always recorded here. */
  recordStrike?: boolean;
}

/**
 * Decide whether a chat send may proceed. Proven 18+ text/pictures record
 * exactly one strike and block; an uncheckable picture blocks without a
 * strike; an actively banned user blocks without stacking new strikes.
 */
export async function evaluateChatContent(args: EvaluateArgs): Promise<ModerationDecision> {
  const { userId, source } = args;
  const record = args.recordStrike !== false;

  const ban = await getChatBanStatus(userId);
  if (ban.banned) {
    return {
      allowed: false,
      banned: true,
      permanent: ban.permanent,
      bannedUntil: ban.bannedUntil,
      strikes: ban.strikes,
      message: bannedNowMessage(ban),
    };
  }

  const textResult = checkTextModeration(args.text ?? "");
  if (textResult.blocked && textResult.category) {
    if (!record) {
      return { allowed: false, category: textResult.category, message: violationMessage(textResult.category, ban.strikes + 1) };
    }
    const recorded = await recordViolation(userId, source, textResult.category, args.text);
    return {
      allowed: false,
      category: textResult.category,
      strikeNumber: recorded.strikeNumber,
      permanent: recorded.permanent,
      bannedUntil: recorded.bannedUntil,
      message: recorded.message,
    };
  }

  const urls = uniqueUrls([args.imageUrl, ...(args.imageUrls ?? [])]);
  for (const url of urls.slice(0, 3)) {
    const verdict = await classifyImage(url);
    if (verdict === "explicit") {
      if (!record) {
        return { allowed: false, category: "explicit_image", message: violationMessage("explicit_image", ban.strikes + 1) };
      }
      const recorded = await recordViolation(userId, source, "explicit_image", args.text || url);
      return {
        allowed: false,
        category: "explicit_image",
        strikeNumber: recorded.strikeNumber,
        permanent: recorded.permanent,
        bannedUntil: recorded.bannedUntil,
        message: recorded.message,
      };
    }
    if (verdict === "unknown") {
      return {
        allowed: false,
        category: "image_check_unavailable",
        checkUnavailable: true,
        message: "We could not check that picture, so it was not sent. Please try a different photo.",
      };
    }
  }

  return { allowed: true };
}

function uniqueUrls(values: Array<string | null | undefined>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const url = String(v ?? "").trim();
    if (url && !seen.has(url)) {
      seen.add(url);
      out.push(url);
    }
  }
  return out;
}

/** Throwing form for server functions that must stop the send. */
export async function assertChatAllowed(args: EvaluateArgs): Promise<void> {
  const decision = await evaluateChatContent(args);
  if (!decision.allowed) {
    throw new Error(decision.message ?? "Blocked by chat moderation");
  }
}

/**
 * Guard Augur's own replies: explicit assistant text is replaced with a
 * safe study redirect. The user is never struck for assistant wording.
 */
export function guardAssistantText(text: string): string {
  const clean = String(text ?? "");
  if (!clean.trim()) return clean;
  return checkTextModeration(clean).blocked ? SAFE_ASSISTANT_REDIRECT : clean;
}

// --- Retroactive sweep: unsend already-sent 18+ chats ---------------------------

export interface SweepResult {
  scanned: number;
  deleted: number;
  deletedText: number;
  deletedImage: number;
  imagesChecked: number;
  skippedImageChecks: number;
  usersStruck: number;
}

const SWEEP_ROW_LIMIT = 300;
const SWEEP_IMAGE_BUDGET = 60;

function storagePathFromPublicUrl(url: string): string | null {
  const marker = "/campus-images/";
  const idx = url.indexOf(marker);
  if (idx < 0) return null;
  const rest = url.slice(idx + marker.length).split("?")[0];
  try {
    return decodeURIComponent(rest);
  } catch {
    return rest;
  }
}

async function deleteCampusImage(imageUrl: string | null | undefined) {
  if (!imageUrl) return;
  const path = storagePathFromPublicUrl(imageUrl);
  if (!path) return;
  try {
    await admin().storage.from("campus-images").remove([path]);
  } catch {
    // Best effort - the chat row delete is what unsends it in the app.
  }
}

interface SweepRow {
  table: "direct_messages" | "study_group_messages" | "chat_messages_v2";
  id: string;
  userId: string;
  text: string;
  imageUrls: string[];
}

async function loadSweepRows(): Promise<SweepRow[]> {
  const rows: SweepRow[] = [];
  const db = admin();

  const { data: dms } = await db
    .from("direct_messages")
    .select("id, sender_id, body, image_url")
    .order("created_at", { ascending: false })
    .limit(SWEEP_ROW_LIMIT);
  for (const m of (dms ?? []) as any[]) {
    rows.push({
      table: "direct_messages",
      id: String(m.id),
      userId: String(m.sender_id ?? ""),
      text: String(m.body ?? ""),
      imageUrls: uniqueUrls([m.image_url]),
    });
  }

  const { data: groups } = await db
    .from("study_group_messages")
    .select("id, user_id, body, image_url")
    .order("created_at", { ascending: false })
    .limit(SWEEP_ROW_LIMIT);
  for (const m of (groups ?? []) as any[]) {
    rows.push({
      table: "study_group_messages",
      id: String(m.id),
      userId: String(m.user_id ?? ""),
      text: String(m.body ?? ""),
      imageUrls: uniqueUrls([m.image_url]),
    });
  }

  const { data: augur } = await db
    .from("chat_messages_v2")
    .select("id, user_id, content, attachments")
    .eq("role", "user")
    .order("created_at", { ascending: false })
    .limit(SWEEP_ROW_LIMIT);
  for (const m of (augur ?? []) as any[]) {
    const atts = Array.isArray(m.attachments) ? m.attachments : [];
    rows.push({
      table: "chat_messages_v2",
      id: String(m.id),
      userId: String(m.user_id ?? ""),
      text: String(m.content ?? ""),
      imageUrls: uniqueUrls(
        atts
          .filter((a: any) => a && typeof a.url === "string" && String(a.mimeType ?? "").startsWith("image/"))
          .map((a: any) => a.url),
      ),
    });
  }

  return rows;
}

/**
 * Sweep of recent chats, run manually from /admin or automatically by the
 * scheduled moderation cron. Violating messages are deleted (unsent for
 * everyone) and their senders get at most one strike in this sweep. The
 * admin/owner is never struck by a sweep (pass their user id as
 * adminUserId; the cron resolves the owner from ADMIN_EMAIL). Picture
 * checks are budgeted per run so one sweep cannot burn unlimited quota;
 * rows whose picture was skipped are left in place and counted.
 */
export async function sweepExistingChats(
  adminUserId?: string | null,
  options?: { imageBudget?: number },
): Promise<SweepResult> {
  const rows = await loadSweepRows();
  const result: SweepResult = {
    scanned: rows.length,
    deleted: 0,
    deletedText: 0,
    deletedImage: 0,
    imagesChecked: 0,
    skippedImageChecks: 0,
    usersStruck: 0,
  };
  const struck = new Set<string>();
  let imageBudget = Math.max(0, options?.imageBudget ?? SWEEP_IMAGE_BUDGET);
  const db = admin();

  for (const row of rows) {
    if (!row.id) continue;

    let category: ModerationCategory | null = null;
    const textResult = checkTextModeration(row.text);
    if (textResult.blocked) {
      category = textResult.category ?? "explicit_text";
    } else if (row.imageUrls.length > 0) {
      if (imageBudget <= 0) {
        result.skippedImageChecks += 1;
        continue;
      }
      imageBudget -= 1;
      result.imagesChecked += 1;
      const verdict = await classifyImage(row.imageUrls[0]);
      if (verdict === "explicit") {
        category = "explicit_image";
      } else if (verdict === "unknown") {
        // Uncheckable already-sent picture: leave it, do not strike.
        continue;
      }
    }
    if (!category) continue;

    const { error } = await db.from(row.table).delete().eq("id", row.id);
    if (error) {
      console.warn(`[moderation] sweep delete failed on ${row.table}:`, error.message);
      continue;
    }
    result.deleted += 1;
    if (category === "explicit_image") result.deletedImage += 1;
    else result.deletedText += 1;

    if (row.table !== "chat_messages_v2") {
      for (const url of row.imageUrls) await deleteCampusImage(url);
    }

    if (row.userId && row.userId !== adminUserId && !struck.has(row.userId)) {
      struck.add(row.userId);
      await recordViolation(row.userId, "sweep", category, row.text || row.imageUrls[0]);
      result.usersStruck += 1;
    }
  }

  return result;
}
