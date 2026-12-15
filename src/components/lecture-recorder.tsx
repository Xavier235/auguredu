import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { toast } from "sonner";

/**
 * Lecture recorder: record + live transcript (Web Speech where available).
 * If speech recognition is unavailable/blocked, the student types or pastes
 * the transcript — the recorder never blocks studying.
 * "Send to chat" drops the text into the Augur composer for a summary.
 */
export function LectureRecorder({ onTranscript }: { onTranscript: (text: string) => void }) {
  const [recording, setRecording] = useState(false);
  const [live, setLive] = useState("");
  const [manual, setManual] = useState("");
  const recRef = useRef<MediaRecorder | null>(null);
  const srRef = useRef<any | null>(null);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.stream?.getTracks?.().forEach((t: any) => t.stop());
      } catch {}
      try {
        srRef.current?.stop?.();
      } catch {}
    };
  }, []);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      recRef.current = rec;
      rec.start();
      setRecording(true);
      const Ctor = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (Ctor) {
        try {
          const sr = new Ctor();
          sr.lang = "en-NG";
          sr.continuous = true;
          sr.interimResults = true;
          sr.onresult = (e: any) => {
            let t = "";
            for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
            setLive(t);
          };
          sr.onerror = () => {};
          sr.start();
          srRef.current = sr;
        } catch {}
      } else {
        toast("Live transcription is not available here — type or paste the transcript below. Recording still works.");
      }
    } catch {
      toast.error("Microphone blocked — type or paste the transcript instead. Text always works.");
    }
  }

  function stop() {
    try {
      recRef.current?.stop();
    } catch {}
    recRef.current = null;
    try {
      srRef.current?.stop?.();
    } catch {}
    setRecording(false);
  }

  const text = manual.trim() || live.trim();
  return (
    <div className="rounded-2xl border border-border/60 bg-card/60 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm font-semibold">Lecture recorder</span>
        <span className="text-[11px] text-muted-foreground">Record → transcribed notes → send to Augur.</span>
        {recording ? (
          <button onClick={stop} className="inline-flex items-center gap-1 rounded-full bg-rose-500 px-3 py-1 text-xs font-semibold text-white">
            <Square className="h-3 w-3" /> Stop
          </button>
        ) : (
          <button onClick={start} className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground">
            <Mic className="h-3 w-3" /> Start recording
          </button>
        )}
      </div>
      {recording && (
        <p className="mt-2 text-xs text-muted-foreground">
          {live ? `Live: ${live}` : "Listening… speak into the mic. Nothing blocks you if transcription is unavailable."}
        </p>
      )}
      <textarea aria-label="Lecture transcript"
        value={manual}
        onChange={(e) => setManual(e.target.value)}
        placeholder="Paste or type your lecture transcript here (fallback when mic/transcription is blocked)"
        className="mt-2 w-full rounded-xl border border-border/60 bg-background/50 p-2 text-sm outline-none"
        rows={3}
      />
      <button
        disabled={!text}
        onClick={() => onTranscript(text + "\n\nTurn this lecture into structured notes: key points, definitions, formulas and likely exam questions.")}
        className="mt-2 rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-50"
      >
        Send transcript to Augur
      </button>
    </div>
  );
}
