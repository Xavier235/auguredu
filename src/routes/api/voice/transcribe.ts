import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";

const EXT: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mp4": "mp4",
  "audio/mpeg": "mp3",
  "audio/wav": "wav",
  "audio/x-wav": "wav",
};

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

export const Route = createFileRoute("/api/voice/transcribe")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const user = await requireUser(request);
        if (!user) return new Response("Unauthorized", { status: 401 });

        const form = await request.formData();
        const audio = form.get("audio");
        if (!(audio instanceof File)) {
          return new Response(JSON.stringify({ error: "No audio uploaded" }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (audio.size < 1024) {
          return new Response(JSON.stringify({ error: "Recording was too short — please try again." }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (audio.size > 20 * 1024 * 1024) {
          return new Response(JSON.stringify({ error: "Recording too long (max 20 MB)." }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }

        const base = (audio.type || "audio/webm").split(";")[0];
        void EXT[base];

        // Direct Gemini transcription (GEMINI_API_KEY) — replaces the Lovable gateway.
        const geminiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || "").trim();
        if (!geminiKey) {
          return new Response(JSON.stringify({ error: "GEMINI_API_KEY not configured" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
        const audioBytes = Buffer.from(await audio.arrayBuffer());
        const geminiRes = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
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
                      inlineData: {
                        mimeType: base || "audio/webm",
                        data: audioBytes.toString("base64"),
                      },
                    },
                    { text: "Transcribe this audio verbatim. Return only the transcript text, no timestamps, no commentary." },
                  ],
                },
              ],
              generationConfig: { temperature: 0 },
            }),
          },
        );
        const geminiText = await geminiRes.text().catch(() => "");
        if (!geminiRes.ok) {
          console.error("Transcription failed", geminiRes.status, geminiText);
          return new Response(JSON.stringify({ error: `Transcription failed (${geminiRes.status})`, detail: geminiText }), {
            status: geminiRes.status,
            headers: { "Content-Type": "application/json" },
          });
        }
        let transcribed = "";
        try {
          const parsed: any = JSON.parse(geminiText);
          const parts = parsed?.candidates?.[0]?.content?.parts ?? [];
          transcribed = parts.map((x: any) => (typeof x?.text === "string" ? x.text : "")).join("");
        } catch {
          transcribed = geminiText;
        }
        return new Response(JSON.stringify({ text: transcribed }), {
          headers: { "Content-Type": "application/json" },
        });
      },
    },
  },
});
