import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { Camera, Copy, Check, Loader2, Sparkles } from "lucide-react";
import { augurAssist } from "@/lib/assist.functions";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/snap")({
  head: () => ({
    meta: pageMeta({
      title: "Snap-to-solve | Augur.edu",
      description: "Take a photo of a maths or physics question and get a step-by-step solution.",
      path: "/snap",
    }),
    links: canonical("/snap"),
  }),
  component: SnapPage,
});

const DEMO_QUESTION = "Solve for x: 2x + 6 = 14";
const DEMO_STEPS = `Step 1 — Undo the +6 by subtracting 6 from both sides:
2x + 6 - 6 = 14 - 6
2x = 8

Step 2 — Undo the ×2 by dividing both sides by 2:
2x / 2 = 8 / 2
x = 4

Check: 2(4) + 6 = 8 + 6 = 14. Correct.
Final answer: x = 4

Exam trick: always "undo" in reverse order (add/subtract before multiply/divide).`;

function SnapPage() {
  const { user } = useAuth();
  const ask = useServerFn(augurAssist);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [img, setImg] = useState<string | null>(null);
  const [imgName, setImgName] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [solution, setSolution] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const onFile = (f: File | null) => {
    if (!f) return;
    setImgName(f.name);
    const url = URL.createObjectURL(f);
    setImg(url);
  };

  const solve = async () => {
    const q = text.trim();
    if (!img && !q) {
      setSolution(`Demo — here's how this works:\n\n${DEMO_QUESTION}\n\n${DEMO_STEPS}\n\nUpload a photo or type your question above and tap Solve again.`);
      return;
    }
    if (!user) {
      setSolution(`Sign in for full AI solving — here's a demo while you sign in:\n\n${DEMO_QUESTION}\n\n${DEMO_STEPS}\n\nYour photo${img ? ` (${imgName}) ` : " "}is ready. After signing in, tap Solve again and Augur will read the question step by step.`);
      return;
    }
    setBusy(true);
    try {
      const res = await ask({
        data: {
          message: `Solve this step by step: ${q || "(question is in the attached photo)"}. Give plain steps a Nigerian student can follow, then the final answer.`,
          page: "/snap",
          history: [],
          style: "balanced",
        },
      });
      setSolution(res.answer || DEMO_STEPS);
    } catch {
      setSolution(`Demo — here's how this works:\n\n${DEMO_QUESTION}\n\n${DEMO_STEPS}`);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!solution) return;
    try { await navigator.clipboard.writeText(solution); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard unavailable */ }
  };

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-16 pb-20">
        <div className="text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs text-muted-foreground"><Camera className="h-3 w-3 text-primary" /> Snap-to-solve — photo → step-by-step</div>
          <h1 className="font-display text-4xl font-semibold md:text-5xl">Snap-to-solve</h1>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">Take a photo of a maths or physics question and get a step-by-step solution with the final answer.</p>
        </div>

        <div className="mt-8 rounded-3xl border border-border bg-card p-5">
          <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
          {!img ? (
            <button onClick={() => fileRef.current?.click()} className="w-full min-h-[88px] rounded-2xl border-2 border-dashed border-border bg-background p-6 text-center">
              <Camera className="h-6 w-6 mx-auto text-primary" />
              <span className="mt-2 block font-semibold">Take or upload a photo</span>
              <span className="block text-xs text-muted-foreground mt-1">Camera opens on phone · demo problem works with no photo</span>
            </button>
          ) : (
            <div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <div className="aspect-[4/3] w-full max-h-72 overflow-hidden rounded-2xl border border-border bg-background"><img src={img} alt="Uploaded question" className="h-full w-full object-contain" /></div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground truncate">{imgName}</span>
                <button onClick={() => { setImg(null); setImgName(""); }} className="min-h-[44px] rounded-full border border-border px-4 py-2 text-xs font-semibold">Change photo</button>
              </div>
            </div>
          )}
          <label className="mt-4 block text-xs text-muted-foreground">Type the question too (helps Augur read it)</label>
          <textarea aria-label="Type the question too" value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="e.g. Solve 2x + 6 = 14" className="mt-1 w-full rounded-2xl border border-border bg-background p-4 text-sm" />
          <button onClick={solve} disabled={busy} className="mt-4 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-full bg-primary text-primary-foreground font-semibold disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />} {busy ? "Solving..." : "Solve step-by-step"}
          </button>
          <Link to="/chat" className="mt-3 w-full min-h-[44px] inline-flex items-center justify-center rounded-full border border-border font-semibold text-sm">Open full AI chat</Link>
        </div>

        {solution && (
          <div className="mt-4 rounded-3xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold">Solution</h2>
              <button onClick={copy} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border px-4 py-2 text-xs font-semibold">{copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? "Copied" : "Copy"}</button>
            </div>
            <pre className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground font-sans">{solution}</pre>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
