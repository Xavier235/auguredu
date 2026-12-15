import { useState } from "react";
import { Check } from "lucide-react";
import { copyText } from "@/lib/clipboard";

/**
 * Citation generator (client-side template, no backend):
 * APA 7th + Harvard from author / year / title. For term papers and assignments.
 */
export function CitationMaker() {
  const [author, setAuthor] = useState("");
  const [year, setYear] = useState("");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("book");
  const [copied, setCopied] = useState<string | null>(null);

  const name = author.trim() || "Author";
  const surname = name.split(/\s+/)[0] ?? "Author";
  const yr = year.trim() || "n.d.";
  const head = title.trim() || "Title";
  const where = kind === "book" ? "Nigerian University Press" : kind === "journal" ? "Journal of the Department, University of Lagos" : "Augur Library";
  const apa = `${name} (${yr}). ${head}. ${where}.`;
  const harvard = `${surname} (${yr}) ${head}. ${where}.`;

  const copy = async (key: string, text: string) => {
    const ok = await copyText(text);
    if (ok) {
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    }
  };

  const inputCls = "w-full rounded-lg border border-border bg-background/60 px-3 py-2 text-sm outline-none focus:border-primary";
  return (
    <div className="rounded-2xl border border-border/60 bg-card/60 p-4">
      <div className="text-sm font-semibold">Citation maker — APA & Harvard</div>
      <p className="mt-1 text-xs text-muted-foreground">For term papers and assignments. Type it once, copy it into your references.</p>
      <div className="mt-3 grid gap-2 sm:grid-cols-4">
        <input aria-label="Author" className={inputCls} value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Author e.g. Adebayo T. O." />
        <input aria-label="Year" className={inputCls} value={year} onChange={(e) => setYear(e.target.value)} placeholder="Year e.g. 2023" />
        <input aria-label="Title" className={inputCls + " sm:col-span-2"} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title e.g. Cellular Biology" />
      </div>
      <div className="mt-2 flex flex-wrap gap-2 text-xs">
        {(["book", "journal", "web"] as const).map((k) => (
          <button
            key={k}
            onClick={() => setKind(k)}
            className={`rounded-full border px-3 py-1 ${kind === k ? "border-primary bg-primary/15 text-foreground" : "border-border/60 text-muted-foreground"}`}
          >
            {k === "book" ? "Book" : k === "journal" ? "Journal" : "Web source"}
          </button>
        ))}
        <span className="self-center text-[11px] text-muted-foreground">Adjust the publisher line to match your source.</span>
      </div>
      {[
        { k: "apa", label: "APA 7th", text: apa },
        { k: "harvard", label: "Harvard", text: harvard },
      ].map((r) => (
        <div key={r.k} className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-border/50 bg-background/40 p-3">
          <div className="min-w-0 text-sm">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-primary">{r.label}</div>
            <div className="mt-1 break-words">{r.text}</div>
          </div>
          <button onClick={() => copy(r.k, r.text)} className="inline-flex shrink-0 items-center rounded-full border border-border px-3 py-1 text-xs">
            {copied === r.k ? <Check className="h-3 w-3" /> : "Copy"}
          </button>
        </div>
      ))}
    </div>
  );
}
