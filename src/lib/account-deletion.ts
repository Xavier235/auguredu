/**
 * Self-service account deletion plan (reference 56, item 5).
 *
 * Pure data + guards only — the executing server function lives in
 * account-deletion.functions.ts. Keeping the plan here means tests can
 * pin the exact table order without a database.
 *
 * Why explicit tables: live AugurEdu public tables mostly have NO
 * foreign key to auth.users (verified in information_schema, 21 Dec
 * 2026 — only a handful of public-to-public FKs exist), so deleting
 * the auth user alone would orphan profile/chat/wallet rows. The
 * server function therefore deletes this user's rows table by table
 * with the service-role client, nulls reviewer references, removes
 * storage objects under the user's own prefix in every bucket the app
 * uploads to, and only then deletes the auth user.
 */

export const ACCOUNT_DELETION_CONFIRMATION = "DELETE";

/** Exact confirmation word required from the signed-in user. */
export function isDeletionConfirmed(value: unknown): boolean {
  return typeof value === "string" && value.trim() === ACCOUNT_DELETION_CONFIRMATION;
}

/** The founder/admin account must never be self-deleted from Settings. */
export function isProtectedAccountEmail(email: unknown, adminEmail: unknown): boolean {
  if (typeof email !== "string" || typeof adminEmail !== "string") return false;
  const a = email.trim().toLowerCase();
  const b = adminEmail.trim().toLowerCase();
  return a.length > 0 && b.length > 0 && a === b;
}

export type AccountDeletionStep = {
  table: string;
  /** Column holding the account's user id (profiles is keyed by `id`). */
  column: string;
};

/**
 * Reviewer references pointing AT the deleting user from other
 * people's rows: unlink them instead of deleting those rows.
 */
export const ACCOUNT_DELETION_NULL_OUTS: AccountDeletionStep[] = [
  { table: "notes_market_listings", column: "reviewed_by" },
  { table: "notes_market_listings", column: "verified_by" },
  { table: "payment_requests", column: "reviewed_by" },
];

/**
 * Ordered row deletions for one user id. Children before parents for
 * the public-to-public FKs that do exist (chat_threads ->
 * chat_messages_v2, study_groups -> members/messages,
 * notes_market_listings -> purchases, note_requests -> responses).
 * profiles goes last among public rows.
 */
export const ACCOUNT_DELETION_STEPS: AccountDeletionStep[] = [
  { table: "chat_messages_v2", column: "user_id" },
  { table: "chat_messages", column: "user_id" },
  { table: "chat_threads", column: "user_id" },
  { table: "study_group_messages", column: "user_id" },
  { table: "study_group_members", column: "user_id" },
  { table: "direct_messages", column: "sender_id" },
  { table: "direct_messages", column: "recipient_id" },
  { table: "notifications", column: "user_id" },
  { table: "blocked_users", column: "blocker_id" },
  { table: "blocked_users", column: "blocked_id" },
  { table: "chat_moderation_events", column: "user_id" },
  { table: "note_request_responses", column: "seller_id" },
  { table: "note_request_dismissals", column: "user_id" },
  { table: "note_requests", column: "requester_id" },
  { table: "notes_market_purchases", column: "buyer_id" },
  { table: "notes_market_listings", column: "seller_id" },
  { table: "wallet_transactions", column: "user_id" },
  { table: "wallet_audit_log", column: "user_id" },
  { table: "wallet_security_alerts", column: "blocked_user_id" },
  { table: "withdrawal_requests", column: "user_id" },
  { table: "user_wallets", column: "user_id" },
  { table: "payment_requests", column: "user_id" },
  { table: "beat_augur_attempts", column: "user_id" },
  { table: "beat_augur_daily", column: "user_id" },
  { table: "beat_leaderboard_payouts", column: "user_id" },
  { table: "quest_attempts", column: "user_id" },
  { table: "quest_claims", column: "user_id" },
  { table: "quest_completions", column: "user_id" },
  { table: "quest_progress", column: "user_id" },
  { table: "quest_leaderboard_payouts", column: "user_id" },
  { table: "exam_attempts", column: "user_id" },
  { table: "exam_live_questions", column: "user_id" },
  { table: "feature_usage", column: "user_id" },
  { table: "usage_counters", column: "user_id" },
  { table: "library_reads", column: "user_id" },
  { table: "flashcards", column: "user_id" },
  { table: "pdf_documents", column: "user_id" },
  { table: "predictions", column: "user_id" },
  { table: "push_subscriptions", column: "user_id" },
  { table: "reminders", column: "user_id" },
  { table: "study_profiles", column: "user_id" },
  { table: "study_groups", column: "created_by" },
  { table: "user_memory", column: "user_id" },
  { table: "user_roles", column: "user_id" },
  { table: "user_xp", column: "user_id" },
  { table: "xp_events", column: "user_id" },
  { table: "profiles", column: "id" },
];

/**
 * Every bucket the app uploads to stores objects under a
 * `${userId}/...` prefix (verified in upload call sites), so removing
 * that prefix per bucket removes the account's files.
 */
export const ACCOUNT_DELETION_STORAGE_BUCKETS = [
  "avatars",
  "campus-images",
  "chat-uploads",
  "note-attachments",
  "receipts",
] as const;
