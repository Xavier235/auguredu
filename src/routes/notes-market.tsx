import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { BookOpen, Upload, Search, BadgeCheck, Download, CreditCard, Loader2, X, Globe, AlertTriangle, LogIn, Wallet, Coins, Banknote, History } from "lucide-react";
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
const MIG_KEY = "auguredu_notes_market_migrated_v1";
const WALLET_KEY = "auguredu_wallet_v1";
const WALLET_TX_KEY = "auguredu_wallet_tx_v1";
const WITHDRAW_KEY = "auguredu_withdrawals_v1";
export const POINTS_PER_NAIRA = 1.5; // 1.5 points per \u20a61 \u2014 seller still credited cash face value in Naira
export const PREMIUM_MONTHLY_POINTS = 2500; // Premium grant: 2,500 points per month
export function pointsForNaira(naira: number) {
  if (!naira || naira <= 0) return 0;
  return Math.ceil((naira * POINTS_PER_NAIRA) / 10) * 10; // round up to nearest 10 pts
}

type WalletState = { balance: number; pending: number; points: number };
type WalletTx = { id: string; kind: string; amountNaira: number; amountPoints: number; listingId?: string | null; createdAt: number };
type Withdrawal = { id: string; amountNaira: number; bankName: string; accountNumber: string; accountName: string; status: string; createdAt: number };

function loadWalletLocal(): WalletState {
  try { const w = JSON.parse(localStorage.getItem(WALLET_KEY) || "null"); if (w) return { balance: Number(w.balance||0), pending: Number(w.pending||0), points: Number(w.points||0) }; } catch {}
  return { balance: 0, pending: 0, points: 0 };
}
function saveWalletLocal(w: WalletState) { try { localStorage.setItem(WALLET_KEY, JSON.stringify(w)); } catch {} }
function loadTxLocal(): WalletTx[] { try { return JSON.parse(localStorage.getItem(WALLET_TX_KEY) || "[]"); } catch { return []; } }
function saveTxLocal(t: WalletTx[]) { try { localStorage.setItem(WALLET_TX_KEY, JSON.stringify(t.slice(0,50))); } catch {} }
function loadWithdrawLocal(): Withdrawal[] { try { return JSON.parse(localStorage.getItem(WITHDRAW_KEY) || "[]"); } catch { return []; } }
function saveWithdrawLocal(t: Withdrawal[]) { try { localStorage.setItem(WITHDRAW_KEY, JSON.stringify(t.slice(0,50))); } catch {} }
function maskAccount(acct: string) { const d = (acct||"").replace(/\D/g,""); return d.length <= 4 ? "****" : "****" + d.slice(-4); }
function fmtPts(n: number) { return n.toLocaleString() + " pts"; }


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

function saveOwned(o: Record<string, boolean>) {
  try { localStorage.setItem(OWN_KEY, JSON.stringify(o)); } catch { /* ignore */ }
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

// Synchronous check via cast: treat any error as "tables not live" — never blank the page.
function rowToListing(r: any): Listing {
  return {
    id: r.id, title: r.title, courseCode: r.course_code, subject: r.subject,
    description: r.description, content: r.content,
    priceNaira: Number(r.price_naira ?? 0), sellerId: r.seller_id ?? null,
    sellerName: r.seller_name ?? "Student", verified: !!r.verified,
    verifiedBy: r.verified_by ?? null,
    createdAt: r.created_at ? new Date(r.created_at).getTime() : 0,
  };
}

function listingToRow(l: Listing, userId: string, sellerName: string) {
  return {
    title: l.title, course_code: l.courseCode, subject: l.subject,
    description: l.description, content: l.content, price_naira: l.priceNaira,
    seller_id: userId, seller_name: sellerName,
    verified: !!l.verified, verified_by: l.verifiedBy ?? null,
  };
}

async function fetchShared(): Promise<{ ok: boolean; rows: Listing[] }> {
  try {
    const { data, error } = await supabase.from("notes_market_listings").select("*").order("created_at", { ascending: false }).limit(100);
    if (error || !data) return { ok: false, rows: [] };
    return { ok: true, rows: (data as any[]).map(rowToListing) };
  } catch {
    return { ok: false, rows: [] };
  }
}

async function seedOnceIfEmpty(userName: string): Promise<Listing[] | null> {
  // Insert the 3 demo listings idempotently; ignore conflicts.
  try {
    const seedRows = SEEDS.map((s) => ({
      id: s.id === "seed-1" ? "a0000000-0000-4000-8000-000000000001"
        : s.id === "seed-2" ? "a0000000-0000-4000-8000-000000000002"
        : "a0000000-0000-4000-8000-000000000003",
      seller_name: s.sellerName, title: s.title, course_code: s.courseCode, subject: s.subject,
      description: s.description, content: s.content, price_naira: s.priceNaira,
      verified: s.verified, verified_by: s.verifiedBy,
    }));
    await supabase.from("notes_market_listings").insert(seedRows);
    void userName;
    const { data, error } = await supabase.from("notes_market_listings").select("*").order("created_at", { ascending: false }).limit(100);
    if (error || !data) return null;
    return (data as any[]).map(rowToListing);
  } catch { return null; }
}

function NotesMarketPage() {
  const { user } = useAuth();
  const [listings, setListings] = useState<Listing[]>(SEEDS);
  const [usingSupabase, setUsingSupabase] = useState(false);
  const [sharedChecked, setSharedChecked] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Listing | null>(null);
  const [owned, setOwned] = useState<Record<string, boolean>>({});
  const [isLecturer, setIsLecturer] = useState(false);
  const [paying, setPaying] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [form, setForm] = useState({ title: "", courseCode: "", subject: "", description: "", content: "", price: "" });
  const [isPremium, setIsPremium] = useState(false);
  const [wallet, setWallet] = useState<WalletState>({ balance: 0, pending: 0, points: 0 });
  const [walletTxs, setWalletTxs] = useState<WalletTx[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [wForm, setWForm] = useState({ amount: "", bankName: "", accountNumber: "", accountName: "" });
  const [usingWalletDb, setUsingWalletDb] = useState(false);

  // Shared-first boot: try Supabase (signed in or guest read), fall back to localStorage.
  useEffect(() => {
    let cancelled = false;
    setOwned(loadOwned());
    setListings(loadLocal());

    (async () => {
      if (user) {
        try {
          const { data: prof } = await supabase.from("profiles").select("subscription_tier, subscription_expires_at, display_name").eq("id", user.id).maybeSingle();
          const tier = ((prof as { subscription_tier?: string } | null)?.subscription_tier ?? "free");
          const exp = (prof as { subscription_expires_at?: string | null } | null)?.subscription_expires_at;
          const premium = tier !== "free" && (!exp || new Date(exp).getTime() > Date.now());
          if (!cancelled) { setIsLecturer(tier.includes("lecturer")); setIsPremium(premium); }
          // Wallet load (Supabase-first, localStorage fallback — never blank)
          let w = loadWalletLocal(); let txs = loadTxLocal(); let wds = loadWithdrawLocal(); let dbOk = false;
          try {
            const { data: wrow, error: werr } = await supabase.from("user_wallets").select("*").eq("user_id", user.id).maybeSingle();
            if (!werr) {
              dbOk = true;
              if (wrow) w = { balance: Number((wrow as any).naira_balance||0), pending: Number((wrow as any).pending_naira||0), points: Number((wrow as any).points_balance||0) };
              else {
                // create wallet, grant Premium points on first premium view
                const startPoints = premium ? PREMIUM_MONTHLY_POINTS : 0;
                await supabase.from("user_wallets").insert({ user_id: user.id, naira_balance: 0, pending_naira: 0, points_balance: startPoints });
                w = { balance: 0, pending: 0, points: startPoints };
                if (premium) txs = [{ id: "grant-"+Date.now(), kind: "points_grant", amountNaira: 0, amountPoints: startPoints, createdAt: Date.now() }, ...txs];
              }
              // Monthly Premium grant: ensure at least 2,500 if balance is 0 (documented grant)
              if (premium && w.points === 0 && (wrow as any)?.points_balance === 0) {
                w = { ...w, points: PREMIUM_MONTHLY_POINTS };
                await supabase.from("user_wallets").update({ points_balance: PREMIUM_MONTHLY_POINTS, updated_at: new Date().toISOString() }).eq("user_id", user.id);
                txs = [{ id: "grant-"+Date.now(), kind: "points_grant", amountNaira: 0, amountPoints: PREMIUM_MONTHLY_POINTS, createdAt: Date.now() }, ...txs];
              }
              const { data: txrows } = await supabase.from("wallet_transactions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(30);
              if (txrows && (txrows as any[]).length) txs = (txrows as any[]).map((r:any)=>({ id:r.id, kind:r.kind, amountNaira:Number(r.amount_naira||0), amountPoints:Number(r.amount_points||0), listingId:r.listing_id, createdAt: r.created_at?new Date(r.created_at).getTime():0 }));
              const { data: wdrows } = await supabase.from("withdrawal_requests").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20);
              if (wdrows && (wdrows as any[]).length) wds = (wdrows as any[]).map((r:any)=>({ id:r.id, amountNaira:Number(r.amount_naira||0), bankName:r.bank_name||"", accountNumber:r.account_number||"", accountName:r.account_name||"", status:r.status||"Requested", createdAt: r.created_at?new Date(r.created_at).getTime():0 }));
            }
          } catch { /* fallback to local */ }
          if (!cancelled) { setWallet(w); saveWalletLocal(w); setWalletTxs(txs); saveTxLocal(txs); setWithdrawals(wds); saveWithdrawLocal(wds); setUsingWalletDb(dbOk); }
        } catch { /* ignore */ }
      }

      const shared = await fetchShared();
      if (cancelled) return;
      setSharedChecked(true);

      if (shared.ok) {
        let rows = shared.rows;
        if (rows.length === 0) {
          const seeded = await seedOnceIfEmpty(user?.email ?? "Student");
          if (seeded && seeded.length) rows = seeded;
          else rows = SEEDS;
        }

        // Auto-migrate device-local listings + purchases once, deduped by title+course+content.
        if (user) {
          try {
            const local = loadLocal();
            const migrated = localStorage.getItem(MIG_KEY) === "1";
            if (!migrated) {
              const fingerprints = new Set(rows.map((r) => `${r.title}|${r.courseCode}|${r.content.slice(0, 80)}`));
              const sellerName = ((user.user_metadata as any)?.full_name ?? user.email ?? "Student") as string;
              const toPush = local.filter((l) => !l.id.startsWith("seed-") && !fingerprints.has(`${l.title}|${l.courseCode}|${l.content.slice(0, 80)}`));
              if (toPush.length) {
                const payload = toPush.map((l) => listingToRow(l, user.id, sellerName));
                const { data: inserted, error } = await supabase.from("notes_market_listings").insert(payload).select("*");
                if (!error && inserted) {
                  rows = [...(inserted as any[]).map(rowToListing), ...rows];
                }
              }
              // Purchases: push local owned ids that match shared listings.
              const localOwned = loadOwned();
              const sharedIds = new Set(rows.map((r) => r.id));
              const purchaseRows = Object.keys(localOwned).filter((id) => sharedIds.has(id)).map((id) => {
                const l = rows.find((r) => r.id === id);
                return { listing_id: id, buyer_id: user.id, amount_naira: l?.priceNaira ?? 0, status: "paid" };
              });
              if (purchaseRows.length) {
                await supabase.from("notes_market_purchases").insert(purchaseRows);
              }
              localStorage.setItem(MIG_KEY, "1");
            }
            // Off-device purchase unlock: load purchases from Supabase.
            const { data: buys } = await supabase.from("notes_market_purchases").select("listing_id").eq("buyer_id", user.id);
            if (buys && (buys as any[]).length) {
              const merged = { ...loadOwned() };
              (buys as any[]).forEach((b) => { merged[b.listing_id] = true; });
              saveOwned(merged);
              if (!cancelled) setOwned(merged);
            }
          } catch { /* stay on shared rows already fetched */ }
        }

        if (!cancelled) {
          setListings(rows);
          setUsingSupabase(true);
          saveLocal(rows);
        }
      }
    })().catch(() => { if (!cancelled) setSharedChecked(true); });

    return () => { cancelled = true; };
  }, [user]);

  const addTx = (tx: WalletTx) => { setWalletTxs((prev) => { const next = [tx, ...prev].slice(0,50); saveTxLocal(next); return next; }); };

  const creditSeller = async (sellerId: string | null, amountNaira: number, listingId: string, viaPoints = false, pointsCost = 0) => {
    if (!sellerId || amountNaira <= 0) return;
    const kind = viaPoints ? "points_credit" : "sale_credit";
    try {
      const { data: wrow } = await supabase.from("user_wallets").select("*").eq("user_id", sellerId).maybeSingle();
      if (wrow) {
        await supabase.from("user_wallets").update({ naira_balance: Number((wrow as any).naira_balance||0) + amountNaira, updated_at: new Date().toISOString() }).eq("user_id", sellerId);
      } else {
        await supabase.from("user_wallets").insert({ user_id: sellerId, naira_balance: amountNaira, pending_naira: 0, points_balance: 0 });
      }
      await supabase.from("wallet_transactions").insert({ user_id: sellerId, kind, amount_naira: amountNaira, amount_points: pointsCost, listing_id: listingId, reference: viaPoints ? "points sale" : "Paystack sale" });
    } catch { /* local fallback below */ }
    // If seller is me, mirror to local wallet UI instantly
    if (user && sellerId === user.id) {
      setWallet((w) => { const nw = { ...w, balance: w.balance + amountNaira }; saveWalletLocal(nw); return nw; });
      addTx({ id: "tx-"+Date.now(), kind, amountNaira, amountPoints: pointsCost, listingId, createdAt: Date.now() });
    }
  };

  const buyWithPoints = async (l: Listing) => {
    if (!user) { alert("Please sign in to buy with points."); return; }
    if (!isPremium) { alert("Upgrade to Premium to buy with points."); return; }
    if (l.priceNaira <= 0) { markOwned(l.id); return; }
    if (owned[l.id]) { downloadText(l); return; }
    const ptsCost = pointsForNaira(l.priceNaira);
    if (wallet.points < ptsCost) { alert(`Not enough points — you have ${fmtPts(wallet.points)}, this note is ${fmtPts(ptsCost)} (1.5 pts per ₦1). Premium gets 2,500 points a month.`); return; }
    setPaying(l.id);
    try {
      const newPoints = wallet.points - ptsCost;
      const nw = { ...wallet, points: newPoints }; setWallet(nw); saveWalletLocal(nw);
      try {
        const { data: wrow } = await supabase.from("user_wallets").select("*").eq("user_id", user.id).maybeSingle();
        if (wrow) await supabase.from("user_wallets").update({ points_balance: newPoints, updated_at: new Date().toISOString() }).eq("user_id", user.id);
        await supabase.from("wallet_transactions").insert({ user_id: user.id, kind: "points_spend", amount_naira: -l.priceNaira, amount_points: -ptsCost, listing_id: l.id, reference: `Buy with points ${fmtPts(ptsCost)}` });
      } catch {}
      addTx({ id: "spend-"+Date.now(), kind: "points_spend", amountNaira: -l.priceNaira, amountPoints: -ptsCost, listingId: l.id, createdAt: Date.now() });
      markOwned(l.id);
      await recordPurchase(l.id, l.priceNaira);
      await creditSeller(l.sellerId, l.priceNaira, l.id, true, ptsCost);
      alert("Bought with points — seller credited in Naira. Download is ready.");
      if (selected?.id === l.id) setSelected(l);
    } finally { setPaying(null); }
  };

  const requestWithdraw = async () => {
    if (!user) { alert("Sign in to withdraw."); return; }
    const amount = Math.floor(Number(wForm.amount) || 0);
    const acct = wForm.accountNumber.replace(/\s/g, "");
    if (amount < 100) { alert("Minimum withdrawal is \u20a6100."); return; }
    if (amount > wallet.balance) { alert("Amount is more than your available balance."); return; }
    if (!wForm.bankName.trim() || !/^[0-9]{10}$/.test(acct) || !wForm.accountName.trim()) { alert("Enter bank name, 10-digit account number and account name."); return; }
    const nw = { ...wallet, balance: wallet.balance - amount }; setWallet(nw); saveWalletLocal(nw);
    const wd: Withdrawal = { id: "wd-"+Date.now(), amountNaira: amount, bankName: wForm.bankName.trim(), accountNumber: acct, accountName: wForm.accountName.trim(), status: "Requested", createdAt: Date.now() };
    setWithdrawals((prev) => { const next = [wd, ...prev]; saveWithdrawLocal(next); return next; });
    addTx({ id: "wtx-"+Date.now(), kind: "withdrawal", amountNaira: -amount, amountPoints: 0, createdAt: Date.now() });
    try {
      await supabase.from("user_wallets").update({ naira_balance: nw.balance, bank_name: wd.bankName, bank_account_number: acct, bank_account_name: wd.accountName, updated_at: new Date().toISOString() }).eq("user_id", user.id);
      await supabase.from("withdrawal_requests").insert({ user_id: user.id, amount_naira: amount, bank_name: wd.bankName, account_number: acct, account_name: wd.accountName, status: "Requested" });
      await supabase.from("wallet_transactions").insert({ user_id: user.id, kind: "withdrawal", amount_naira: -amount, amount_points: 0, reference: "Withdrawal requested" });
    } catch {}
    setWForm({ amount: "", bankName: "", accountNumber: "", accountName: "" }); setShowWithdraw(false);
    alert("Withdrawal requested — status: Requested. Admin will process to your bank account.");
  };

  const recordPurchase = async (listingId: string, amount: number) => {
    if (!usingSupabase || !user) return;
    try {
      await supabase.from("notes_market_purchases").insert({ listing_id: listingId, buyer_id: user.id, amount_naira: amount, status: "paid" });
    } catch { /* local owned set still unlocks on this device */ }
  };

  const markOwned = (listingId: string) => {
    setOwned((o) => { const n = { ...o, [listingId]: true }; saveOwned(n); return n; });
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

    if (usingSupabase && user) {
      try {
        const sellerName = ((user.user_metadata as any)?.full_name ?? user.email ?? "Student") as string;
        const { data: inserted, error } = await supabase.from("notes_market_listings")
          .insert(listingToRow(mine, user.id, sellerName)).select("*").maybeSingle();
        if (!error && inserted) {
          const row = rowToListing(inserted);
          const next = [row, ...listings].slice(0, 100);
          setListings(next);
          saveLocal(next);
          setForm({ title: "", courseCode: "", subject: "", description: "", content: "", price: "" });
          setShowUpload(false);
          alert("Published — visible on every device signed in.");
          return;
        }
      } catch { /* fall through to local */ }
    }

    const next = [mine, ...listings].slice(0, 100);
    setListings(next);
    saveLocal(next);
    setForm({ title: "", courseCode: "", subject: "", description: "", content: "", price: "" });
    setShowUpload(false);
    if (!user) {
      alert("Saved on this device. Sign in to publish so other students can buy it.");
    } else if (!usingSupabase) {
      alert("Saved on this device. It will go shared once the SQL file has been run in Supabase — tap Migrate my notes after that.");
    }
  };

  const migrateNow = async () => {
    if (!user) { alert("Sign in first, then migrate."); return; }
    setMigrating(true);
    try {
      const shared = await fetchShared();
      if (!shared.ok) {
        alert("Shared tables are not live yet. Run the SQL file in Supabase SQL Editor, then tap Migrate again.");
        return;
      }
      let rows = shared.rows;
      if (rows.length === 0) {
        const seeded = await seedOnceIfEmpty(user.email ?? "Student");
        rows = seeded && seeded.length ? seeded : SEEDS;
      }
      const local = loadLocal();
      const fingerprints = new Set(rows.map((r) => `${r.title}|${r.courseCode}|${r.content.slice(0, 80)}`));
      const sellerName = ((user.user_metadata as any)?.full_name ?? user.email ?? "Student") as string;
      const toPush = local.filter((l) => !l.id.startsWith("seed-") && !fingerprints.has(`${l.title}|${l.courseCode}|${l.content.slice(0, 80)}`));
      if (toPush.length) {
        const { data: inserted, error } = await supabase.from("notes_market_listings")
          .insert(toPush.map((l) => listingToRow(l, user.id, sellerName))).select("*");
        if (!error && inserted) rows = [...(inserted as any[]).map(rowToListing), ...rows];
      }
      const localOwned = loadOwned();
      const sharedIds = new Set(rows.map((r) => r.id));
      const purchaseRows = Object.keys(localOwned).filter((id) => sharedIds.has(id)).map((id) => ({
        listing_id: id, buyer_id: user.id,
        amount_naira: rows.find((r) => r.id === id)?.priceNaira ?? 0, status: "paid",
      }));
      if (purchaseRows.length) await supabase.from("notes_market_purchases").insert(purchaseRows);
      localStorage.setItem(MIG_KEY, "1");
      setListings(rows);
      setUsingSupabase(true);
      saveLocal(rows);
      alert("Migrated — your notes are now shared across devices.");
    } catch {
      alert("Migration did not complete. Check your connection and try again.");
    } finally {
      setMigrating(false);
    }
  };

  const verify = async (l: Listing) => {
    const next = listings.map((x) => (x.id === l.id ? { ...x, verified: true, verifiedBy: "Lecturer review" } : x));
    setListings(next);
    const updated = { ...l, verified: true, verifiedBy: "Lecturer review" };
    if (selected?.id === l.id) setSelected(updated);
    if (usingSupabase && user) {
      try {
        const { error } = await supabase.from("notes_market_listings").update({ verified: true, verified_by: "Lecturer review" }).eq("id", l.id);
        if (error) { saveLocal(next); alert("Verified on this device. Shared update needs lecturer permission in Supabase."); }
        else saveLocal(next);
      } catch { saveLocal(next); }
    } else {
      saveLocal(next);
    }
  };

  const buy = async (l: Listing) => {
    if (l.priceNaira <= 0) { markOwned(l.id); await recordPurchase(l.id, 0); return; }
    if (!user) { alert("Please sign in to pay with Paystack."); return; }
    setPaying(l.id);
    try {
      const pubKey = getPaystackPublicKey();
      if (!isPaystackConfigured() || !pubKey) {
        alert(`Test mode: ${formatNairaShort(l.priceNaira)} for "${l.title}". Add VITE_PAYSTACK_PUBLIC_KEY to go live.`);
        markOwned(l.id);
        await recordPurchase(l.id, l.priceNaira);
        await creditSeller(l.sellerId, l.priceNaira, l.id, false, 0);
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
          markOwned(l.id);
          void recordPurchase(l.id, l.priceNaira);
          void creditSeller(l.sellerId, l.priceNaira, l.id, false, 0);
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
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs text-muted-foreground">
            <BookOpen className="h-3 w-3 text-primary" /> Notes marketplace — handouts for sale, lecturers verify
          </div>
          <h1 className="font-display text-4xl font-semibold md:text-5xl">Notes Market</h1>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">Students sell handouts. Lecturers verify quality. Free notes download instantly; paid notes unlock after Paystack or Premium points (2,500 pts/month, 1.5 pts per ₦1).</p>
          {sharedChecked && (
            <div className="mt-4">
              {usingSupabase ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-400">
                  <Globe className="h-3.5 w-3.5" /> Shared across devices
                </span>
              ) : (
                <div className="mx-auto max-w-xl rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-left">
                  <p className="flex items-start gap-2 text-sm text-amber-600 dark:text-amber-300">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>On this device only — run the SQL file in Supabase to share. Your notes still work here.</span>
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {user ? (
                      <button onClick={migrateNow} disabled={migrating} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-xs font-semibold disabled:opacity-50">
                        {migrating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Globe className="h-3.5 w-3.5" />}
                        Migrate my notes to shared
                      </button>
                    ) : (
                      <Link to="/auth" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-xs font-semibold">
                        <LogIn className="h-3.5 w-3.5" /> Sign in to share notes
                      </Link>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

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


        {user && (
          <section className="mt-6 rounded-3xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><Wallet className="h-5 w-5 text-primary" /> My seller wallet</h2>
                <p className="mt-1 text-xs text-muted-foreground">Earnings from note sales. Points purchases credit you the cash face value in Naira. Premium gets 2,500 pts/month — notes cost 1.5 pts per ₦1 (e.g. ₦2,000 note = 3,000 pts, ₦1,500 note = 2,250 pts).</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-violet-500/15 px-3 py-2 text-xs font-semibold text-violet-300"><Banknote className="h-4 w-4" /> Available {formatNairaShort(wallet.balance)}</span>
                <span className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-2 text-xs font-semibold">Pending {formatNairaShort(wallet.pending)}</span>
                <span className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-2 text-xs font-semibold"><Coins className="h-4 w-4 text-primary" /> {fmtPts(wallet.points)}{isPremium ? " · Premium" : ""}</span>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={() => setShowWithdraw((v) => !v)} disabled={wallet.balance < 100} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold disabled:opacity-50"><Banknote className="h-4 w-4" /> Withdraw</button>
              <span className="text-xs text-muted-foreground self-center">Withdraw to your bank — min ₦100. Status: Requested · Processing · Paid · Failed.</span>
            </div>
            {showWithdraw && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div><label className={labelCls}>Amount in Naira</label><input inputMode="numeric" value={wForm.amount} onChange={(e)=>setWForm({...wForm, amount:e.target.value})} className={inputCls} placeholder="e.g. 2000" /></div>
                <div><label className={labelCls}>Bank name</label><input value={wForm.bankName} onChange={(e)=>setWForm({...wForm, bankName:e.target.value})} className={inputCls} placeholder="e.g. Opay" /></div>
                <div><label className={labelCls}>Account number (10 digits)</label><input inputMode="numeric" value={wForm.accountNumber} onChange={(e)=>setWForm({...wForm, accountNumber:e.target.value})} className={inputCls} placeholder="0123456789" /></div>
                <div><label className={labelCls}>Account name</label><input value={wForm.accountName} onChange={(e)=>setWForm({...wForm, accountName:e.target.value})} className={inputCls} placeholder="Full name on account" /></div>
                <button onClick={requestWithdraw} className="sm:col-span-2 min-h-[44px] rounded-full bg-primary text-primary-foreground font-semibold">Request withdrawal</button>
              </div>
            )}
            {(walletTxs.length > 0 || withdrawals.length > 0) && (
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground"><History className="h-3.5 w-3.5" /> Transaction history</h3>
                  <ul className="mt-2 space-y-1.5">
                    {walletTxs.slice(0,8).map((t)=>(<li key={t.id} className="flex justify-between gap-2 text-xs"><span>{t.kind.replace(/_/g," ")}</span><span className={t.amountNaira>=0?"text-emerald-400 font-semibold":"text-muted-foreground"}>{t.amountNaira!==0?formatNairaShort(t.amountNaira):""}{t.amountPoints!==0?" · "+fmtPts(t.amountPoints):""}</span></li>))}
                    {walletTxs.length===0 && <li className="text-xs text-muted-foreground">No sales yet — sell a note and earnings land here.</li>}
                  </ul>
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Withdrawals</h3>
                  <ul className="mt-2 space-y-1.5">
                    {withdrawals.slice(0,8).map((w)=>(<li key={w.id} className="flex justify-between gap-2 text-xs"><span>{w.bankName} {maskAccount(w.accountNumber)}</span><span className="font-semibold">{formatNairaShort(w.amountNaira)} · {w.status}</span></li>))}
                    {withdrawals.length===0 && <li className="text-xs text-muted-foreground">No withdrawals yet.</li>}
                  </ul>
                </div>
              </div>
            )}
            {!usingWalletDb && <p className="mt-3 text-[11px] text-muted-foreground">Wallet works on this device until the wallet SQL is run in Supabase — your balances still save here.</p>}
          </section>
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
                      <>
                        <button onClick={() => buy(l)} disabled={paying === l.id} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-4 py-2 text-xs font-semibold disabled:opacity-50">{paying === l.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CreditCard className="h-3.5 w-3.5" />} Buy for {formatNairaShort(l.priceNaira)}</button>
                        {isPremium ? (
                          <button onClick={() => buyWithPoints(l)} disabled={paying === l.id || wallet.points < pointsForNaira(l.priceNaira)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-violet-500/50 px-4 py-2 text-xs font-semibold text-violet-300 disabled:opacity-50"><Coins className="h-3.5 w-3.5" /> Buy with {fmtPts(pointsForNaira(l.priceNaira))}</button>
                        ) : (
                          <Link to="/pricing" className="inline-flex min-h-[44px] items-center rounded-full border border-border px-4 py-2 text-xs font-semibold">Upgrade to Premium to buy with points</Link>
                        )}
                      </>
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
                  <>
                    <button onClick={() => buy(selected)} disabled={paying === selected.id} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold disabled:opacity-50">{paying === selected.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Buy for {formatNairaShort(selected.priceNaira)}</button>
                    {isPremium ? (
                      <button onClick={() => buyWithPoints(selected)} disabled={paying === selected.id || wallet.points < pointsForNaira(selected.priceNaira)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-violet-500/50 px-5 py-2.5 text-sm font-semibold text-violet-300 disabled:opacity-50"><Coins className="h-4 w-4" /> Buy with {fmtPts(pointsForNaira(selected.priceNaira))}</button>
                    ) : (
                      <Link to="/pricing" className="inline-flex min-h-[44px] items-center rounded-full border border-border px-5 py-2.5 text-sm font-semibold">Upgrade to Premium to buy with points</Link>
                    )}
                  </>
                )}
                {isLecturer && !selected.verified && (
                  <button onClick={() => verify(selected)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-emerald-500/50 px-5 py-2.5 text-sm font-semibold"><BadgeCheck className="h-4 w-4" /> Verify as lecturer</button>
                )}
                {!user && (
                  <Link to="/auth" className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border px-5 py-2.5 text-sm font-semibold"><LogIn className="h-4 w-4" /> Sign in to buy</Link>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
