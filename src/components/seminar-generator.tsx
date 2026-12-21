import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Presentation, Copy, Check, Download, Sparkles, Loader2 } from "lucide-react";
import { buildSlideTemplate, matchLibraryForText } from "@/lib/graduate";
import { copyText } from "@/lib/clipboard";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { buildSeminarSlides } from "@/lib/academics.functions";

type Slide = { title: string; points: string[]; notes: string };

export function SeminarGenerator() {
  const [topic, setTopic] = useState("");
  const [slides, setSlides] = useState<Slide[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const gen = useServerFn(buildSeminarSlides);

  const refs = useMemo(() => (topic.trim() ? matchLibraryForText(topic, 5).map((r) => r.entry) : []), [topic]);
  const fullText = useMemo(() => slides.map((s, i) => `Slide ${i + 1}: ${s.title}\n${s.points.map((p) => `- ${p}`).join("\n")}\nNotes: ${s.notes}`).join("\n\n"), [slides]);

  async function generate() {
    const t = topic.trim();
    if (!t) { toast.error("Type your seminar topic first."); return; }
    setLoading(true);
    try {
      const r: any = await gen({ data: { topic: t, department: "" } });
      const aiSlides = (r?.slides ?? []) as Slide[];
      if (aiSlides.length >= 8) {
        const libraryRefs = matchLibraryForText(t, 5).map((x) => x.entry);
        setSlides(aiSlides);
        toast.success(`Built ${aiSlides.length} slides${libraryRefs.length ? " with library references" : ""}`);
        return;
      }
      throw new Error("short");
    } catch {
      setSlides(buildSlideTemplate(t, refs));
      toast.success("Built 12-slide outline with library references");
    } finally { setLoading(false); }
  }
  async function copyOne(id: string, snippet: string) {
    const ok = await copyText(snippet);
    if (ok) { setCopied(id); toast.success("Copied"); setTimeout(() => setCopied(null), 1600); }
    else toast.error("Copy failed — long-press the text");
  }
  function download() {
    if (!slides.length) return;
    const blob = new Blob([fullText], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `seminar-${topic.slice(0, 40).replace(/[^\w]+/g, "-")}.txt`; a.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="w-full min-w-0 rounded-2xl border border-border bg-card p-4 text-card-foreground">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><Presentation className="h-4 w-4 text-primary" /> Seminar paper generator</h3>
      <p className="mt-1 break-words text-xs text-muted-foreground">Type your raw research topic. Get an examiner-ready 10–12 slide outline with speaker notes and real /courses references.</p>
      <label className="mt-3 block min-w-0">
        <span className="sr-only">Raw research topic</span>
        <input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="e.g. Impact of AI on Nigerian university research methods"
          className="min-h-[44px] w-full min-w-0 rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm outline-none focus:border-primary" />
      </label>
      <button type="button" onClick={generate} disabled={loading} className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-60">
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {loading ? "Generating…" : "Generate slides"}
      </button>
      {slides.length > 0 && (
        <div className="mt-4 min-w-0">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Seminar slides · {slides.length}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => copyOne("all", fullText)} className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium">{copied === "all" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied === "all" ? "Copied" : "Copy all"}</button>
              <button type="button" onClick={download} className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary"><Download className="h-3.5 w-3.5" /> Export .txt</button>
            </div>
          </div>
          <ol className="mt-3 space-y-2">
            {slides.map((s, i) => (
              <li key={i} className="min-w-0 rounded-xl border border-border/70 bg-background/50 p-3">
                <p className="min-w-0 break-words text-sm font-semibold">Slide {i + 1}: {s.title}</p>
                <ul className="mt-1.5 space-y-1">
                  {s.points.map((p, j) => <li key={j} className="min-w-0 select-text break-words text-xs leading-relaxed text-muted-foreground" style={{ WebkitTouchCallout: "default" } as React.CSSProperties}>• {p}</li>)}
                </ul>
                <p className="mt-2 min-w-0 select-text break-words rounded-lg bg-primary/10 p-2 text-[11px] leading-relaxed" style={{ WebkitTouchCallout: "default" } as React.CSSProperties}><span className="font-semibold">Speaker notes:</span> {s.notes}</p>
                <button type="button" onClick={() => copyOne(`s${i}`, `Slide ${i + 1}: ${s.title}\n${s.points.map((p) => `- ${p}`).join("\n")}\nNotes: ${s.notes}`)} className="mt-2 inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium">{copied === `s${i}` ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied === `s${i}` ? "Copied" : "Copy slide"}</button>
              </li>
            ))}
          </ol>
          {refs.length > 0 && (
            <p className="mt-3 break-words text-xs text-muted-foreground">References from /courses: {refs.map((r) => `${r.code} ${r.title}`).join("; ")}. <Link to="/library/$itemId" params={{ itemId: refs[0].id }} className="font-semibold text-primary underline underline-offset-2">Open first in library →</Link></p>
          )}
        </div>
      )}
    </div>
  );
}
