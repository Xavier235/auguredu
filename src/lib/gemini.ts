/**
 * Direct Google Gemini server helper.
 *
 * Env: GEMINI_API_KEY (server-only; also accepts GOOGLE_API_KEY as fallback).
 * Models (direct API names, per Google AI docs — 2.5 deprecated):
 * - Fast: gemini-3.5-flash-lite (docs replacement for gemini-2.5-flash; live
 *   404 "no longer available to new users" confirms 2.5 is restricted)
 * - Deep / Professor: gemini-3.8-flash (docs replacement for gemini-2.5-pro;
 *   no gemini-3.5-pro exists)
 *
 * The old gateway-router ids ("google/gemini-3.6-flash",
 * "google/gemini-3.1-pro-preview") are NOT valid on the direct API,
 * so we map them to stable direct names here.
 */

import { AI_BUSY_MESSAGE, AI_NO_ANSWER_MESSAGE } from "@/lib/ai-retry";

export { AI_BUSY_MESSAGE, AI_NO_ANSWER_MESSAGE };

export const GEMINI_FAST_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_PRO_MODEL = "gemini-3.8-flash";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

function apiKey(): string {
  const key = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
  if (!key) {
    // Env-name-only server log; the thrown message is user-safe and carries
    // no provider detail, status code or configuration text.
    console.error("[gemini] GEMINI_API_KEY/GOOGLE_API_KEY is not configured");
    throw new Error(AI_BUSY_MESSAGE);
  }
  return key;
}

const TRANSIENT_STATUSES = new Set([429, 500, 502, 503, 504]);
const RETRY_DELAY_MS = 600;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function modelId(model: string): string {
  // Normalise any leftover router-style ids ("google/…") to direct names.
  const m = model.trim();
  if (m === "google/gemini-3.6-flash" || m === "google/gemini-3-flash" || m === "gemini-2.5-flash") return GEMINI_FAST_MODEL;
  if (m === "google/gemini-3.1-pro-preview" || m === "google/gemini-3-pro" || m === "gemini-2.5-pro") return GEMINI_PRO_MODEL;
  if (m.startsWith("google/")) return m.replace("google/", "");
  return m;
}

export type ChatPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } }
  | { type: "file"; file: { filename: string; file_data: string } }
  | Record<string, unknown>;

export type ChatMsg = {
  role: "system" | "user" | "assistant";
  content: string | Array<Record<string, unknown>>;
};

// SSRF guard: attachment URLs are fetched server-side below, so only links
// to AugurEdu's own Supabase storage may ever be followed. Anything else (a
// crafted URL pointing at an internal address or a third-party host) is
// treated as unreadable and never fetched. Redirects are refused too, so a
// storage link cannot bounce the server somewhere else.
function isAllowedAttachmentUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && u.hostname.endsWith(".supabase.co");
  } catch {
    return false;
  }
}

async function toGeminiParts(content: string | Array<Record<string, unknown>>): Promise<Array<Record<string, unknown>>> {
  if (typeof content === "string") return [{ text: content }];
  const parts: Array<Record<string, unknown>> = [];
  for (const p of content) {
    const type = (p as any).type;
    if (type === "text" && typeof (p as any).text === "string") {
      parts.push({ text: (p as any).text });
      continue;
    }
    if (type === "image_url") {
      const url = (p as any).image_url?.url as string | undefined;
      if (!url) continue;
      if (!isAllowedAttachmentUrl(url)) {
        parts.push({ text: "[An image was attached but could not be read.]" });
        continue;
      }
      try {
        const res = await fetch(url, { redirect: "error" });
        if (!res.ok) throw new Error(`image fetch ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        const mime = res.headers.get("content-type")?.split(";")[0] || "image/png";
        parts.push({ inlineData: { mimeType: mime, data: buf.toString("base64") } });
      } catch {
        parts.push({ text: "[An image was attached but could not be read.]" });
      }
      continue;
    }
    if (type === "file") {
      const url = (p as any).file?.file_data as string | undefined;
      const name = (p as any).file?.filename as string | undefined;
      if (!url) continue;
      if (!isAllowedAttachmentUrl(url)) {
        parts.push({ text: `[File "${name ?? "attachment"}" attached but could not be read.]` });
        continue;
      }
      try {
        const res = await fetch(url, { redirect: "error" });
        if (!res.ok) throw new Error(`file fetch ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        const mime = res.headers.get("content-type")?.split(";")[0] || "application/pdf";
        // Inline PDFs/images; other types degrade to a placeholder.
        if (mime.startsWith("image/") || mime === "application/pdf") {
          parts.push({ inlineData: { mimeType: mime, data: buf.toString("base64") } });
        } else {
          parts.push({ text: `[File "${name ?? "attachment"}" attached — contents not inlined for this format.]` });
        }
      } catch {
        parts.push({ text: `[File "${name ?? "attachment"}" attached but could not be read.]` });
      }
      continue;
    }
    // Unknown part — ignore.
  }
  if (parts.length === 0) parts.push({ text: "" });
  return parts;
}

function extractText(data: any): string {
  const candidates = data?.candidates ?? [];
  const parts: string[] = [];
  for (const c of candidates) {
    const pieces = c?.content?.parts ?? [];
    for (const p of pieces) {
      if (typeof p?.text === "string") parts.push(p.text);
    }
  }
  return parts.join("");
}

/**
 * Call Gemini with OpenAI-style messages (system first, then user/assistant turns).
 * Returns plain text.
 */
export async function callGemini(
  messages: ChatMsg[],
  model: string = GEMINI_FAST_MODEL,
  opts?: { maxTokens?: number },
): Promise<string> {
  const key = apiKey();
  const id = modelId(model);

  const systemTexts: string[] = [];
  const contents: Array<{ role: string; parts: Array<Record<string, unknown>> }> = [];

  for (const msg of messages) {
    if (msg.role === "system") {
      const parts = await toGeminiParts(String(msg.content as any));
      for (const p of parts) {
        if (typeof p.text === "string") systemTexts.push(p.text);
      }
      continue;
    }
    const role = msg.role === "assistant" ? "model" : "user";
    const parts = await toGeminiParts(msg.content as any);
    contents.push({ role, parts });
  }

  const generationConfig: Record<string, unknown> = { temperature: 0.7 };
  if (opts?.maxTokens && opts.maxTokens > 0) generationConfig.maxOutputTokens = opts.maxTokens;
  const body: Record<string, unknown> = {
    contents,
    generationConfig,
  };
  if (systemTexts.length > 0) {
    body.systemInstruction = { parts: [{ text: systemTexts.join("\n\n") }] };
  }

  // One bounded retry for transient provider failures (429/5xx such as a
  // 503 high-demand spike, or a network error). The request body is already
  // built, so retrying here cannot duplicate saved chat turns or spend
  // per-message quota twice — callers save/charge once, outside this helper.
  // Provider status/body detail is logged server-side only; callers (and
  // therefore students) only ever receive the friendly busy message.
  let data: any;
  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${GEMINI_BASE}/${encodeURIComponent(id)}:generateContent`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": key,
        },
        body: JSON.stringify(body),
      });
    } catch (err: any) {
      console.error(
        `[gemini] ${id} network failure (attempt ${attempt + 1}): ${String(err?.message ?? err).slice(0, 200)}`,
      );
      if (attempt === 0) {
        await sleep(RETRY_DELAY_MS);
        continue;
      }
      throw new Error(AI_BUSY_MESSAGE);
    }

    if (res.ok) {
      data = await res.json().catch(() => ({}));
      break;
    }

    const text = await res.text().catch(() => "");
    console.error(
      `[gemini] ${id} failed status=${res.status} (attempt ${attempt + 1}): ${text.slice(0, 200)}`,
    );
    if (TRANSIENT_STATUSES.has(res.status) && attempt === 0) {
      await sleep(RETRY_DELAY_MS);
      continue;
    }
    throw new Error(AI_BUSY_MESSAGE);
  }

  const out = extractText(data);
  if (!out) {
    const finish = data?.candidates?.[0]?.finishReason;
    console.error(`[gemini] ${id} returned no text (finish=${String(finish ?? "unknown")})`);
    throw new Error(AI_NO_ANSWER_MESSAGE);
  }
  return out;
}

/** Convenience one-shot (system + single user prompt), mirroring the old ask(). */
export async function geminiText(system: string, user: string, model: string = GEMINI_FAST_MODEL): Promise<string> {
  return callGemini(
    [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    model,
  );
}
