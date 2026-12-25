import { useEffect, useState } from "react";
import { loadHistory, deleteHistory, restoreHistory, exportHistory, type HistoryEntry } from "@/lib/history";
import { toast } from "sonner";
import { History, Trash2, Download, GraduationCap } from "lucide-react";
import { Link } from "@tanstack/react-router";

export function PredictorHistory({ refreshKey }: { refreshKey: number }) {
  const [items, setItems] = useState<HistoryEntry[]>([]);
  useEffect(() => { setItems(loadHistory()); }, [refreshKey]);
  if (!items.length) return (
    <div className="glass rounded-3xl p-8 text-center">
      <GraduationCap className="mx-auto h-8 w-8 text-primary" />
      <h3 className="mt-3 font-display text-xl font-semibold">No predictions yet</h3>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">Run your first predictor above — it will be saved here automatically, even without an account.</p>
      <Link to="/quiz" className="mt-5 inline-flex rounded-full border border-cyan-300/30 px-5 py-2.5 text-sm text-cyan-100">Or try a free quiz first</Link>
    </div>
  );
  return (
    <div className="glass rounded-3xl p-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h3 className="flex items-center gap-2 font-display text-lg font-semibold"><History className="h-4 w-4 text-primary" /> Saved predictions ({items.length})</h3>
        <button onClick={() => exportHistory(items)} className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-2 text-xs hover:border-cyan-300/40"><Download className="h-3.5 w-3.5" /> Export JSON</button>
      </div>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {items.map(it => (
          <div key={it.id} className="rounded-2xl border border-border/60 bg-surface/40 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><div className="truncate font-medium">{it.label}</div><div className="text-xs text-muted-foreground">{new Date(it.createdAt).toLocaleString()} · {it.result.universityName} · aggregate {it.result.aggregateScore}/100</div></div>
              <button onClick={() => { const idx = items.findIndex(x => x.id === it.id); setItems(deleteHistory(it.id)); toast("Prediction deleted", { action: { label: "Undo", onClick: () => setItems(restoreHistory(it, idx >= 0 ? idx : 0)) } }); }} aria-label="Delete prediction" className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full p-1.5 text-muted-foreground hover:text-rose-300"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
            {it.result.topCourses[0] && <div className="mt-3 text-sm">Best fit: <span className="font-semibold">{it.result.topCourses[0].course}</span> — {it.result.topCourses[0].admissionChance}% chance</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
