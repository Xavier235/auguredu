import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";
import {
  ACCOUNT_DELETION_NULL_OUTS,
  ACCOUNT_DELETION_STEPS,
  ACCOUNT_DELETION_STORAGE_BUCKETS,
  isDeletionConfirmed,
  isProtectedAccountEmail,
} from "@/lib/account-deletion";

// Self-service account deletion (reference 56, item 5).
// context.userId comes from the verified JWT claims (requireSupabaseAuth),
// never from the payload, so nobody can delete another person's account
// here. Rows are deleted table by table with the service-role client
// (most live public tables have no FK to auth.users), reviewer links are
// nulled, storage objects under the user's own prefix are removed first
// (best-effort), and the auth user is deleted LAST. If a row deletion
// fails, the sign-in still exists. The founder/admin account is refused.

const ADMIN_FALLBACK = "ayindeadebola9@gmail.com";

async function collectPaths(admin: any, bucket: string, prefix: string, out: string[]): Promise<void> {
  const { data, error } = await admin.storage.from(bucket).list(prefix, { limit: 1000 });
  if (error || !Array.isArray(data)) return;
  for (const entry of data) {
    const path = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.id === null || entry.id === undefined) {
      await collectPaths(admin, bucket, path, out);
    } else {
      out.push(path);
    }
  }
}

async function removeUserFiles(admin: any, userId: string): Promise<void> {
  for (const bucket of ACCOUNT_DELETION_STORAGE_BUCKETS) {
    try {
      const paths: string[] = [];
      await collectPaths(admin, bucket, userId, paths);
      for (let i = 0; i < paths.length; i += 100) {
        const { error } = await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
        if (error) console.error("[account-deletion] storage remove failed", bucket, error.message);
      }
    } catch (e) {
      console.error("[account-deletion] storage cleanup failed", bucket, e);
    }
  }
}

export const deleteMyAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ confirmation: z.string() }).parse(d))
  .handler(async ({ data, context }) => {
    const userId = (context as any).userId as string;
    if (!userId) throw new Error("You need to be signed in to delete your account.");
    if (!isDeletionConfirmed(data.confirmation)) {
      throw new Error("Type DELETE to confirm deleting your account.");
    }

    const admin: any = supabaseAdmin;
    const { data: me, error: meErr } = await admin.auth.admin.getUserById(userId);
    if (meErr || !me?.user) {
      throw new Error("Your sign-in could not be verified. Please sign in again and try once more.");
    }

    const allowedAdmin = (process.env.ADMIN_EMAIL || ADMIN_FALLBACK).toLowerCase().trim();
    if (isProtectedAccountEmail(me.user.email, allowedAdmin)) {
      throw new Error(
        "This is the founder/admin account, so it cannot be deleted from Settings. Keep it safe — if you truly need it removed, email support from that email.",
      );
    }

    await removeUserFiles(admin, userId);

    for (const step of ACCOUNT_DELETION_NULL_OUTS) {
      const { error } = await admin.from(step.table).update({ [step.column]: null }).eq(step.column, userId);
      if (error) {
        throw new Error(
          "Something went wrong partway through deleting your data, and your sign-in was NOT deleted. Please email support from your account email so we can finish it safely.",
        );
      }
    }

    for (const step of ACCOUNT_DELETION_STEPS) {
      const { error } = await admin.from(step.table).delete().eq(step.column, userId);
      if (error) {
        console.error("[account-deletion] row delete failed", step.table, step.column, error.message);
        throw new Error(
          "Something went wrong partway through deleting your data, and your sign-in was NOT deleted. Please email support from your account email so we can finish it safely.",
        );
      }
    }

    const { error: delErr } = await admin.auth.admin.deleteUser(userId);
    if (delErr) {
      console.error("[account-deletion] auth delete failed", delErr.message);
      throw new Error(
        "Your AugurEdu data was deleted, but removing the sign-in itself failed. Please email support from your account email so we can finish it safely.",
      );
    }

    return { deleted: true as const };
  });
