// Chat attachment URLs are signed links that expire after about an hour.
// The durable fact is the storage path inside the private chat-uploads
// bucket, never the signed URL itself, so every read re-signs server-side
// from the stored path. Pure helpers only: the caller injects the signer
// (a Supabase storage call on the server), which keeps this testable and
// keeps ownership checks here instead of trusting a client-supplied URL.

export type StoredChatAttachment = {
  url: string;
  name: string;
  mimeType: string;
  /** Storage path inside chat-uploads, e.g. "<userId>/<uuid>.pdf". */
  path?: string;
};

/**
 * Recover the storage path from a previously signed chat-uploads URL.
 * Signed URLs look like:
 *   {SUPABASE_URL}/storage/v1/object/sign/chat-uploads/{path}?token=...
 * Returns null for anything that is not a chat-uploads signed URL.
 */
export function parseChatUploadPathFromSignedUrl(url: string | null | undefined): string | null {
  const value = (url ?? "").trim();
  if (!value) return null;
  const marker = "/chat-uploads/";
  const at = value.indexOf(marker);
  if (at < 0) return null;
  let rest = value.slice(at + marker.length);
  const queryAt = rest.indexOf("?");
  if (queryAt >= 0) rest = rest.slice(0, queryAt);
  const hashAt = rest.indexOf("#");
  if (hashAt >= 0) rest = rest.slice(0, hashAt);
  rest = rest.trim();
  if (!rest) return null;
  try {
    return decodeURIComponent(rest);
  } catch {
    return rest;
  }
}

/**
 * The path worth re-signing, or null when this requester must not get a
 * fresh URL: either no path can be found, or the path belongs to a
 * different user (paths are stored as "{userId}/...").
 */
export function ownedChatAttachmentPath(att: StoredChatAttachment, userId: string): string | null {
  const path = (att.path ?? "").trim() || parseChatUploadPathFromSignedUrl(att.url);
  if (!path) return null;
  if (!userId || !path.startsWith(`${userId}/`)) return null;
  return path;
}

export type AttachmentSigner = (path: string) => Promise<string | null>;

/**
 * Give every stored attachment a fresh signed URL for its owner.
 * - Newer rows carry `path`; older rows are recovered from the stored
 *   signed URL so history keeps working after the first hour.
 * - An attachment owned by someone else is refused: the signer is never
 *   called for it and its URL is blanked, never passed through.
 * - If signing fails the stored URL is kept as a fallback (it may still
 *   be inside its hour), and anything that is not a chat-uploads URL at
 *   all is left untouched for backwards compatibility.
 */
export async function resignStoredAttachments(
  attachments: StoredChatAttachment[] | null | undefined,
  userId: string,
  sign: AttachmentSigner,
): Promise<StoredChatAttachment[]> {
  if (!Array.isArray(attachments) || attachments.length === 0) return [];
  return Promise.all(
    attachments.map(async (att) => {
      const path = ownedChatAttachmentPath(att, userId);
      if (!path) {
        const looksLikeChatUpload =
          Boolean((att.path ?? "").trim()) || parseChatUploadPathFromSignedUrl(att.url) !== null;
        if (looksLikeChatUpload) {
          return { ...att, url: "" };
        }
        return att;
      }
      const fresh = await sign(path);
      return { ...att, path, url: fresh ?? att.url };
    }),
  );
}
