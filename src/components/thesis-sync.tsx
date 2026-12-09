import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { BookOpen, Copy, Check, Sparkles, Lock } from "lucide-react";
import { matchLibraryForText, formatCitation, type CitationFormat } from "@/lib/graduate";
import { copyText } from "@/lib/clipboard";
import { toast } from "sonner";

function todayKey() { return `augur_thesis_sync_${new Date().toISOString().slice(0, 10)}`; }
function readCount(): number { try { return Number(localStorage.getItem(todayKey()) ?? 0) || 0; } catch { return 0; } }
function bump(): number { try { const n = readCount() + 1; localStorage.setItem(todayKey(), String(n)); return n; } catch { return 1; } }

export function ThesisSync({ isPremium = false }: { isPremium?: boolean }) {
  const [text, setText] = useState("");
  const [fmt, setFmt] = useState<CitationFormat>("apa");
  const [results, setResults] = useState<Array<{ entry: any; score: number; why: string[] }>>([]);
  const [used, setUsed] = useState(() => readCount());
  const [copied, setCopied] = useState<string | null>(null);
  const freeLeft = Math.max(0, 3 - used);
  const allText = useMemo(() => results.map((r) => formatCitation(r.entry, fmt)).join("\n"), [results, fmt]);

  function sync() {
    if (!text.trim()) { toast.error("Paste a paragraph or chapter first."); return; }
    if (!isPremium && used >= 3) { toast.error("Free demo used up — 3 syncs/day. Upgrade for unlimited."); return; }
    const hits = matchLibraryForText(text, 5);
    if (!hits.length) { toast.error("No matching library entries — try adding course codes or topic words."); return; }
    if (!isPremium) setUsed(bump());
    setResults(hits);
    toast.success(`Synced ${hits.length} library references`);
  }
  async function copyOne(id: string, snippet: string) {
    const ok = await copyText(snippet);
    if (ok) { setCopied(id); toast.success("Copied"); setTimeout(() => setCopied(null), 1600); }
    else toast.error("Copy failed — long-press the text");
  }
  return (
    <div className="w-full min-w-0 rounded-2xl border border-border bg-card p-4 text-card-foreground">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-sm font-semibold"><BookOpen className="h-4 w-4 text-primary" /> Thesis reference sync</h3>
          <p className="mt-1 break-words text-xs text-muted-foreground">Paste a paragraph or chapter. We match it to real Augur /courses library entries and format the bibliography — never fake sources.</p>
        </div>
        {!isPremium && <span className="shrink-0 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-600 dark:text-amber-400">{freeLeft}/3 free today</span>}
      </div>
      <label className="mt-3 block min-w-0">
        <span className="sr-only">Draft paragraph or chapter text</span>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="Paste your draft paragraph or chapter text here… (mention course codes like CSC 801 or topic words like data structures, algorithms, research methods)"
          className="min-h-[110px] w-full min-w-0 select-text resize-y rounded-xl border border-border bg-background/60 px-3 py-2.5 text-sm leading-relaxed outline-none focus:border-primary" style={{ WebkitTouchCallout: "default" } as React.CSSProperties} />
      </label>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="flex rounded-full border border-border p-1" role="group" aria-label="Citation format">
          {(["apa", "ieee"] as const).map((f) => (
            <button key={f} type="button" onClick={() => setFmt(f)} className={`min-h-[44px] rounded-full px-4 text-xs font-semibold ${fmt === f ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{f === "apa" ? "APA" : "IEEE"}</button>
          ))}
        </div>
        <button type="button" onClick={sync} className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground sm:flex-none sm:px-6">
          <Sparkles className="h-4 w-4" /> Sync references
        </button>
      </div>
      {!isPremium && used >= 3 && (
        <p className="mt-2 flex items-center gap-1.5 break-words text-xs text-amber-600 dark:text-amber-300"><Lock className="h-3.5 w-3.5 shrink-0" /> Free demo used up. <Link to="/pricing" className="font-semibold underline underline-offset-2">Upgrade for unlimited</Link></p>
      )}
      {results.length > 0 && (
        <div className="mt-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Bibliography · {fmt === "apa" ? "APA" : "IEEE"} · {results.length} found</p>
            <button type="button" onClick={() => copyOne("all", allText)} className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium">
              {copied === "all" ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied === "all" ? "Copied" : "Copy all"}
            </button>
          </div>
          <ol className="space-y-2">
            {results.map((r, i) => {
              const citation = formatCitation(r.entry, fmt);
              return (
                <li key={r.entry.id} className="min-w-0 rounded-xl border border-border/70 bg-background/50 p-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="rounded-md bg-primary/10 px-2 py-0.5 font-semibold text-primary">{r.entry.code}</span>
                    <span className="min-w-0 break-words font-medium">{r.entry.title}</span>
                    {r.entry.curated && <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-emerald-600 dark:text-emerald-400">Curated</span>}
                  </div>
                  <p className="mt-1.5 min-w-0 select-text break-words text-xs leading-relaxed text-muted-foreground" style={{ WebkitTouchCallout: "default" } as React.CSSProperties}>{citation}</p>
                  <p className="mt-1 break-words text-[11px] text-muted-foreground/80">Matched: {r.why.join(" · ")}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Link to="/library/$itemId" params={{ itemId: r.entry.id }} className="inline-flex min-h-[44px] items-center rounded-full bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary">Open in library →</Link>
                    <button type="button" onClick={() => copyOne(r.entry.id, citation)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium">
                      {copied === r.entry.id ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied === r.entry.id ? "Copied" : "Copy"}
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="break-words text-[11px] text-muted-foreground">Every entry links to its real /library page. If a code isn't in Augur yet, no citation is invented.</p>
        </div>
      )}
    </div>
  );
}
