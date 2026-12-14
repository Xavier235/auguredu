// Server functions for chat moderation (Augur AI, Professor, Campus DMs
// and study-group chats).
//
// - getMyChatBanStatus: the signed-in user's current chat ban state.
// - checkChatMessage: pre-send gate used by Campus DM/group chats (their
//   inserts are client-side, so the client must ask the server first).
//   Augur AI / Professor check server-side inside chat.functions.ts and
//   do not need this function. A proven 18+ offence records one strike.
// - moderateExistingChats: owner-only retroactive sweep that unsends
//   (deletes) already-sent 18+ messages and pictures.

import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";
import {
  evaluateChatContent,
  getChatBanStatus,
  sweepExistingChats,
} from "@/lib/moderation.server";

const ADMIN_FALLBACK = "ayindeadebola9@gmail.com";

async function getCallerEmail(context: any): Promise<string> {
  try {
    const { data } = await context.supabase.auth.getUser();
    if (data?.user?.email) return data.user.email.toLowerCase();
  } catch {}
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
  if (email !== allowed) throw new Error("Forbidden - admin only");
  return email;
}

export const getMyChatBanStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    return getChatBanStatus(context.userId);
  });

const checkSchema = z.object({
  source: z.enum(["augur_ai", "professor", "direct", "group"]),
  text: z.string().max(2000).optional(),
  imageUrl: z.string().url().optional(),
});

export const checkChatMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => checkSchema.parse(d))
  .handler(async ({ data, context }) => {
    const decision = await evaluateChatContent({
      userId: context.userId,
      source: data.source,
      text: data.text ?? null,
      imageUrl: data.imageUrl ?? null,
    });
    return {
      allowed: decision.allowed,
      banned: !!decision.banned,
      permanent: !!decision.permanent,
      bannedUntil: decision.bannedUntil ?? null,
      strikes: decision.strikes ?? null,
      strikeNumber: decision.strikeNumber ?? null,
      category: decision.category ?? null,
      checkUnavailable: !!decision.checkUnavailable,
      message: decision.message ?? null,
    };
  });

export const moderateExistingChats = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requireAdmin(context as any);
    return sweepExistingChats(context.userId);
  });
