import { useState } from "react";
import { FlaskConical, Copy, Check, Sparkles } from "lucide-react";
import { analyzeComplexity, CODE_EXAMPLE, type ComplexityResult } from "@/lib/graduate";
import { copyText } from "@/lib/clipboard";
import { toast } from "sonner";

export function CodeChecker() {
  const [code, setCode] = useState("");
  const [result, setResult] = useState<ComplexityResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [askingAi, setAskingAi] = useState(false);
  const [aiNote, setAiNote] = useState("");

  function analyze() {
    const src = code.trim() ? code : CODE_EXAMPLE;
    if (!code.trim()) setCode(CODE_EXAMPLE);
    setResult(analyzeComplexity(src));
    setAiNote("");
  }
  async function copyChecklist() {
    if (!result) return;
    const lines = [
      `Overall: ${result.overall}`,
      `Time: ${result.time} · Space: ${result.space}`,
      ...result.flags.map((f) => `- ${f}`),
      ...result.lines.map((l) => `Line ${l.line}: ${l.issues.join("; ")} — ${l.suggestion}`),
    ].join("\n");
    const ok = await copyText(lines);
    if (ok) { setCopied(true); toast.success("Copied checklist"); setTimeout(() => setCopied(false), 1600); }
    else toast.error("Copy failed — long-press the text");
  }
  return (
    <div className="w-full min-w-0 rounded-2xl border border-border bg-card p-4 text-card-foreground">
      <h3 className="flex items-center gap-2 text-sm font-semibold"><FlaskConical className="h-4 w-4 text-primary" /> Code complexity checker</h3>
      <p className="mt-1 break-words text-xs text-muted-foreground">Paste a programming assignment or algorithm design. We check loops, nesting, recursion and sorts line-by-line — before you submit.</p>
      <label className="mt-3 block min-w-0">
        <span className="sr-only">Paste code or algorithm design</span>
        <textarea value={code} onChange={(e) => setCode(e.target.value)} rows={7} spellCheck={false} placeholder="Paste code here… (empty? tap Check and we load an example)"
          className="min-h-[140px] w-full min-w-0 select-text resize-y rounded-xl border border-border bg-background/60 px-3 py-2.5 font-mono text-xs leading-relaxed outline-none focus:border-primary" style={{ WebkitTouchCallout: "default" } as React.CSSProperties} />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" onClick={analyze} className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground sm:flex-none sm:px-6">
          <Sparkles className="h-4 w-4" /> Check complexity
        </button>
        <button type="button" onClick={() => { setCode(CODE_EXAMPLE); setResult(analyzeComplexity(CODE_EXAMPLE)); }} className="inline-flex min-h-[44px] shrink-0 items-center rounded-full border border-border px-4 text-xs font-medium text-muted-foreground">Load example</button>
      </div>
      {result && (
        <div className="mt-4 min-w-0">
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 break-words text-sm font-semibold">Overall: <span className="text-primary">{result.overall}</span></p>
            <button type="button" onClick={copyChecklist} className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-full border border-border px-3 py-1.5 text-xs font-medium">{copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy checklist"}</button>
          </div>
          <p className="mt-1 break-words text-xs text-muted-foreground">Space: {result.space}</p>
          <ul className="mt-2 space-y-1.5">
            {result.flags.map((f, i) => <li key={i} className="min-w-0 break-words rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">{f}</li>)}
          </ul>
          <ol className="mt-3 space-y-2">
            {result.lines.map((l) => (
              <li key={l.line} className="min-w-0 rounded-xl border border-border/70 bg-background/50 p-3">
                <p className="min-w-0 break-words text-[11px] font-semibold text-muted-foreground">Line {l.line}</p>
                <code className="mt-1 block min-w-0 break-words [overflow-wrap:anywhere] font-mono text-[11px] leading-relaxed">{l.code}</code>
                <p className="mt-1 min-w-0 select-text break-words text-xs leading-relaxed" style={{ WebkitTouchCallout: "default" } as React.CSSProperties}>{l.issues.join("; ")}</p>
                <p className="mt-0.5 min-w-0 break-words text-xs text-muted-foreground">{l.suggestion}</p>
              </li>
            ))}
          </ol>
          {aiNote && <p className="mt-3 min-w-0 select-text whitespace-pre-wrap break-words rounded-xl bg-primary/10 p-3 text-xs leading-relaxed" style={{ WebkitTouchCallout: "default" } as React.CSSProperties}>{aiNote}</p>}
        </div>
      )}
    </div>
  );
}
