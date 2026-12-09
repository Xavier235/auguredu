import { supabase } from "@/integrations/supabase/client";

/**
 * Avatars are stored in the private `avatars` bucket under `${userId}/...`.
 * `avatar_url` on the profile may be either:
 *   - a full http(s) URL (e.g. from Google OAuth) — used as-is
 *   - a storage path inside the bucket — resolved to a signed URL
 *
 * EVERY surface that shows a photo must go through resolveAvatarUrl(s):
 * the raw value is usually a bucket path, so using it straight as an
 * <img src> loads a relative URL and 404s (broken/blank avatar).
 */

/** Short stable cache-bust token so a re-uploaded photo refreshes everywhere. */
function bustToken(key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

/** Append a cache-bust query param (keeps any existing signed-URL params). */
export function cacheBustAvatarUrl(url: string, key?: string): string {
  if (!url) return url;
  const v = bustToken(key || url);
  return url.includes("?") ? `${url}&v=${v}` : `${url}?v=${v}`;
}

export async function resolveAvatarUrl(value: string | null | undefined): Promise<string | null> {
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) return cacheBustAvatarUrl(value, value);
  const { data, error } = await supabase.storage
    .from("avatars")
    .createSignedUrl(value, 60 * 60); // 1h
  if (error) return null;
  return cacheBustAvatarUrl(data.signedUrl, value);
}

/**
 * Batch-resolve many raw avatar values in ONE storage call.
 * Returns a Map keyed by the original value. Full URLs pass through
 * (cache-busted); storage paths become signed URLs.
 */
export async function resolveAvatarUrls(
  values: (string | null | undefined)[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const paths: string[] = [];
  for (const v of values) {
    if (!v || out.has(v)) continue;
    if (/^https?:\/\//i.test(v)) out.set(v, cacheBustAvatarUrl(v, v));
    else paths.push(v);
  }
  if (paths.length) {
    const { data, error } = await (supabase.storage.from("avatars") as any).createSignedUrls(paths, 60 * 60);
    if (!error && Array.isArray(data)) {
      for (let i = 0; i < paths.length; i++) {
        const signed = data[i]?.signedUrl;
        if (signed) out.set(paths[i], cacheBustAvatarUrl(signed, paths[i]));
      }
    } else {
      // Fallback: resolve one by one.
      for (const pp of paths) {
        const u = await resolveAvatarUrl(pp);
        if (u) out.set(pp, u);
      }
    }
  }
  return out;
}

export async function uploadAvatar(userId: string, file: File): Promise<string> {
  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${userId}/avatar-${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from("avatars")
    .upload(path, file, { upsert: true, contentType: file.type || "image/png" });
  if (error) throw error;
  return path;
}
