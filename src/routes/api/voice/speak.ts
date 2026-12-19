import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { AI_BUSY_MESSAGE } from "@/lib/ai-retry";

async function requireUser(request: Request) {
  const auth = request.headers.get("authorization") ?? "";
  const token = auth.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  const supabase = createClient(
    process.env["SUPABASE_URL"]!,
    process.env["SUPABASE_PUBLISHABLE_KEY"] ?? process.env["SUPABASE_ANON_KEY"]!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

// Keep each request comfortably under the model's input limit.
function firstChunk(text: string, maxWords = 350) {
  const words = text.match(/\S+/g) ?? [];
  if (words.length <= maxWords) return text;
  return words.slice(0, maxWords).join(" ");
}

export const Route = createFileRoute("/api/voice/speak")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await requireUser(request);
        if (!user) return new Response("Unauthorized", { status: 401 });

        const body = (await request.json().catch(() => ({}))) as { text?: string; voice?: string };
        const raw = (body.text ?? "").trim();
        if (!raw) {
          return new Response(JSON.stringify({ error: "Nothing to read out." }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }

        // Direct Gemini TTS (GEMINI_API_KEY).
        // NOTE: gemini-2.5-flash-preview-tts is under the same 2.5 new-user
        // restriction as the text models; current TTS model verified in docs.
        // Still needs a live read-aloud to confirm for this key.
        const geminiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
        if (!geminiKey) {
          console.error("[voice/speak] GEMINI_API_KEY/GOOGLE_API_KEY is not configured");
          return new Response(JSON.stringify({ error: AI_BUSY_MESSAGE }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          });
        }
        const voiceName = body.voice === "professor" ? "Kore" : "Aoede";
        let res: Response;
        try {
          res = await fetch(
            "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:generateContent",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "x-goog-api-key": geminiKey,
              },
              body: JSON.stringify({
                contents: [
                  {
                    role: "user",
                    parts: [
                      {
                        text: `Speak warmly and clearly, like a friendly Nigerian university lecturer explaining to a student. Moderate pace. Style: ${voiceName}. Read this aloud: ${firstChunk(raw)}`,
                      },
                    ],
                  },
                ],
                generationConfig: {
                  responseModalities: ["AUDIO"],
                  speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName } } },
                },
              }),
            },
          );
        } catch (err: any) {
          console.error("[voice/speak] provider network failure:", String(err?.message ?? err).slice(0, 200));
          return new Response(JSON.stringify({ error: AI_BUSY_MESSAGE }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          });
        }

        if (!res.ok) {
          const detail = await res.text().catch(() => "");
          console.error("[voice/speak] provider failed", res.status, detail.slice(0, 200));
          return new Response(JSON.stringify({ error: AI_BUSY_MESSAGE }), {
            status: res.status === 429 || res.status >= 500 ? 503 : 502,
            headers: { "Content-Type": "application/json" },
          });
        }

        const payload: any = await res.json().catch(() => ({}));
        const audioPart = (payload?.candidates?.[0]?.content?.parts ?? []).find(
          (x: any) => x?.inlineData?.data,
        );
        if (!audioPart) {
          return new Response(JSON.stringify({ error: "Voice returned no audio." }), {
            status: 502,
            headers: { "Content-Type": "application/json" },
          });
        }
        const audioBytes = Buffer.from(audioPart.inlineData.data, "base64");
        const outType = audioPart.inlineData.mimeType || "audio/mpeg";
        return new Response(audioBytes, {
          headers: { "Content-Type": outType, "Cache-Control": "no-store" },
        });
      },
    },
  },
});
