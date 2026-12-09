import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { BookOpen, Upload, Search, BadgeCheck, Download, CreditCard, Loader2, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { loadPaystackScript, getPaystackPublicKey, isPaystackConfigured, nairaToKobo, formatNairaShort } from "@/lib/paystack";

export const Route = createFileRoute("/notes-market")({
  head: () => ({
    meta: pageMeta({
      title: "Notes Marketplace | Augur.edu",
      description: "Buy and sell student handouts. Lecturers verify quality.",
      path: "/notes-market",
    }),
    links: canonical("/notes-market"),
  }),
  component: NotesMarketPage,
});

type Listing = {
  id: string;
  title: string;
  courseCode: string;
  subject: string;
  description: string;
  content: string;
  priceNaira: number;
  sellerId: string | null;
  sellerName: string;
  verified: boolean;
  verifiedBy: string | null;
  createdAt: number;
};

const LS_KEY = "auguredu_notes_market_v1";
const OWN_KEY = "auguredu_notes_market_owned_v1";

const SEEDS: Listing[] = [
  { id: "seed-1", title: "MTH 201 — Calculus cheat sheet", courseCode: "MTH 201", subject: "Mathematics", description: "Limits, differentiation and integration with worked examples from last semester's exams.", content: "Calculus cheat sheet:\n1. Limits: factorise, cancel, substitute.\n2. Differentiation: product, quotient and chain rules.\n3. Integration: reverse of the above; substitution and parts.\nPractice: differentiate x^3 ln x; integrate 2x e^(x^2).", priceNaira: 0, sellerId: null, sellerName: "Debola (demo)", verified: true, verifiedBy: "Lecturer review", createdAt: 1 },
  { id: "seed-2", title: "PHY 102 — Mechanics summary", courseCode: "PHY 102", subject: "Physics", description: "Newton's laws, work-energy and moments, with thirty past-question drills.", content: "Mechanics summary:\n- F = ma, momentum p = mv, work W = Fd.\n- Energy: KE = 1/2 mv^2, PE = mgh.\n- 30 past-question drills with short answers included.", priceNaira: 1500, sellerId: null, sellerName: "Aisha (demo)", verified: false, verifiedBy: null, createdAt: 2 },
  { id: "seed-3", title: "CSC 301 — Database design notes", courseCode: "CSC 301", subject: "Computer Science", description: "ER diagrams, normalisation to 3NF, and SQL joins — clean and exam-focused.", content: "Database design:\n1. ER modelling: entities, attributes, relationships, keys.\n2. Normal forms: 1NF → 2NF → 3NF examples.\n3. SQL: SELECT, JOIN, GROUP BY, subqueries.\nDerby tip: normalise before you model.", priceNaira: 2000, sellerId: null, sellerName: "Tobi (demo)", verified: true, verifiedBy: "Lecturer review", createdAt: 3 },
];

function loadLocal(): Listing[] {
  try {
    const raw = localStorage.getItem(LS_KEY);
    const parsed = raw ? (JSON.parse(raw) as Listing[]) : null;
    if (parsed && parsed.length) return parsed;
  } catch { /* start fresh */ }
  localStorage.setItem(LS_KEY, JSON.stringify(SEEDS));
  return SEEDS;
}

function saveLocal(list: Listing[]) {
  try { localStorage.setItem(LS_KEY, JSON.stringify(list)); } catch { /* storage full */ }
}

function loadOwned(): Record<string, boolean> {
  try { return JSON.parse(localStorage.getItem(OWN_KEY) || "{}") as Record<string, boolean>; } catch { return {}; }
}

function downloadText(l: Listing) {
  const blob = new Blob([`${l.title}\n${l.courseCode} — ${l.subject}\nSeller: ${l.sellerName}${l.verified ? " · Verified by a lecturer" : ""}\n\n${l.description}\n\n${l.content}`], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${l.title.replace(/[^\w\-]+/g, "_")}.txt`;
  a.click();
  URL.revokeObjectURL(url);
}

function NotesMarketPage() {
  const { user } = useAuth();
  const [listings, setListings] = useState<Listing[]>(SEEDS);
  const [usingSupabase, setUsingSupabase] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Listing | null>(null);
  const [owned, setOwned] = useState<Record<string, boolean>>({});
  const [isLecturer, setIsLecturer] = useState(false);
  const [paying, setPaying] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [form, setForm] = useState({ title: "", courseCode: "", subject: "", description: "", content: "", price: "" });

  useEffect(() => {
    setOwned(loadOwned());
    setListings(loadLocal());
    if (!user) return;
    (async () => {
      const { data: prof } = await supabase.from("profiles").select("subscription_tier, display_name").eq("id", user.id).maybeSingle();
      setIsLecturer(((prof as { subscription_tier?: string } | null)?.subscription_tier ?? "free").includes("lecturer"));
      const { data, error } = await supabase.from("notes_market_listings").select("*").order("created_at", { ascending: false }).limit(100);
      if (!error && data) {
        const rows = (data as any[]).map((r) => ({
          id: r.id, title: r.title, courseCode: r.course_code, subject: r.subject, description: r.description, content: r.content, priceNaira: Number(r.price_naira ?? 0), sellerId: r.seller_id ?? null, sellerName: r.seller_name ?? "Student", verified: !!r.verified, verifiedBy: r.verified_by ?? null, createdAt: r.created_at ? new Date(r.created_at).getTime() : 0,
        }));
        if (rows.length) { setListings(rows); setUsingSupabase(true); }
      }
    })().catch(() => {});
  }, [user]);

  const persist = async (next: Listing[]) => {
    setListings(next);
    if (usingSupabase) return;
    saveLocal(next);
    if (!user) return;
    await supabase.from("notes_market_listings").insert({
      id: (crypto as any)?.randomUUID?.() ?? undefined,
      title: next[0]?.title ?? "", course_code: next[0]?.courseCode ?? "", subject: next[0]?.subject ?? "",
      description: next[0]?.description ?? "", content: next[0]?.content ?? "", price_naira: next[0]?.priceNaira ?? 0,
      seller_id: user.id, seller_name: (user.user_metadata as any)?.full_name ?? user.email ?? "Student",
    }).then(() => {}).catch(() => {});
  };

  const upload = async () => {
    if (!form.title.trim() || !form.courseCode.trim() || !form.content.trim()) return;
    const price = Math.max(0, Math.floor(Number(form.price) || 0));
    const mine: Listing = {
      id: `u-${Date.now()}`, title: form.title.trim(), courseCode: form.courseCode.trim(), subject: form.subject.trim() || "General",
      description: form.description.trim(), content: form.content, priceNaira: price,
      sellerId: user?.id ?? null, sellerName: user ? ((user.user_metadata as any)?.full_name ?? user.email ?? "You") : "Guest",
      verified: false, verifiedBy: null, createdAt: Date.now(),
    };
    await persist([mine, ...listings].slice(0, 100));
    setForm({ title: "", courseCode: "", subject: "", description: "", content: "", price: "" });
    setShowUpload(false);
    if (!user) {
      alert("Saved on this device. Sign in to publish so other students can buy it.");
    }
  };

  const verify = async (l: Listing) => {
    const next = listings.map((x) => (x.id === l.id ? { ...x, verified: true, verifiedBy: "Lecturer review" } : x));
    setListings(next);
    if (usingSupabase && user) {
      await supabase.from("notes_market_listings").update({ verified: true, verified_by: "Lecturer review" }).eq("id", l.id);
    } else {
      saveLocal(next);
    }
    if (selected?.id === l.id) setSelected({ ...l, verified: true, verifiedBy: "Lecturer review" });
  };

  const buy = async (l: Listing) => {
    if (l.priceNaira <= 0) { setOwned((o) => { const n = { ...o, [l.id]: true }; try { localStorage.setItem(OWN_KEY, JSON.stringify(n)); } catch {} return n; }); return; }
    if (!user) { alert("Please sign in to pay with Paystack."); return; }
    setPaying(l.id);
    try {
      const pubKey = getPaystackPublicKey();
      if (!isPaystackConfigured() || !pubKey) {
        // Mock/test mode matching the existing PaystackButton behaviour
        alert(`Test mode: ${formatNairaShort(l.priceNaira)} for "${l.title}". Add VITE_PAYSTACK_PUBLIC_KEY to go live.`);
        setOwned((o) => { const n = { ...o, [l.id]: true }; try { localStorage.setItem(OWN_KEY, JSON.stringify(n)); } catch {} return n; });
        return;
      }
      const loaded = await loadPaystackScript();
      if (!loaded || !window.PaystackPop) throw new Error("Paystack script failed to load");
      const email = user.email ?? "";
      if (!email) throw new Error("Your account email is missing");
      const popup = new window.PaystackPop();
      popup.newTransaction({
        key: pubKey, email, amount: nairaToKobo(l.priceNaira), currency: "NGN",
        ref: `augur-notes-${Date.now()}`, reference: `augur-notes-${Date.now()}`,
        metadata: { listing: l.id, user_id: user.id },
        onSuccess: () => {
          setOwned((o) => { const n = { ...o, [l.id]: true }; try { localStorage.setItem(OWN_KEY, JSON.stringify(n)); } catch {} return n; });
          if (usingSupabase) supabase.from("notes_market_purchases").insert({ listing_id: l.id, buyer_id: user.id, amount_naira: l.priceNaira, status: "paid" }).then(() => {}).catch(() => {});
          alert("Payment successful — download is ready.");
        },
        onCancel: () => alert("Payment cancelled."),
        onError: () => alert("Payment failed. Try again or pay another way."),
      });
    } catch (e) {
      alert(e instanceof Error ? e.message : "Payment could not start.");
    } finally {
      setPaying(null);
    }
  };

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = !q ? listings : listings.filter((l) => [l.title, l.courseCode, l.subject, l.description].join(" ").toLowerCase().includes(q));
    return [...filtered].sort((a, b) => Number(b.verified) - Number(a.verified) || b.createdAt - a.createdAt);
  }, [listings, query]);

  const inputCls = "min-h-[44px] w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm";
  const labelCls = "block text-xs text-muted-foreground mb-1";

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 sm:px-6 pt-16 pb-20">
        <div className="text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs text-muted-foreground"><BookOpen className="h-3 w-3 text-primary" /> Notes marketplace — handouts for sale, lecturers verify</div>
          <h1 className="font-display text-4xl font-semibold md:text-5xl">Notes Market</h1>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">Students sell handouts. Lecturers verify quality. Free notes download instantly; paid notes unlock after Paystack payment.</p>
        </div>

        <div className="mt-8 flex flex-wrap gap-2">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title, course code or subject..." className="min-h-[44px] w-full rounded-full border border-border bg-card pl-10 pr-3 py-2.5 text-sm" />
          </div>
          <button onClick={() => setShowUpload((s) => !s)} className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold"><Upload className="h-4 w-4" /> Sell a note</button>
        </div>

        {showUpload && (
          <div className="mt-4 rounded-3xl border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold">Upload a handout</h2>
              <button onClick={() => setShowUpload(false)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border px-4 py-2 text-xs font-semibold"><X className="h-3.5 w-3.5" /> Close</button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div><label className={labelCls}>Title *</label><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} placeholder="e.g. BIO 201 — Cell biology" /></div>
              <div><label className={labelCls}>Course code *</label><input value={form.courseCode} onChange={(e) => setForm({ ...form, courseCode: e.target.value })} className={inputCls} placeholder="e.g. BIO 201" /></div>
              <div><label className={labelCls}>Subject</label><input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className={inputCls} placeholder="e.g. Biology" /></div>
              <div><label className={labelCls}>Price in Naira (0 = free)</label><input inputMode="numeric" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className={inputCls} placeholder="0" /></div>
              <div className="sm:col-span-2"><label className={labelCls}>Short description</label><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} className={inputCls} placeholder="What does it cover?" /></div>
              <div className="sm:col-span-2"><label className={labelCls}>Notes text (paste your handout text)</label><textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} rows={6} className={inputCls} placeholder="Paste your notes here. Buyers download this as a text file." /></div>
            </div>
            <button onClick={upload} disabled={!form.title.trim() || !form.courseCode.trim() || !form.content.trim()} className="mt-4 w-full min-h-[44px] rounded-full bg-primary text-primary-foreground font-semibold disabled:opacity-50">Publish listing</button>
          </div>
        )}

        {results.length === 0 ? (
          <div className="mt-6 rounded-3xl border border-border bg-card p-8 text-center">
            <Search className="h-8 w-8 mx-auto text-muted-foreground" />
            <h2 className="mt-3 font-display text-xl font-semibold">Nothing matched your search</h2>
            <p className="mt-1 text-sm text-muted-foreground">Try another term, or clear the search to browse everything.</p>
            <button onClick={() => setQuery("")} className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold">Clear search</button>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {results.map((l) => {
              const isOwned = l.priceNaira <= 0 || owned[l.id];
              return (
                <article key={l.id} className="rounded-3xl border border-border bg-card p-5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-400">{l.courseCode}</span>
                    <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-400">{l.priceNaira > 0 ? formatNairaShort(l.priceNaira) : "Free"}</span>
                    {l.verified && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-400"><BadgeCheck className="h-3 w-3" /> Lecturer verified</span>}
                  </div>
                  <h2 className="mt-3 font-display text-lg font-semibold">{l.title}</h2>
                  <p className="text-xs text-muted-foreground">by {l.sellerName} · {l.subject}</p>
                  <p className="mt-2 text-sm text-muted-foreground line-clamp-3">{l.description}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button onClick={() => setSelected(l)} className="inline-flex min-h-[44px] items-center rounded-full border border-border px-4 py-2 text-xs font-semibold">View note</button>
                    {isOwned ? (
                      <button onClick={() => downloadText(l)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-xs font-semibold"><Download className="h-3.5 w-3.5" /> Download</button>
                    ) : (
                      <button onClick={() => buy(l)} disabled={paying === l.id} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-xs font-semibold disabled:opacity-50">{paying === l.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CreditCard className="h-3.5 w-3.5" />} Buy for {formatNairaShort(l.priceNaira)}</button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {selected && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3">
            <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl border border-border bg-card p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-400">{selected.courseCode}</span>
                    {selected.verified && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-400"><BadgeCheck className="h-3 w-3" /> Lecturer verified</span>}
                  </div>
                  <h2 className="mt-2 font-display text-xl font-semibold">{selected.title}</h2>
                  <p className="text-xs text-muted-foreground">by {selected.sellerName} · {selected.subject} · {selected.priceNaira > 0 ? formatNairaShort(selected.priceNaira) : "Free"}</p>
                </div>
                <button onClick={() => setSelected(null)} className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-border"><X className="h-4 w-4" /></button>
              </div>
              <p className="mt-3 text-sm text-muted-foreground">{selected.description}</p>
              <pre className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground font-sans">{selected.content}</pre>
              <div className="mt-4 flex flex-wrap gap-2">
                {(selected.priceNaira <= 0 || owned[selected.id]) ? (
                  <button onClick={() => downloadText(selected)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold"><Download className="h-4 w-4" /> Download</button>
                ) : (
                  <button onClick={() => buy(selected)} disabled={paying === selected.id} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold disabled:opacity-50">{paying === selected.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Buy for {formatNairaShort(selected.priceNaira)}</button>
                )}
                {isLecturer && !selected.verified && (
                  <button onClick={() => verify(selected)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-emerald-500/50 px-5 py-2.5 text-sm font-semibold"><BadgeCheck className="h-4 w-4" /> Verify as lecturer</button>
                )}
                <Link to="/notes-market" onClick={() => setSelected(null)} className="inline-flex min-h-[44px] items-center rounded-full border border-border px-5 py-2.5 text-sm font-semibold">Close</Link>
              </div>
            </div>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
