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

export const GEMINI_FAST_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_PRO_MODEL = "gemini-3.8-flash";

const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

function apiKey(): string {
  const key = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
  if (!key) throw new Error("Missing GEMINI_API_KEY");
  return key;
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
      try {
        const res = await fetch(url);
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
      try {
        const res = await fetch(url);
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

  const res = await fetch(`${GEMINI_BASE}/${encodeURIComponent(id)}:generateContent`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": key,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    if (res.status === 429) throw new Error("AI is busy — please try again in a moment.");
    if (res.status === 400 && /API key not valid/i.test(text)) {
      throw new Error("Missing GEMINI_API_KEY");
    }
    if (res.status === 404) {
      throw new Error(`AI model not found (${res.status}): ${text.slice(0, 200)}`);
    }
    throw new Error(`AI error (${res.status}): ${text.slice(0, 200)}`);
  }

  const data: any = await res.json().catch(() => ({}));
  const out = extractText(data);
  if (!out) {
    const finish = data?.candidates?.[0]?.finishReason;
    if (finish) throw new Error(`AI returned no text (${finish}).`);
    throw new Error("AI returned no text.");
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
