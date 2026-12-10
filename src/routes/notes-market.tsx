import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { BookOpen, Upload, Search, BadgeCheck, Download, CreditCard, Loader2, X, Globe, AlertTriangle, LogIn, Wallet, Coins, Banknote, History, ShieldCheck, Bell, Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isAdmin } from "@/lib/admin.functions";
import { reviewSubmittedNote } from "@/lib/notes-review.functions";
import { CREATOR_EMAIL } from "@/lib/roles";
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

export type ExamBoard = "university" | "jamb" | "waec" | "neco";
export const EXAM_BOARD_LABEL: Record<ExamBoard, string> = {
  university: "University",
  jamb: "JAMB",
  waec: "WAEC",
  neco: "NECO",
};

// Exam notes are original summaries written by Augur.edu for the marketplace.
// No JAMB/WAEC/NECO site names or links are shown on the marketplace.
// Subjects shared with the quiz bank (examBank.ts) grouped by department.
export const EXAM_NOTES_SUBJECTS: { subject: string; departments: string[] }[] = [
  { subject: "Use of English", departments: ["Arts", "Commercial", "Science"] },
  { subject: "English Language", departments: ["Arts", "Commercial", "Science"] },
  { subject: "Literature in English", departments: ["Arts"] },
  { subject: "Government", departments: ["Arts", "Commercial"] },
  { subject: "Commerce", departments: ["Commercial"] },
  { subject: "Economics", departments: ["Commercial"] },
  { subject: "Financial Accounting", departments: ["Commercial"] },
  { subject: "Mathematics", departments: ["Arts", "Commercial", "Science"] },
  { subject: "Physics", departments: ["Science"] },
  { subject: "Chemistry", departments: ["Science"] },
  { subject: "Biology", departments: ["Science"] },
  { subject: "Agricultural Science", departments: ["Science", "Commercial"] },
  { subject: "Computer Studies / ICT", departments: ["Science", "Commercial"] },
  { subject: "Geography", departments: ["Arts", "Science"] },
  { subject: "History", departments: ["Arts"] },
  { subject: "Christian Religious Studies", departments: ["Arts"] },
  { subject: "Islamic Religious Studies", departments: ["Arts"] },
  { subject: "Civic Education", departments: ["Arts", "Commercial"] },
  { subject: "Marketing", departments: ["Commercial"] },
  { subject: "Further Mathematics", departments: ["Science"] },
];

type Listing = {
  id: string;
  title: string;
  courseCode: string;
  subject: string;
  examBoard: ExamBoard;
  description: string;
  content: string;
  priceNaira: number;
  sellerId: string | null;
  sellerName: string;
  verified: boolean;
  verifiedBy: string | null;
  reviewStatus?: ReviewStatus;
  reviewNote?: string | null;
  createdAt: number;
  coverUrl?: string | null;
  attachmentPath?: string | null;
  attachmentName?: string | null;
  contentHash?: string | null;
  fileHash?: string | null;
};

// Duplicate-note check: literally identical (same title + same content, or
// same attached file) is blocked as "already on the market". Same topic with
// genuinely different explanation/examples stays allowed.
function fnvHash(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return ("00000000" + (h >>> 0).toString(16)).slice(-8);
}
function normText(t: string): string { return t.toLowerCase().replace(/\s+/g, " ").trim(); }
function contentFingerprint(title: string, content: string): string {
  return fnvHash(normText(title) + "\n" + normText(content));
}
function isSeedOrDemo(l: Listing): boolean {
  return l.id.startsWith("seed-") || /^(a0000000-)/.test(l.id) || /\(demo\)/i.test(l.sellerName || "");
}

const LS_KEY = "auguredu_notes_market_v1";
const OWN_KEY = "auguredu_notes_market_owned_v1";
const MIG_KEY = "auguredu_notes_market_migrated_v1";
const WALLET_KEY = "auguredu_wallet_v1";
const WALLET_TX_KEY = "auguredu_wallet_tx_v1";
const WITHDRAW_KEY = "auguredu_withdrawals_v1";
export const POINTS_PER_NAIRA = 1; // 1 point = \u20a61 \u2014 clear university worth, seller still credited cash face value in Naira
export const PREMIUM_MONTHLY_POINTS = 2500; // Premium/Lecturer grant: 2,500 points per month
export const BASIC_MONTHLY_POINTS = 1500; // Basic (pro) grant: 1,500 points per month — the middle ground
export const FREE_STARTER_POINTS = 2000; // Free users starter pack: 2,000 pts once
export const FREE_MONTHLY_POINTS = 300; // Free users monthly stipend: 300 pts/month
export const GROUP_SHARE_MAX = 5; // buyer + 4 group members per purchase
export const GROUP_REOPEN_POINTS = 100; // minimum points to reopen after the 5-person limit
export const MAX_NOTE_PRICE_NAIRA = 1500; // Price cap for every note: \u20a60 (free) up to \u20a61,500 max
export const MAX_NOTE_POINTS = 1500; // at 1 pt = \u20a61, so 0\u20131,500 pts max per note
export const WITHDRAWAL_FEE_PERCENT = 15; // 15% fee on every withdrawal so Augur covers Paystack/transfer costs
export const WITHDRAWAL_FEE_MIN_NAIRA = 50; // minimum fee ₦50 (covers transfer cost on small payouts)
export const MIN_WITHDRAWAL_PAYOUT_NAIRA = 1000; // minimum amount the seller must RECEIVE (payout) — fee is added on top, no maximum cap
export type ReviewStatus = "approved" | "pending_review" | "rejected";
export function withdrawalFeeNaira(payoutNaira: number): number {
  const p = Math.floor(Number(payoutNaira) || 0);
  if (p <= 0) return 0;
  const raw = Math.round((p * WITHDRAWAL_FEE_PERCENT) / 100);
  return Math.max(WITHDRAWAL_FEE_MIN_NAIRA, raw);
}
export function withdrawalBreakdown(payoutNaira: number): { payout: number; fee: number; gross: number } {
  const payout = Math.floor(Number(payoutNaira) || 0);
  const fee = withdrawalFeeNaira(payout);
  return { payout, fee, gross: payout + fee };
}
export function pointsForNaira(naira: number) {
  if (!naira || naira <= 0) return 0;
  const r = Math.round((naira * POINTS_PER_NAIRA) / 10) * 10; return r <= 0 ? naira : r; // 1:1, rounded to nearest 10 pts
}

// ---- High-price quality gate ----
// Notes at 1,000+ pts must be long, detailed and very necessary.
// 800 pts and below stay ungated. Thresholds are shared with server-side Oga AI review.
export function noteWordCount(text: string): number {
  return (text || "").trim().split(/\s+/).filter(Boolean).length;
}
export function noteSectionCount(text: string): number {
  return (text || "").split(/\n+/).map((l) => l.trim()).filter((l) => l.length > 4).length;
}
export function qualityGateError(priceNaira: number, content: string): string | null {
  const price = Math.floor(Number(priceNaira) || 0);
  if (price < 1000) return null; // free and low-price notes stay ungated
  const words = noteWordCount(content);
  const sections = noteSectionCount(content);
  if (price >= 1500) {
    if (words < 2000 || sections < 8)
      return `At ${price.toLocaleString()} pts (1,500 max) this note must be long, detailed and very necessary — currently ${words.toLocaleString()} words / ${sections} sections. Add full topics, worked examples and drills (need 2,000+ words and 8+ sections), or lower the price to 1,000 pts or below.`;
    return null;
  }
  if (words < 1200 || sections < 5)
    return `At ${price.toLocaleString()} pts this note must be long, detailed and very necessary — currently ${words.toLocaleString()} words / ${sections} sections. Add full topics, worked examples and drills (need 1,200+ words and 5+ sections), or lower the price to 800 pts or below.`;
  return null;
}

type WalletState = { balance: number; pending: number; points: number };
type WalletTx = { id: string; kind: string; amountNaira: number; amountPoints: number; listingId?: string | null; createdAt: number };
type Withdrawal = { id: string; amountNaira: number; feeNaira?: number; payoutNaira?: number; bankName: string; accountNumber: string; accountName: string; status: string; createdAt: number; speed?: string };
type GroupShare = { listingId: string; buyerId: string; sharedWith: string[]; lastReopenedAt: number };
type NoteNotif = { id: string; kind: string; title: string; body: string | null; href: string | null; read_at: string | null; created_at: string };
type NoteRequestRow = { id: string; requester_id: string; requester_name: string | null; title: string; subject: string; course_code: string | null; exam_board: string; department: string | null; details: string | null; status: string; created_at: string };
const REQ_KEY = "auguredu_note_requests_v1";
function loadRequestsLocal(): NoteRequestRow[] { try { return JSON.parse(localStorage.getItem(REQ_KEY) || "[]"); } catch { return []; } }
function saveRequestsLocal(r: NoteRequestRow[]) { try { localStorage.setItem(REQ_KEY, JSON.stringify(r.slice(0, 50))); } catch { /* ignore */ } }
function loadDismissLocal(): Record<string, boolean> { try { return JSON.parse(localStorage.getItem("auguredu_note_req_dismiss_v1") || "{}"); } catch { return {}; } }
function saveDismissLocal(d: Record<string, boolean>) { try { localStorage.setItem("auguredu_note_req_dismiss_v1", JSON.stringify(d)); } catch { /* ignore */ } }

const GROUP_KEY = "auguredu_notes_group_share_v1";
const GRANT_KEY = "auguredu_points_grants_v1";
function loadGroupShares(): Record<string, GroupShare> {
  try { return JSON.parse(localStorage.getItem(GROUP_KEY) || "{}") as Record<string, GroupShare>; } catch { return {}; }
}
function saveGroupShares(g: Record<string, GroupShare>) {
  try { localStorage.setItem(GROUP_KEY, JSON.stringify(g)); } catch { /* ignore */ }
}
function loadGrants(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(GRANT_KEY) || "{}") as Record<string, number>; } catch { return {}; }
}
function saveGrants(g: Record<string, number>) {
  try { localStorage.setItem(GRANT_KEY, JSON.stringify(g)); } catch { /* ignore */ }
}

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
// ---- Demo + verified-seller helpers ----

// Demo notes are the seeded sample listings (sellerName ends with "(demo)").
export function isDemoListing(l: Listing): boolean {
  return l.id.startsWith("seed-") || /\(demo\)/i.test(l.sellerName || "");
}

export function DemoNoteBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/60 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-500">
      <AlertTriangle className="h-3 w-3" /> Demo — download at your risk
    </span>
  );
}

export function DemoNoteBanner() {
  return (
    <div className="rounded-xl border border-amber-500/50 bg-amber-500/10 px-3 py-2.5">
      <p className="flex items-start gap-1.5 text-[11px] font-semibold leading-snug text-amber-600 dark:text-amber-300">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>DEMO note — this is a sample listing from Augur.edu, not a real student&apos;s handout. Downloading is at your risk.</span>
      </p>
    </div>
  );
}

// Facebook/WhatsApp-style verified tick: glowing blue circle + double check.
// Tapping it shows how the seller was verified.
export function VerifiedSellerTick({ how }: { how?: string | null }) {
  const [open, setOpen] = useState(false);
  const why = how === "student"
    ? "Verified student — identity confirmed on Augur.edu"
    : "Verified via Augur Premium/Lecturer account";
  return (
    <span className="relative inline-flex align-middle">
      <button
        type="button"
        title={`Verified seller — ${why}`}
        aria-label="Verified seller"
        onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
        className="verified-seller-tick inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-sky-500 text-white shadow-[0_0_6px_1px_rgba(56,189,248,0.7)]"
      >
        <svg viewBox="0 0 24 24" className="h-2.5 w-2.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M2.5 12.5l4 4L14 9" />
          <path d="M11 16.5l1.5 1.5L20 10.5" />
        </svg>
      </button>
      {open && (
        <span className="absolute left-1/2 top-6 z-20 w-56 -translate-x-1/2 rounded-xl border border-border bg-background px-3 py-2 text-left text-[11px] font-semibold normal-case tracking-normal text-foreground shadow-xl">
          {why}
        </span>
      )}
    </span>
  );
}

// Seller verification flag (subscription_tier / profile check, localStorage fallback).
const SELLER_VERIFIED_KEY = "auguredu_seller_verified_v1";
function loadSellerVerifiedFlag(uid: string): boolean {
  try {
    const m = JSON.parse(localStorage.getItem(SELLER_VERIFIED_KEY) || "{}") as Record<string, unknown>;
    const v = m[uid];
    return v === true || (typeof v === "object" && v !== null && (v as { verified?: boolean }).verified === true);
  } catch { return false; }
}
function saveSellerVerifiedFlag(uid: string, ok: boolean, tier: string) {
  try {
    const m = JSON.parse(localStorage.getItem(SELLER_VERIFIED_KEY) || "{}") as Record<string, unknown>;
    m[uid] = ok ? { verified: true, tier, at: Date.now() } : false;
    localStorage.setItem(SELLER_VERIFIED_KEY, JSON.stringify(m));
  } catch { /* ignore */ }
}

const SELLER_TIERS_KEY = "auguredu_verified_sellers_v1";
type SellerMark = { tier: string; paid: boolean; verifiedStudent: boolean };
function loadSellerMarks(): Record<string, SellerMark> {
  try { return JSON.parse(localStorage.getItem(SELLER_TIERS_KEY) || "{}"); } catch { return {}; }
}
function saveSellerMarks(m: Record<string, SellerMark>) {
  try { localStorage.setItem(SELLER_TIERS_KEY, JSON.stringify(m)); } catch { /* ignore */ }
}


function isImageUrl(url: string) {
  return /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(url);
}

// Mini header cover — thumbnail only, NOT the readable body. If the listing has an
// image cover_url (uploaded first page), show it low-res; otherwise generate a clean
// university header cover from course code + title + subject. Click opens the note.
function NoteCover({ listing, onOpen, compact = false }: { listing: Listing; onOpen?: () => void; compact?: boolean }) {
  const url = (listing.coverUrl || "").trim();
  if (url && isImageUrl(url)) {
    return (
      <button type="button" onClick={onOpen} aria-label={`Cover for ${listing.title} — open note`} className="mb-3 block h-28 w-full overflow-hidden rounded-xl border border-border bg-card">
        <img src={url} alt="" className="h-full w-full object-cover opacity-90" loading="lazy" draggable={false} />
      </button>
    );
  }
  return (
    <button type="button" onClick={onOpen} aria-label={`Cover for ${listing.title} — open note`} className={`relative ${compact ? "h-24" : "h-28"} mb-3 block w-full overflow-hidden rounded-xl border border-border bg-gradient-to-br from-violet-500/25 via-card to-primary/10 text-left`}>
      <span aria-hidden className="pointer-events-none absolute -right-8 -top-10 h-32 w-32 rounded-full bg-violet-500/20 blur-xl" />
      <span aria-hidden className="pointer-events-none absolute -bottom-12 -left-6 h-28 w-28 rounded-full bg-primary/15 blur-xl" />
      <span className="relative flex h-full flex-col justify-between p-3">
        <span className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">Auguredu Notes</span>
          {url ? <span className="rounded-full bg-card px-2 py-0.5 text-[10px] font-semibold">PDF handout</span> : null}
          {listing.verified ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400"><BadgeCheck className="h-3 w-3" /> Verified</span> : null}
        </span>
        <span className="block">
          <span className="block text-lg font-bold leading-none tracking-tight">{listing.courseCode}</span>
          <span className="mt-1 line-clamp-2 block text-[13px] font-semibold leading-snug">{listing.title}</span>
          <span className="mt-1 block truncate text-[11px] leading-tight text-muted-foreground">{listing.subject} · {listing.sellerName}</span>
        </span>
      </span>
    </button>
  );
}


const SEEDS: Listing[] = [
  { id: "seed-1", title: "MTH 201 — Calculus cheat sheet", courseCode: "MTH 201", subject: "Mathematics", description: "Limits, differentiation and integration with worked examples from last semester's exams.", content: "Calculus cheat sheet:\n1. Limits: factorise, cancel, substitute.\n2. Differentiation: product, quotient and chain rules.\n3. Integration: reverse of the above; substitution and parts.\nPractice: differentiate x^3 ln x; integrate 2x e^(x^2).", priceNaira: 0, sellerId: null, sellerName: "Debola (demo)", verified: true, verifiedBy: "Lecturer review", createdAt: 1 , examBoard: "university" },
  { id: "seed-2", title: "PHY 102 — Mechanics summary", courseCode: "PHY 102", subject: "Physics", description: "Newton's laws, work-energy and moments, with thirty past-question drills.", content: "Mechanics summary:\n- F = ma, momentum p = mv, work W = Fd.\n- Energy: KE = 1/2 mv^2, PE = mgh.\n- 30 past-question drills with short answers included.", priceNaira: 800, sellerId: null, sellerName: "Aisha (demo)", verified: false, verifiedBy: null, createdAt: 2 , examBoard: "university" },
  { id: "seed-3", title: "CSC 301 — Database design notes", courseCode: "CSC 301", subject: "Computer Science", description: "ER diagrams, normalisation to 3NF, and SQL joins — clean and exam-focused.", content: "Database design:\n1. ER modelling: entities, attributes, relationships, keys.\n2. Normal forms: 1NF → 2NF → 3NF examples.\n3. SQL: SELECT, JOIN, GROUP BY, subqueries.\nDerby tip: normalise before you model.", priceNaira: 2000, sellerId: null, sellerName: "Tobi (demo)", verified: true, verifiedBy: "Lecturer review", createdAt: 3 , examBoard: "university" },
  { id: "seed-4", title: "ENG 101 — Effective communication notes", courseCode: "ENG 101", subject: "English", description: "Essay structure, comprehension drills and exam-day tips for first-year English.", content: "Effective communication:\n1. Essay plan: intro, 3 body points, conclusion.\n2. Comprehension: skim, note questions, answer in own words.\n3. Exam tips: allocate 10 mins reading, outline before writing.", priceNaira: 500, sellerId: null, sellerName: "Fatima (demo)", verified: false, verifiedBy: null, createdAt: 4 , examBoard: "university" },
  { id: "seed-5", title: "JAMB Physics — Mechanics & Waves crash notes", courseCode: "JAMB/PHY", subject: "Physics", description: "Newton laws, moments and wave formulae with worked drills for JAMB.", content: "JAMB Physics crash notes:\n1. F = ma, moment = F x distance; equilibrium needs resultant force and moment zero.\n2. Work-energy: KE = 1/2 mv^2.\n3. Waves: v = f x lambda; echo time = 2d / v.\nDrill: 5 kg at 10 m/s — KE? Answer: 250 J.", priceNaira: 800, sellerId: null, sellerName: "Seyi (demo)", verified: true, verifiedBy: "Lecturer review", examBoard: "jamb", createdAt: 5 },
  { id: "seed-6", title: "WAEC Chemistry — Acids, Bases & Salts", courseCode: "WAEC/CHEM", subject: "Chemistry", description: "pH, indicators and salt preparation in WAEC theory style.", content: "WAEC Chemistry notes:\n1. pH < 7 acidic, > 7 alkaline; indicators show the pH range.\n2. Soluble salts: precipitation method; insoluble salts: acid + metal, then filter.\n3. Neutralisation: acid + base -> salt + water.\nTip: write equations with state symbols.", priceNaira: 700, sellerId: null, sellerName: "Ngozi (demo)", verified: true, verifiedBy: "Lecturer review", examBoard: "waec", createdAt: 6 },
  { id: "seed-7", title: "NECO Biology — Cell & Transport summary", courseCode: "NECO/BIO", subject: "Biology", description: "Cell organelles, diffusion and active transport for NECO objective.", content: "NECO Biology notes:\n1. Organelles: nucleus (control), ribosome (protein), mitochondria (energy).\n2. Diffusion: high to low concentration; needs no energy.\n3. Active transport: low to high concentration; needs energy (ATP).\nDrill: which needs energy? Answer: active transport.", priceNaira: 600, sellerId: null, sellerName: "Emeka (demo)", verified: false, verifiedBy: null, examBoard: "neco", createdAt: 7 },
  { id: "seed-8", title: "JAMB Use of English — Concord & Idioms pack", courseCode: "JAMB/ENG", subject: "Use of English", description: "Grammatical concord, prepositions and idioms with past-style drills.", content: "JAMB English pack:\n1. Neither...nor / either...or: the verb agrees with the nearer subject.\n2. Prepositions: agree TO, congratulate ON, depend ON.\n3. Idioms: 'burn the candle at both ends' = work excessively hard.\nPractice: Neither the principal nor the teachers ___ present. Answer: were.", priceNaira: 500, sellerId: null, sellerName: "Halima (demo)", verified: true, verifiedBy: "Lecturer review", examBoard: "jamb", createdAt: 8 },
  { id: "seed-9", title: "JAMB Biology — Cells & Nutrition drill notes", courseCode: "JAMB/BIO", subject: "Biology", description: "Cell structure, enzymes and plant/animal nutrition — mapped to the JAMB Biology syllabus topics.", content: "JAMB Biology drill notes:\n1. Cell: nucleus controls the cell; chloroplast site of photosynthesis; mitochondria release energy.\n2. Enzymes: lower activation energy; pH and temperature change their rate; denatured enzymes stop working.\n3. Nutrition: photosynthesis needs light, water, CO2 and chlorophyll; animals need carbohydrates, proteins, fats, vitamins and minerals.\nTry: a leaf kept in darkness has no starch — why? Light is needed for photosynthesis.", priceNaira: 600, sellerId: null, sellerName: "Ibrahim (demo)", verified: true, verifiedBy: "Lecturer review", examBoard: "jamb", createdAt: 9 },
  { id: "seed-10", title: "WAEC Mathematics — Number, Algebra & Geometry", courseCode: "WAEC/MTH", subject: "Mathematics", description: "Number bases, sequences, algebra and plane geometry — in WAEC syllabus order.", content: "WAEC Mathematics notes:\n1. Number bases: convert to base 10 first, then work the operation — e.g. 1011_2 = 11_10.\n2. Sequences: AP nth term = a + (n-1)d; GP multiplies by the common ratio each step.\n3. Indices: a^m x a^n = a^(m+n); (a^m)^n = a^(mn).\n4. Geometry: angles in a triangle add to 180 degrees; alternate angles on parallel lines are equal.\nTry: 7th term of 3, 7, 11, ...? d = 4, a = 3, so 3 + 6x4 = 27.", priceNaira: 700, sellerId: null, sellerName: "Chidi (demo)", verified: true, verifiedBy: "Lecturer review", examBoard: "waec", createdAt: 10 },
  { id: "seed-11", title: "NECO English Language — Comprehension & Summary tips", courseCode: "NECO/ENG", subject: "English Language", description: "Comprehension reading, summary writing and oral forms for NECO candidates.", content: "NECO English notes:\n1. Comprehension: read the questions first, skim the passage, then answer in your own words.\n2. Summary: pick the main ideas of each paragraph, keep the title, write in your own words — do not copy sentences.\n3. Oral forms: know words for stress, intonation, and sounds that change at word boundaries.\nTry: your summary should be about one-third the length of the original.", priceNaira: 500, sellerId: null, sellerName: "Amina (demo)", verified: false, verifiedBy: null, examBoard: "neco", createdAt: 11 },
  { id: "seed-12", title: "NECO Chemistry — Separation, Acids & Metals", courseCode: "NECO/CHEM", subject: "Chemistry", description: "Separation techniques, acid-base reactions and reactivity — NECO objective style.", content: "NECO Chemistry notes:\n1. Separation: filtration for insoluble solids, evaporation to get salt from solution, distillation for liquids with different boiling points.\n2. Acids and bases: acid + metal -> salt + hydrogen; acid + base -> salt + water.\n3. Reactivity: potassium and sodium react fast with water; copper barely reacts — that is why copper is used for wires.\nTry: how do you get salt from seawater? Evaporate or distil — both use the boiling point difference.", priceNaira: 600, sellerId: null, sellerName: "Bello (demo)", verified: true, verifiedBy: "Lecturer review", examBoard: "neco", createdAt: 12 },
  { id: "seed-13", title: "WAEC English Language — Comprehension & Summary made simple", courseCode: "WAEC/ENG", subject: "English Language", description: "How to read comprehension passages, summarise in your own words, and avoid losing marks in the oral forms section.", content: "WAEC English pack:\n1. Comprehension: read the questions BEFORE the passage, underline keywords, then skim once and answer in short complete sentences.\n2. Summary: find the main idea of each paragraph (usually the first or last sentence), drop examples and details, and write in your own words.\n3. Oral forms: know word/letter sounds, stress patterns, and silent letters — e.g. 'knight' (k is silent), 'write' (w silent).\nTry: keep your summary to about one-third of the original passage length.", priceNaira: 600, sellerId: null, sellerName: "Funmi (demo)", verified: true, verifiedBy: "Lecturer review", examBoard: "waec", createdAt: 13 },
  { id: "seed-14", title: "JAMB Mathematics — Algebra & Number Bases drills", courseCode: "JAMB/MTH", subject: "Mathematics", description: "Indices, logarithms, sequences and base conversions with step-by-step worked examples.", content: "JAMB Mathematics pack:\n1. Number bases: convert everything to base 10 first, then do the operation. 1101_2 = 13_10.\n2. Indices: x^a x^b = x^(a+b); (x^a)^b = x^(ab); x^-n = 1/x^n.\n3. Logs: log(ab) = log a + log b; log a^m = m log a.\n4. AP: nth term = a + (n-1)d. GP: nth term = ar^(n-1).\nTry: 5th term of 2, 6, 10, ...? d = 4, so 2 + 4x4 = 18.", priceNaira: 750, sellerId: null, sellerName: "Kola (demo)", verified: true, verifiedBy: "Lecturer review", examBoard: "jamb", createdAt: 14 },
  { id: "seed-15", title: "NECO Physics — Motion, Force & Pressure notes", courseCode: "NECO/PHY", subject: "Physics", description: "Speed, velocity, acceleration, F = ma, density and pressure — the core NECO objective topics in plain language.", content: "NECO Physics pack:\n1. Motion: speed = distance/time; velocity = displacement/time; acceleration = change in velocity/time.\n2. Newton's second law: F = ma — double the force, double the acceleration for the same mass.\n3. Density: mass/volume. Water is 1000 kg/m3.\n4. Pressure: force/area — a sharp needle has tiny area, so pressure is huge.\nTry: a car travels 100 m in 5 s — speed? 20 m/s.", priceNaira: 650, sellerId: null, sellerName: "Yusuf (demo)", verified: false, verifiedBy: null, examBoard: "neco", createdAt: 15 },
  { id: "seed-16", title: "WAEC Geography — Maps, Weather & Climate", courseCode: "WAEC/GEO", subject: "Geography", description: "Map reading, weather elements and climate regions — WAEC theory and objective in one pack.", content: "WAEC Geography pack:\n1. Maps: use scale (1 cm = X km), compass bearings, and grid references (eastings before northings).\n2. Weather elements: temperature, rainfall, humidity, wind, pressure — and instruments that measure each.\n3. Climate: equatorial (hot, wet all year), savanna (wet/dry seasons), desert (very low rain).\n4. Rocks: igneous (volcanic, hard), sedimentary (layered, e.g. limestone), metamorphic (changed by heat/pressure).\nTry: which climate has two rainy peaks? Savanna — bimodal rainfall.", priceNaira: 700, sellerId: null, sellerName: "Hauwa (demo)", verified: true, verifiedBy: "Lecturer review", examBoard: "waec", createdAt: 16 },
  { id: "seed-17", title: "JAMB Literature in English — Prose, Poetry & Drama guide", courseCode: "JAMB/LIT", subject: "Literature in English", description: "Themes, characters and literary devices for the JAMB Literature syllabus — plus how to answer unseen passages.", content: "JAMB Literature pack:\n1. Prose: novels — themes (colonialism, betrayal, ambition), characters (hero, foil, protagonist), and narration (first/third person).\n2. Poetry: devices — metaphor, simile, personification, alliteration; tone and mood; imagery.\n3. Drama: playwright, acts/scenes, chorus, soliloquy (speaking alone), aside (speaking to the audience).\n4. Unseen passages: read the title and questions first, note themes, then answer in your own words.\nTry: 'He is a lion in the assembly' — what device? Metaphor.", priceNaira: 550, sellerId: null, sellerName: "Bola (demo)", verified: false, verifiedBy: null, examBoard: "jamb", createdAt: 17 },
  { id: "seed-18", title: "NECO Economics — Demand, Supply & Market Structures", courseCode: "NECO/ECO", subject: "Economics", description: "Law of demand and supply, elasticity, and market types — written in simple exam-ready language.", content: "NECO Economics pack:\n1. Demand: the more the price, the less people buy (inverse relationship). Shifters: income, tastes, price of substitutes.\n2. Supply: the more the price, the more producers sell. Shifters: cost of inputs, technology, number of sellers.\n3. Equilibrium: demand = supply at the market price.\n4. Markets: perfect competition (many sellers, same product), monopoly (one seller), oligopoly (a few big sellers).\nTry: if the price of garri rises, what happens to demand for yam? It rises — substitutes.", priceNaira: 700, sellerId: null, sellerName: "Tunde (demo)", verified: true, verifiedBy: "Lecturer review", examBoard: "neco", createdAt: 18 },
  { id: "seed-19", title: "WAEC Agricultural Science — Crops, Soils & Livestock", courseCode: "WAEC/AGR", subject: "Agricultural Science", description: "Soil types, crop production and livestock management — the WAEC agriculture syllabus in short notes.", content: "WAEC Agriculture pack:\n1. Soils: loam (best for crops), clay (hard, holds water), sand (loose, drains fast). Improve soil with manure and compost.\n2. Crop production: land preparation, seed selection, spacing, weeding, pest control, harvesting.\n3. Livestock: cattle (beef/dairy), poultry (broilers/layers), goats/sheep — feed, housing and disease prevention.\n4. Composting turns crop remains into manure and improves soil fertility.\nTry: why is loam ideal? It balances air, water and nutrients.", priceNaira: 600, sellerId: null, sellerName: "Efe (demo)", verified: true, verifiedBy: "Lecturer review", examBoard: "waec", createdAt: 19 },
  { id: "seed-20", title: "JAMB Chemistry — Atomic Structure & Mole Concept", courseCode: "JAMB/CHEM", subject: "Chemistry", description: "Subatomic particles, electron arrangement, and mole calculations with easy worked examples.", content: "JAMB Chemistry pack:\n1. Atom: protons + neutrons = nucleus; electrons orbit. Atomic number = protons; mass number = protons + neutrons.\n2. Electron arrangement (1-8 rule for first levels): 2, 8, 8... e.g. sodium (11) = 2,8,1.\n3. Moles: moles = mass / molar mass; moles = volume / 24 dm3 at RTP (room temperature and pressure).\n4. Avogadro constant: 1 mole = 6.02 x 10^23 particles.\nTry: 4 g of hydrogen (H2, Mr = 2) — moles? 4/2 = 2 moles.", priceNaira: 750, sellerId: null, sellerName: "Segun (demo)", verified: true, verifiedBy: "Lecturer review", examBoard: "jamb", createdAt: 20 },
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

async function downloadText(l: Listing) {
  if (l.attachmentPath) {
    try {
      const { data, error } = await supabase.storage.from("note-attachments").createSignedUrl(l.attachmentPath, 300);
      if (!error && data?.signedUrl) {
        const a = document.createElement("a");
        a.href = data.signedUrl;
        a.download = l.attachmentName ?? l.title;
        a.target = "_blank";
        a.rel = "noopener";
        a.click();
        return;
      }
    } catch { /* fall through to text download */ }
  }
  const blob = new Blob([`${l.title}\n${l.courseCode} — ${l.subject} · ${EXAM_BOARD_LABEL[(l.examBoard ?? "university") as ExamBoard]}\nSeller: ${l.sellerName}${l.verified ? " · Verified by a lecturer" : ""}\n\n${l.description}\n\n${l.content}`], { type: "text/plain;charset=utf-8" });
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
    examBoard: ((r.exam_board ?? "university") as string) as ExamBoard,
    description: r.description, content: r.content,
    priceNaira: Math.min(MAX_NOTE_PRICE_NAIRA, Math.max(0, Number(r.price_naira ?? 0))), sellerId: r.seller_id ?? null,
    sellerName: r.seller_name ?? "Student", verified: !!r.verified,
    verifiedBy: r.verified_by ?? null,
    reviewStatus: ((r.review_status ?? "approved") as string) as ReviewStatus,
    reviewNote: r.review_note ?? null,
    createdAt: r.created_at ? new Date(r.created_at).getTime() : 0,
    coverUrl: (r.cover_url ?? r.coverUrl ?? null) as string | null,
    attachmentPath: (r.attachment_path ?? null) as string | null,
    attachmentName: (r.attachment_name ?? null) as string | null,
    contentHash: (r.content_hash ?? null) as string | null,
    fileHash: (r.file_hash ?? null) as string | null,
  };
}

function listingToRow(l: Listing, userId: string, sellerName: string) {
  return {
    title: l.title, course_code: l.courseCode, subject: l.subject, exam_board: l.examBoard ?? "university",
    description: l.description, content: l.content, price_naira: l.priceNaira,
    seller_id: userId, seller_name: sellerName,
    attachment_path: l.attachmentPath ?? null, attachment_name: l.attachmentName ?? null,
    content_hash: l.contentHash ?? null, file_hash: l.fileHash ?? null,
    verified: !!l.verified, verified_by: l.verifiedBy ?? null, review_status: (l.reviewStatus ?? "pending_review") as ReviewStatus,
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

const SEED_UUID: Record<string, string> = Object.fromEntries(
  SEEDS.map((s, i) => [s.id, `a0000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`]),
);
const SEED_SYNC_KEY = "auguredu_notes_seeds_synced_v44";

async function syncSeeds(): Promise<void> {
  // Insert any missing demo listings (by stable UUID, idempotent). Fire-and-forget.
  try {
    if (localStorage.getItem(SEED_SYNC_KEY) === "1") return;
    const rows = SEEDS.map((x) => ({
      id: SEED_UUID[x.id], seller_name: x.sellerName, title: x.title, course_code: x.courseCode,
      subject: x.subject, exam_board: x.examBoard, description: x.description, content: x.content,
      price_naira: Math.min(MAX_NOTE_PRICE_NAIRA, x.priceNaira), verified: x.verified, verified_by: x.verifiedBy,
    }));
    const { error } = await supabase.from("notes_market_listings").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
    if (!error) localStorage.setItem(SEED_SYNC_KEY, "1");
  } catch { /* guests/anon cannot insert — local merge below still shows the exam notes */ }
}

function NotesMarketPage() {
  const { user } = useAuth();
  const [listings, setListings] = useState<Listing[]>(SEEDS);
  const [usingSupabase, setUsingSupabase] = useState(false);
  const [sharedChecked, setSharedChecked] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Listing | null>(null);
  const [owned, setOwned] = useState<Record<string, boolean>>({});
  const [paying, setPaying] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [migrating, setMigrating] = useState(false);
  const [form, setForm] = useState({ title: "", courseCode: "", subject: "", examBoard: "university" as ExamBoard, department: "all" as "all" | "Arts" | "Commercial" | "Science", description: "", content: "", price: "" });
  const [pickedFile, setPickedFile] = useState<File | null>(null);
  const [pickedFileHash, setPickedFileHash] = useState<string | null>(null);
  const [uploadingFile, setUploadingFile] = useState(false);
  const onPickFile = async (f: File | undefined) => {
    if (!f) return;
    if (!(/\.pdf$/i.test(f.name) || f.type === "application/pdf" || f.type.startsWith("image/"))) { alert("Please pick a PDF or a picture (image)."); return; }
    if (f.size > 10 * 1024 * 1024) { alert("File is too large — max 10 MB."); return; }
    setPickedFile(f);
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      let h = 0x811c9dc5;
      for (let i = 0; i < buf.length; i++) { h ^= buf[i]; h = Math.imul(h, 0x01000193); }
      setPickedFileHash(("00000000" + (h >>> 0).toString(16)).slice(-8));
    } catch { setPickedFileHash(null); }
  };
  const [boardFilter, setBoardFilter] = useState<"all" | ExamBoard>("all");
  const [isPremium, setIsPremium] = useState(false);
  const [myTier, setMyTier] = useState("free");
  const [hasPriorPurchase, setHasPriorPurchase] = useState(false);
  const [wallet, setWallet] = useState<WalletState>({ balance: 0, pending: 0, points: 0 });
  const [walletTxs, setWalletTxs] = useState<WalletTx[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [showWithdraw, setShowWithdraw] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [showBuyPoints, setShowBuyPoints] = useState(false);
  const [buyPtsAmount, setBuyPtsAmount] = useState("500");
  const [buyingPts, setBuyingPts] = useState(false);
  const [wForm, setWForm] = useState({ amount: "", bankName: "", accountNumber: "", accountName: "" });
  const [usingWalletDb, setUsingWalletDb] = useState(false);
  const [groupShares, setGroupShares] = useState<Record<string, GroupShare>>({});
  const [sellerMarks, setSellerMarks] = useState<Record<string, SellerMark>>(loadSellerMarks);
  const [myProfile, setMyProfile] = useState<{ username: string | null; school: string | null; level: string | null; verifiedStudent: boolean } | null>(null);
  const [showVerifyGate, setShowVerifyGate] = useState(false);
  const [notesNotifs, setNotesNotifs] = useState<NoteNotif[]>([]);
  const [noteRequests, setNoteRequests] = useState<NoteRequestRow[]>([]);
  const [reqDismissed, setReqDismissed] = useState<Record<string, boolean>>(loadDismissLocal);
  const [showRequestForm, setShowRequestForm] = useState(false);
  const [reqForm, setReqForm] = useState({ title: "", courseCode: "", subject: "", examBoard: "university", department: "all", details: "" });
  const [sendingReq, setSendingReq] = useState(false);
  // Notes-tab notifications: payment, Premium activation, note purchase/sale.
  const notifyNotes = async (kind: string, title: string, body: string) => {
    if (!user) return;
    try {
      const row = { user_id: user.id, kind, title, body, href: "/notes-market" };
      const { data, error } = await (supabase as any).from("notifications").insert(row).select("*").maybeSingle();
      if (!error && data) setNotesNotifs((prev) => [data as NoteNotif, ...prev].slice(0, 30));
    } catch { /* toast/alert already informed the buyer; notification is best-effort */ }
  };
  const loadNotesNotifs = async () => {
    if (!user) { setNotesNotifs([]); return; }
    try {
      const { data } = await (supabase as any).from("notifications").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(30);
      const all = ((data as NoteNotif[]) ?? []).filter((n) => n.kind === "payment" || n.kind === "note_sale" || n.kind === "note_purchase" || n.href === "/notes-market");
      setNotesNotifs(all);
    } catch { /* ignore */ }
  };
  useEffect(() => {
    if (!user) return;
    void loadNotesNotifs();
    const channel = (supabase as any).channel(`notif-notes-${user.id}`).on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` }, () => void loadNotesNotifs()).subscribe();
    return () => { (supabase as any).removeChannel(channel); };
  }, [user?.id]);

  const loadNoteRequests = async () => {
    if (!user) return;
    try {
      const { data: reqs, error } = await (supabase as any).from("note_requests").select("*").eq("status", "open").order("created_at", { ascending: false }).limit(50);
      if (error || !reqs) { const l = loadRequestsLocal(); setNoteRequests(l); return; }
      const dismissed: Record<string, boolean> = { ...loadDismissLocal() };
      try {
        const { data: dis } = await (supabase as any).from("note_request_dismissals").select("request_id").eq("user_id", user.id);
        if (dis) (dis as any[]).forEach((d) => { dismissed[String(d.request_id)] = true; });
      } catch { /* local only */ }
      setReqDismissed(dismissed); saveDismissLocal(dismissed);
      setNoteRequests(((reqs as any[]) ?? []).filter((r) => !dismissed[String(r.id)]));
    } catch { setNoteRequests(loadRequestsLocal()); }
  };
  useEffect(() => { void loadNoteRequests(); }, [user?.id]);

  const submitNoteRequest = async () => {
    if (!user) { alert("Please sign in to request a note."); return; }
    if (!reqForm.title.trim()) { alert("Add the note title you're looking for."); return; }
    setSendingReq(true);
    try {
      const row = {
        requester_id: user.id,
        requester_name: ((user.user_metadata as any)?.full_name ?? user.email ?? "Campus user") as string,
        title: reqForm.title.trim(), subject: reqForm.subject.trim() || "General",
        course_code: reqForm.courseCode.trim() || null,
        exam_board: reqForm.examBoard, department: reqForm.examBoard === "university" ? null : reqForm.department,
        details: reqForm.details.trim() || null, status: "open",
      };
      const localRow: NoteRequestRow = { id: "local-req-" + Date.now(), requester_id: user.id, requester_name: row.requester_name, title: row.title, subject: row.subject, course_code: row.course_code, exam_board: row.exam_board, department: row.department, details: row.details, status: "open", created_at: new Date().toISOString() };
      try {
        const { error } = await (supabase as any).from("note_requests").insert(row);
        if (error) throw new Error(error.message);
        saveRequestsLocal([localRow, ...loadRequestsLocal()]);
        setNoteRequests((prev) => [localRow, ...prev]);
        // Requester confirmation
        void notifyNotes("note_request", "Your note request is out: " + row.title, "Everyone on Campus has been asked. If someone has it, they'll offer it right here. When it's live on the market, this request fulfills itself.");
        alert("Request sent — everyone on Campus has been asked. You'll see offers here.");
      } catch {
        saveRequestsLocal([localRow, ...loadRequestsLocal()]);
        setNoteRequests((prev) => [localRow, ...prev]);
        alert("Saved on this device — Campus broadcast needs the note_requests SQL run in Supabase, then it will go to everybody.");
      }
      setReqForm({ title: "", courseCode: "", subject: "", examBoard: "university", department: "all", details: "" });
      setShowRequestForm(false);
    } finally { setSendingReq(false); }
  };

  const dismissNoteRequest = async (r: NoteRequestRow) => {
    const next = { ...reqDismissed, [r.id]: true };
    setReqDismissed(next); saveDismissLocal(next);
    setNoteRequests((prev) => prev.filter((x) => x.id !== r.id));
    if (!r.id.startsWith("local-req-") && user) {
      try { await (supabase as any).from("note_request_dismissals").insert({ request_id: r.id, user_id: user.id }); } catch { /* local dismissal already hides it */ }
      try { await (supabase as any).from("note_request_dismissals").upsert({ request_id: r.id, user_id: user.id }, { onConflict: "request_id,user_id", ignoreDuplicates: true }); } catch { /* ignore */ }
    }
    alert("Got it — we won't message you about this request again.");
  };

  const haveNote = async (r: NoteRequestRow) => {
    if (!user) { alert("Please sign in first."); return; }
    if (!r.id.startsWith("local-req-")) {
      try {
        await (supabase as any).from("note_request_responses").insert({ request_id: r.id, seller_id: user.id, listing_id: null });
      } catch { /* best-effort */ }
      try {
        await (supabase as any).from("notifications").insert({ user_id: r.requester_id, kind: "note_request", title: "Someone on Campus has the note you're looking for: " + r.title, body: "Tap I have it and add it to the Notes Marketplace — it will go straight to them once Oga AI approves it.", href: "/notes-market" });
      } catch { /* best-effort */ }
    }
    // Prefill the Sell tab with the requested note
    setForm({ title: r.title, courseCode: r.course_code ?? r.subject ?? "General", subject: r.subject ?? "", examBoard: (r.exam_board as ExamBoard) ?? "university", department: ((r.department as string) ?? "all") as any, description: r.details ?? "", content: "", price: "" });
    setShowUpload(true);
    alert("I have it — add it in the Sell tab (prefilled with what they asked for). Oga AI reads it before it goes live, and the requester gets notified when it's live.");
  };

  // Shared-first boot: try Supabase (signed in or guest read), fall back to localStorage.
  useEffect(() => {
    let cancelled = false;
    setOwned(loadOwned());
    setListings(loadLocal());

    (async () => {
      if (user) {
        try {
          const { data: prof } = await supabase.from("profiles").select("subscription_tier, subscription_expires_at, display_name, username, school, level, is_verified_student").eq("id", user.id).maybeSingle();
          const tier = ((prof as { subscription_tier?: string } | null)?.subscription_tier ?? "free");
          const exp = (prof as { subscription_expires_at?: string | null } | null)?.subscription_expires_at;
          const premium = tier !== "free" && (!exp || new Date(exp).getTime() > Date.now());
          if (!cancelled) { setIsPremium(premium); setMyTier(tier); }
          if (!cancelled && prof) {
            const p = prof as unknown as { username?: string | null; school?: string | null; level?: string | null; is_verified_student?: boolean };
            setMyProfile({ username: p.username ?? null, school: p.school ?? null, level: p.level ?? null, verifiedStudent: !!p.is_verified_student });
            saveSellerVerifiedFlag(user.id, premium || !!p.is_verified_student, tier);
          }
          // Wallet load (Supabase-first, localStorage fallback — never blank)
          let w = loadWalletLocal(); let txs = loadTxLocal(); let wds = loadWithdrawLocal(); let dbOk = false;
          try {
            const { data: wrow, error: werr } = await supabase.from("user_wallets").select("*").eq("user_id", user.id).maybeSingle();
            if (!werr) {
              dbOk = true;
              if (wrow) w = { balance: Number((wrow as any).naira_balance||0), pending: Number((wrow as any).pending_naira||0), points: Number((wrow as any).points_balance||0) };
              else {
                // create wallet, grant Premium points on first premium view
                const startPoints = tier.includes("lecturer") ? PREMIUM_MONTHLY_POINTS : tier !== "free" ? BASIC_MONTHLY_POINTS : FREE_STARTER_POINTS;
                await supabase.from("user_wallets").insert({ user_id: user.id, naira_balance: 0, pending_naira: 0, points_balance: startPoints });
                w = { balance: 0, pending: 0, points: startPoints };
                if (premium || startPoints > 0) txs = [{ id: "grant-"+Date.now(), kind: "points_grant", amountNaira: 0, amountPoints: startPoints, createdAt: Date.now() }, ...txs];
                saveGrants({ ...loadGrants(), [premium ? "premium" : "free"]: Date.now() });
              }
              // Monthly Premium grant: ensure at least 2,500 if balance is 0 (documented grant)
              if (premium && w.points === 0 && (wrow as any)?.points_balance === 0) {
                const tierGrant = tier.includes("lecturer") ? PREMIUM_MONTHLY_POINTS : BASIC_MONTHLY_POINTS;
                w = { ...w, points: tierGrant };
                await supabase.from("user_wallets").update({ points_balance: tierGrant, updated_at: new Date().toISOString() }).eq("user_id", user.id);
                txs = [{ id: "grant-"+Date.now(), kind: "points_grant", amountNaira: 0, amountPoints: tierGrant, createdAt: Date.now() }, ...txs];
              }
              // Free monthly stipend: +300 pts every 30+ days (smaller than Premium's 2,500/mo)
              if (!premium) {
                const grants = loadGrants(); const last = grants.free ?? 0;
                if (Date.now() - last > 30 * 24 * 3600 * 1000) {
                  w = { ...w, points: w.points + FREE_MONTHLY_POINTS };
                  await supabase.from("user_wallets").update({ points_balance: w.points, updated_at: new Date().toISOString() }).eq("user_id", user.id);
                  txs = [{ id: "grant-"+Date.now(), kind: "points_grant", amountNaira: 0, amountPoints: FREE_MONTHLY_POINTS, createdAt: Date.now() }, ...txs];
                  saveGrants({ ...grants, free: Date.now() });
                }
              }
              const { data: txrows } = await supabase.from("wallet_transactions").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(30);
              if (txrows && (txrows as any[]).length) txs = (txrows as any[]).map((r:any)=>({ id:r.id, kind:r.kind, amountNaira:Number(r.amount_naira||0), amountPoints:Number(r.amount_points||0), listingId:r.listing_id, createdAt: r.created_at?new Date(r.created_at).getTime():0 }));
              const { data: wdrows } = await supabase.from("withdrawal_requests").select("*").eq("user_id", user.id).order("created_at", { ascending: false }).limit(20);
              if (wdrows && (wdrows as any[]).length) wds = (wdrows as any[]).map((r:any)=>{ const gross = Number(r.amount_naira||0); const hasFee = r.fee_naira != null; const hasPayout = r.payout_naira != null; const feeNaira = hasFee ? Number(r.fee_naira||0) : 0; const payoutNaira = hasPayout ? Number(r.payout_naira||0) : gross; return { id:r.id, amountNaira:gross, feeNaira, payoutNaira, bankName:r.bank_name||"", accountNumber:r.account_number||"", accountName:r.account_name||"", status:r.status||"Requested", createdAt: r.created_at?new Date(r.created_at).getTime():0 }; });
              // Withdrawal eligibility: Premium/Lecturer instant; Basic/Free need a prior purchase (note or points pack).
              let hasPurchase = false;
              try {
                const { data: buyRows } = await supabase.from("notes_market_purchases").select("amount_naira,status").eq("buyer_id", user.id).limit(20);
                if (buyRows && (buyRows as any[]).some((b:any)=> Number(b.amount_naira||0)>0 && ["paid","approved","settled"].includes(String(b.status||"paid")))) hasPurchase = true;
              } catch {}
              if (!hasPurchase) {
                try {
                  const { data: ptRows } = await supabase.from("wallet_transactions").select("kind,amount_points").eq("user_id", user.id).in("kind", ["points_purchase","points_spend"]).limit(20);
                  if (ptRows && (ptRows as any[]).some((t:any)=> t.kind==="points_purchase" ? Number(t.amount_points||0)>0 : Number(t.amount_points<0))) hasPurchase = true;
                } catch {}
              }
              if (!hasPurchase && txs.some((t)=> (t.kind==="points_purchase" && t.amountPoints>0) || (t.kind==="points_spend" && t.amountPoints<0))) hasPurchase = true;
              if (!cancelled) setHasPriorPurchase(hasPurchase);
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
        // Exam/demo seeds are app-canonical: any title not yet in the shared table is
        // merged locally so JAMB/WAEC/NECO counts are correct even before SQL runs,
        // and syncSeeds() pushes missing rows into Supabase once per browser.
        const sharedTitles = new Set(rows.map((r) => r.title));
        const missing = SEEDS.filter((x) => !sharedTitles.has(x.title));
        if (missing.length) rows = [...missing, ...rows];
        void syncSeeds();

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
            // Group shares from Supabase (cols land with the group-share migration; best-effort).
            try {
              const { data: shareRows } = await supabase.from("notes_market_purchases").select("listing_id,buyer_id,share_count,shared_with_user_ids").limit(100);
              if (shareRows && (shareRows as any[]).length) {
                const gsLocal = loadGroupShares();
                (shareRows as any[]).forEach((r) => {
                  const ids = Array.isArray(r.shared_with_user_ids) ? r.shared_with_user_ids.map(String) : [];
                  if (ids.length) gsLocal[r.listing_id] = { listingId: r.listing_id, buyerId: String(r.buyer_id), sharedWith: ids, lastReopenedAt: 0 };
                });
                saveGroupShares(gsLocal);
                if (!cancelled) setGroupShares({ ...gsLocal });
              }
            } catch { /* columns not live yet */ }
            if (!cancelled) setGroupShares(loadGroupShares());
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

  // Oga AI review runner: ask the server to read one pending note now.
  const reviewNowFn = useServerFn(reviewSubmittedNote);
  const [reviewing, setReviewing] = useState<string | null>(null);
  const reviewAttempted = useRef<Set<string>>(new Set());
  const runReview = async (id: string): Promise<string> => {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return "pending";
    setReviewing(id);
    try {
      const r: any = await reviewNowFn({ data: { id } });
      const shared = await fetchShared();
      if (shared.ok) { setListings(shared.rows); setUsingSupabase(true); saveLocal(shared.rows); }
      if (r?.status === "approved") {
        // Fulfill any matching campus note request (best-effort)
        try {
          const mine = await (supabase as any).from("note_requests").select("*").eq("status", "open").limit(50);
          const match = ((mine?.data as any[]) ?? []).find((x: any) => x.title && r.title && x.title.toLowerCase() === String(r.title).toLowerCase());
          if (match && match.id) {
            await (supabase as any).from("note_requests").update({ status: "fulfilled", fulfilled_listing_id: id }).eq("id", match.id);
            await (supabase as any).from("notifications").insert({ user_id: match.requester_id, kind: "note_request", title: "Your requested note is live: " + (r.title ?? match.title), body: "Someone on Campus added it. Find it in the Notes Marketplace — Oga AI has approved it.", href: "/notes-market" });
            void loadNoteRequests();
          }
        } catch { /* trigger also fulfills server-side */ }
        alert("Oga AI approved your note — it is LIVE on the market board now.");
        void notifyNotes("payment", "Your note is live — " + (r.title ?? ""), "Oga AI read your note and approved it. It is now live on the market board.");
      } else if (r?.status === "rejected") {
        alert("Oga AI needs changes on this note: " + (r.reason || "please fix it and resubmit."));
      }
      return (r?.status as string) ?? "pending";
    } catch {
      return "pending";
    } finally {
      setReviewing(null);
    }
  };

  // Auto-check my pending notes once per page load (covers the ~30 min window).
  useEffect(() => {
    if (!user) return;
    const mine = listings.filter((l) => l.sellerId === user.id && (l.reviewStatus ?? "approved") === "pending_review");
    for (const l of mine) {
      if (!reviewAttempted.current.has(l.id)) {
        reviewAttempted.current.add(l.id);
        void runReview(l.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, listings.length]);

  // Admin (owner) — unlimited: download any note free, no group limit, no reopen charge.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const emailAdmin = !!user && (user.email ?? "").toLowerCase().trim() === CREATOR_EMAIL.toLowerCase();
      let serverAdmin = false;
      try { const r: any = await isAdmin(); serverAdmin = !!r?.admin; } catch {}
      if (!cancelled) setIsAdminUser(emailAdmin || serverAdmin);
    })();
    return () => { cancelled = true; };
  }, [user]);

  const isLecturerActive = myTier.includes("lecturer") && isPremium;
  const withdrawalEligible = isLecturerActive || hasPriorPurchase;
  const withdrawalSpeed = isLecturerActive ? "instant" : "processing";
  const withdrawalLocked = !withdrawalEligible;
  // v50: Locked bucket = withdrawals still in flight (Requested/Processing). Their gross was already
  // deducted from Available at request time, so this money cannot be re-spent or re-withdrawn.
  const lockedProcessing = withdrawals.filter((w) => ["requested", "processing"].includes(String(w.status || "").toLowerCase()));
  const lockedGross = lockedProcessing.reduce((sum, w) => sum + Number(w.amountNaira || 0), 0);
  const lockedPayout = lockedProcessing.reduce((sum, w) => sum + Number(w.payoutNaira ?? w.amountNaira ?? 0), 0);
  const lockedFee = lockedProcessing.reduce((sum, w) => sum + Number(w.feeNaira ?? 0), 0);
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
      if (sellerId !== user?.id) {
        try {
          await (supabase as any).from("notifications").insert({
            user_id: sellerId, kind: "note_sale",
            title: "Your note sold — \u20a6" + amountNaira,
            body: viaPoints
              ? "A Premium buyer paid with points (\u20a6" + amountNaira + " credited in cash to your wallet). Premium points helped the seller earn."
              : "Your note was paid for via Paystack — \u20a6" + amountNaira + " credited to your seller wallet.",
            href: "/notes-market",
          });
        } catch { /* best-effort */ }
      }
    } catch { /* local fallback below */ }
    // If seller is me, mirror to local wallet UI instantly
    if (user && sellerId === user.id) {
      setWallet((w) => { const nw = { ...w, balance: w.balance + amountNaira }; saveWalletLocal(nw); return nw; });
      addTx({ id: "tx-"+Date.now(), kind, amountNaira, amountPoints: pointsCost, listingId, createdAt: Date.now() });
    }
  };

  const buyWithPoints = async (l: Listing) => {
    if (isAdminUser) { downloadText(l); return; }
    if (!user) { alert("Please sign in to buy with points."); return; }
    if (l.priceNaira <= 0) { markOwned(l.id); return; }
    if (owned[l.id]) { downloadText(l); return; }
    const ptsCost = pointsForNaira(l.priceNaira);
    if (wallet.points < ptsCost) { alert(`Not enough points — you have ${fmtPts(wallet.points)}, this note is ${fmtPts(ptsCost)} (1 pt = ₦1). Free: 2,000-pt starter + 300/mo. Basic: 1,500/mo. Premium: 2,500/mo.`); return; }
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
      setHasPriorPurchase(true);
      await creditSeller(l.sellerId, l.priceNaira, l.id, true, ptsCost);
      void notifyNotes("note_purchase", "Note purchased — " + l.title, "You paid " + fmtPts(ptsCost) + " (\u20a6" + l.priceNaira + ") for this note." + (isPremium ? " Premium points helped the seller earn the cash value." : "") + " Download is ready.");
      alert("Bought with points — seller credited in Naira. Download is ready.");
      if (selected?.id === l.id) setSelected(l);
    } finally { setPaying(null); }
  };

  const buyPointsFlow = async () => {
    if (!user) { alert("Sign in to buy points."); return; }
    const pts = Math.floor(Number(buyPtsAmount) || 0);
    if (pts <= 0) { alert("Enter how many points you want to buy."); return; }
    if (pts > MAX_NOTE_POINTS) { alert(`Max ${MAX_NOTE_POINTS.toLocaleString()} pts per purchase. Choose \u20a6500, \u20a61,000 or \u20a61,500.`); return; }
    setBuyingPts(true);
    const credit = async (ref: string) => {
      const nw = { ...wallet, points: wallet.points + pts }; setWallet(nw); saveWalletLocal(nw);
      addTx({ id: "pts-buy-" + Date.now(), kind: "points_purchase", amountNaira: 0, amountPoints: pts, createdAt: Date.now() });
      setHasPriorPurchase(true);
      try {
        const { data: wrow } = await supabase.from("user_wallets").select("*").eq("user_id", user.id).maybeSingle();
        if (wrow) await supabase.from("user_wallets").update({ points_balance: nw.points, updated_at: new Date().toISOString() }).eq("user_id", user.id);
        else await supabase.from("user_wallets").insert({ user_id: user.id, naira_balance: 0, pending_naira: 0, points_balance: nw.points });
        await supabase.from("wallet_transactions").insert({ user_id: user.id, kind: "points_purchase", amount_naira: pts, amount_points: pts, reference: ref });
      } catch {}
      setShowBuyPoints(false);
      void notifyNotes("payment", "Points credited — " + fmtPts(pts), "Your points payment was confirmed. Balance is now " + fmtPts(nw.points) + ".");
      alert(`${fmtPts(pts)} credited to your wallet.`);
    };
    try {
      const pubKey = getPaystackPublicKey();
      if (!isPaystackConfigured() || !pubKey) {
        alert(`Test mode: ${formatNairaShort(pts)} for ${fmtPts(pts)}. Add VITE_PAYSTACK_PUBLIC_KEY to go live.`);
        await credit("test-mode points purchase");
        return;
      }
      const loaded = await loadPaystackScript();
      if (!loaded || !window.PaystackPop) throw new Error("Paystack script failed to load");
      const email = user.email ?? "";
      if (!email) throw new Error("Your account email is missing");
      const popup = new window.PaystackPop();
      // Business account: points purchases also settle in the Augur.edu Paystack
      // account. Points are an internal wallet credit only.
      popup.newTransaction({
        key: pubKey, email, amount: nairaToKobo(pts), currency: "NGN",
        ref: `augur-points-${Date.now()}`, reference: `augur-points-${Date.now()}`,
        metadata: { points: pts, user_id: user.id, kind: "points_purchase", settles_to: "business_paystack_account" },
        onSuccess: () => { void credit(`points purchase ${pts}pts`); },
        onCancel: () => alert("Payment cancelled."),
        onError: () => alert("Payment failed. Try again."),
      });
    } catch (e) {
      alert(e instanceof Error ? e.message : "Payment could not start.");
    } finally { setBuyingPts(false); }
  };

  const requestWithdraw = async () => {
    if (!user) { alert("Sign in to withdraw."); return; }
    if (withdrawalLocked) { alert("Locked — buy a note to unlock withdrawals. Premium (Professor/Lecturer) withdraws instantly; Basic and Free unlock after your first purchase (buy a note or a points pack) so you don't hold points you can't cash out."); return; }
    const payoutReq = Math.floor(Number(wForm.amount) || 0);
    const acct = wForm.accountNumber.replace(/\s/g, "");
    if (payoutReq < MIN_WITHDRAWAL_PAYOUT_NAIRA) { alert(`Minimum withdrawal is ₦${MIN_WITHDRAWAL_PAYOUT_NAIRA.toLocaleString()} payout. With the 15% fee (min ₦50, no cap) the total deducted from Available will be at least ₦${(MIN_WITHDRAWAL_PAYOUT_NAIRA + withdrawalFeeNaira(MIN_WITHDRAWAL_PAYOUT_NAIRA)).toLocaleString()}.`); return; }
    const { payout, fee, gross: amount } = withdrawalBreakdown(payoutReq);
    if (payout < MIN_WITHDRAWAL_PAYOUT_NAIRA) { alert(`Minimum withdrawal is ₦${MIN_WITHDRAWAL_PAYOUT_NAIRA.toLocaleString()} payout.`); return; }
    if (amount > wallet.balance) { alert("Amount is more than your available balance. Fee \u20a6" + fee + " + payout \u20a6" + payout + " = \u20a6" + amount + " deducted, you have \u20a6" + wallet.balance + "."); return; }
    if (!wForm.bankName.trim() || !/^[0-9]{10}$/.test(acct) || !wForm.accountName.trim()) { alert("Enter bank name, 10-digit account number and account name."); return; }
    // v50: Server-first atomic path — ONLY payout + bank details go to the server; fee/gross/eligibility
    // are recomputed there from ledger rows. Local state mutates ONLY after the server succeeds, so a
    // blocked attempt (locked / insufficient / tampered / rate-limited) never deducts anything.
    const idemKey = (window.crypto && (window.crypto as any).randomUUID) ? (window.crypto as any).randomUUID() : `wd-${user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    try {
      const { data: rpcData, error: rpcError } = await (supabase as any).rpc("request_withdrawal", {
        p_user_id: user.id, p_payout_naira: payout, p_bank_name: wForm.bankName.trim(),
        p_account_number: acct, p_account_name: wForm.accountName.trim(), p_idempotency_key: idemKey,
      });
      if (rpcError) {
        const msg: string = rpcError.message || "";
        const missingFn = /request_withdrawal|function.*does not exist|schema cache|PGRST202|Could not find the function/i.test(msg);
        if (!missingFn) {
          alert(`Blocked: ${msg} Nothing was deducted.`);
          return;
        }
      } else if (rpcData) {
        const row = Array.isArray(rpcData) ? rpcData[0] : rpcData;
        const serverGross = Number(row?.amount_naira ?? amount);
        const serverFee = Number(row?.fee_naira ?? fee);
        const serverPayout = Number(row?.payout_naira ?? payout);
        const serverSpeed = String(row?.speed ?? withdrawalSpeed);
        const newBalance = Number(row?.new_balance ?? (wallet.balance - serverGross));
        const nw2 = { ...wallet, balance: newBalance }; setWallet(nw2); saveWalletLocal(nw2);
        const wd2: Withdrawal = { id: String(row?.id ?? `wd-${Date.now()}`), amountNaira: serverGross, feeNaira: serverFee, payoutNaira: serverPayout, bankName: wForm.bankName.trim(), accountNumber: acct, accountName: wForm.accountName.trim(), status: "Requested", createdAt: Date.now(), speed: serverSpeed };
        setWithdrawals((prev) => { const next = [wd2, ...prev]; saveWithdrawLocal(next); return next; });
        addTx({ id: "wtx-"+Date.now(), kind: "withdrawal", amountNaira: -serverGross, amountPoints: 0, createdAt: Date.now() });
        setWForm({ amount: "", bankName: "", accountNumber: "", accountName: "" }); setShowWithdraw(false);
        void notifyNotes("payment", "Withdrawal requested — ₦" + serverPayout, `Payout locked at request — ₦${serverPayout} to ${wd2.bankName} (****${acct.slice(-4)}), fee ₦${serverFee}, total deducted ₦${serverGross}. Available is now ₦${newBalance.toLocaleString()}. Status: Requested (${serverSpeed === "instant" ? "Instant — Premium (settled cash permitting)" : "Processing — awaiting Paystack settlement"}).`);
        alert(`Withdrawal requested (${serverSpeed === "instant" ? "Instant — Premium (settled cash permitting)" : "Processing — awaiting Paystack settlement"}) — payout locked at request: ₦${serverPayout} to your bank (fee ₦${serverFee}, total deducted ₦${serverGross}). Available is now ₦${newBalance.toLocaleString()} — the locked amount cannot be re-spent. Status: Requested.`);
        return;
      }
    } catch { /* rpc threw (e.g. function missing) — fall through to legacy path */ }
    // Legacy fallback ONLY when the v50 function is not installed yet (migration pending).
    const nw = { ...wallet, balance: wallet.balance - amount }; setWallet(nw); saveWalletLocal(nw);
    const speedVal = withdrawalSpeed;
    const wd: Withdrawal = { id: "wd-"+Date.now(), amountNaira: amount, feeNaira: fee, payoutNaira: payout, bankName: wForm.bankName.trim(), accountNumber: acct, accountName: wForm.accountName.trim(), status: "Requested", createdAt: Date.now(), speed: speedVal };
    setWithdrawals((prev) => { const next = [wd, ...prev]; saveWithdrawLocal(next); return next; });
    addTx({ id: "wtx-"+Date.now(), kind: "withdrawal", amountNaira: -amount, amountPoints: 0, createdAt: Date.now() });
    try {
      await supabase.from("user_wallets").update({ naira_balance: nw.balance, bank_name: wd.bankName, bank_account_number: acct, bank_account_name: wd.accountName, updated_at: new Date().toISOString() }).eq("user_id", user.id);
      let wdInserted = false;
      try {
        const { error } = await (supabase as any).from("withdrawal_requests").insert({ user_id: user.id, amount_naira: amount, fee_naira: fee, payout_naira: payout, bank_name: wd.bankName, account_number: acct, account_name: wd.accountName, status: "Requested", speed: speedVal, idempotency_key: idemKey });
        wdInserted = !error;
      } catch { wdInserted = false; }
      if (!wdInserted) {
        await supabase.from("withdrawal_requests").insert({ user_id: user.id, amount_naira: amount, bank_name: wd.bankName, account_number: acct, account_name: wd.accountName, status: "Requested" });
      }
      await supabase.from("wallet_transactions").insert({ user_id: user.id, kind: "withdrawal", amount_naira: -amount, amount_points: 0, reference: `Withdrawal requested — payout ${payout}, fee ${fee}, total deducted ${amount}` });
    } catch {}
    setWForm({ amount: "", bankName: "", accountNumber: "", accountName: "" }); setShowWithdraw(false);
    void notifyNotes("payment", "Withdrawal requested — ₦" + payout, "Your payout of ₦" + payout + " (fee ₦" + fee + ", total deducted ₦" + amount + ") to " + wd.bankName + " (****" + acct.slice(-4) + ") is Requested (" + (speedVal === "instant" ? "Instant — Premium (settled cash permitting)" : "Processing — awaiting Paystack settlement") + "). Admin will process it to your bank account.");
    alert("Withdrawal requested (" + (speedVal === "instant" ? "Instant — Premium (settled cash permitting)" : "Processing — awaiting Paystack settlement (money stays in wallet until settlement clears; bank timing varies)") + ") — fee ₦" + fee + ", payout ₦" + payout + " to your bank, total deducted ₦" + amount + ". Status: Requested.");
  };

  const recordPurchase = async (listingId: string, amount: number) => {
    // Every purchase (Paystack cash or points) comes with a 5-person group share.
    if (user) {
      const gs = loadGroupShares();
      if (!gs[listingId]) {
        gs[listingId] = { listingId, buyerId: user.id, sharedWith: [user.id], lastReopenedAt: 0 };
        saveGroupShares(gs); setGroupShares(gs);
      }
    }
    if (!usingSupabase || !user) return;
    // v50: stable idempotency key per buyer+listing — a replayed/double-clicked insert is blocked server-side.
    const idemKey = `buy-${user.id}-${listingId}`;
    try {
      const { error } = await (supabase as any).from("notes_market_purchases").insert({ listing_id: listingId, buyer_id: user.id, amount_naira: amount, status: "paid", idempotency_key: idemKey });
      if (error && /idempotency_key|column/i.test(error.message || "")) {
        await supabase.from("notes_market_purchases").insert({ listing_id: listingId, buyer_id: user.id, amount_naira: amount, status: "paid" });
      } else if (error && /duplicate|replay|Blocked/i.test(error.message || "")) {
        return;
      }
    } catch { /* local owned set still unlocks on this device */ }
    try {
      // Supabase columns arrive with the group-share migration; ignore errors until then.
      await supabase.from("notes_market_purchases").update({ share_count: 1, share_max: GROUP_SHARE_MAX, shared_with_user_ids: [user.id] }).eq("listing_id", listingId).eq("buyer_id", user.id);
    } catch { /* local fallback above */ }
  };

  // Best-effort group member lookup (Campus study groups); returns [] until those tables live.
  const loadMyGroupUserIds = async (): Promise<string[]> => {
    if (!user) return [];
    try {
      const { data, error } = await supabase.from("study_group_members").select("*").eq("user_id", user.id).limit(200);
      if (error || !data) return [];
      const groupIds = [...new Set((data as any[]).map((r) => r.group_id ?? r.study_group_id).filter(Boolean))] as string[];
      if (!groupIds.length) return [];
      const { data: mem } = await supabase.from("study_group_members").select("*").in("group_id", groupIds).limit(500);
      if (!mem) return [];
      return [...new Set((mem as any[]).map((r) => (r.user_id ?? r.member_id ?? r.profile_id) as string).filter(Boolean).filter((id) => id !== user.id))];
    } catch { return []; }
  };

  const syncShareDb = async (s: GroupShare) => {
    if (!usingSupabase || !user) return;
    try {
      await supabase.from("notes_market_purchases").update({ share_count: s.sharedWith.length, share_max: GROUP_SHARE_MAX, shared_with_user_ids: s.sharedWith }).eq("listing_id", s.listingId).eq("buyer_id", s.buyerId);
    } catch { /* local fallback */ }
  };

  // Add group members (up to 5 people total incl. buyer). Returns how many were added.
  const shareWithGroup = async (l: Listing): Promise<number> => {
    if (!user) { alert("Sign in to share with your group."); return 0; }
    const gs = loadGroupShares();
    let s = gs[l.id] ?? { listingId: l.id, buyerId: user.id, sharedWith: [user.id], lastReopenedAt: 0 };
    if (s.sharedWith.length >= GROUP_SHARE_MAX) { alert(`Limit reached (${GROUP_SHARE_MAX}/${GROUP_SHARE_MAX}) — reopen with 100 pts to add more people.`); return 0; }
    const members = await loadMyGroupUserIds();
    const pool = members.length ? members : [user.id];
    let added = 0;
    for (const mid of pool) {
      if (s.sharedWith.length >= GROUP_SHARE_MAX) break;
      if (!s.sharedWith.includes(mid)) { s = { ...s, sharedWith: [...s.sharedWith, mid] }; added++; }
    }
    if (added === 0) { alert("No group members to add yet — your group will appear here once study groups are live."); return 0; }
    gs[l.id] = s; saveGroupShares(gs); setGroupShares(gs);
    await syncShareDb(s);
    if (s.sharedWith.includes(user.id)) markOwned(l.id);
    alert(`Shared with your group — ${s.sharedWith.length}/${GROUP_SHARE_MAX} people can use it now.`);
    return added;
  };

  // Reopen a full purchase: any group member may spend min 100 pts; seller credited face Naira again.
  const reopenGroupAccess = async (l: Listing) => {
    if (!user) { alert("Sign in to reopen access."); return; }
    const gs = loadGroupShares(); const s = gs[l.id];
    if (s && s.sharedWith.length < GROUP_SHARE_MAX) { alert("Still room — no need to reopen yet."); return; }
    if (wallet.points < GROUP_REOPEN_POINTS) { alert(`Need 100 pts to reopen — you have ${fmtPts(wallet.points)}. Free: 2,000-pt starter + 300/mo. Basic: 1,500/mo. Premium: 2,500/mo.`); return; }
    setPaying(l.id);
    try {
      const newPoints = wallet.points - GROUP_REOPEN_POINTS;
      const nw = { ...wallet, points: newPoints }; setWallet(nw); saveWalletLocal(nw);
      try {
        const { data: wrow } = await supabase.from("user_wallets").select("*").eq("user_id", user.id).maybeSingle();
        if (wrow) await supabase.from("user_wallets").update({ points_balance: newPoints, updated_at: new Date().toISOString() }).eq("user_id", user.id);
        await supabase.from("wallet_transactions").insert({ user_id: user.id, kind: "group_reopen", amount_naira: -l.priceNaira, amount_points: -GROUP_REOPEN_POINTS, listing_id: l.id, reference: "Group reopen (min 100 pts)" });
      } catch {}
      addTx({ id: "reopen-"+Date.now(), kind: "group_reopen", amountNaira: -l.priceNaira, amountPoints: -GROUP_REOPEN_POINTS, listingId: l.id, createdAt: Date.now() });
      const fresh: GroupShare = { listingId: l.id, buyerId: s?.buyerId ?? user.id, sharedWith: [s?.buyerId ?? user.id], lastReopenedAt: Date.now() };
      const gs2 = { ...gs, [l.id]: fresh }; saveGroupShares(gs2); setGroupShares(gs2);
      await syncShareDb(fresh);
      await creditSeller(l.sellerId, l.priceNaira, l.id, true, GROUP_REOPEN_POINTS);
      void notifyNotes("payment", "Group reopened — " + l.title, "You paid 100 pts to reopen group access. The seller was credited again in Naira.");
      alert("Reopened. The next 5 people in the group can use it now.");
    } finally { setPaying(null); }
  };

  const markOwned = (listingId: string) => {
    setOwned((o) => { const n = { ...o, [listingId]: true }; saveOwned(n); return n; });
  };

  const upload = async () => {
    if (!form.title.trim() || !form.courseCode.trim() || (!form.content.trim() && !pickedFile)) return;
    const priceRaw = Math.max(0, Math.floor(Number(form.price) || 0));
    if (priceRaw > MAX_NOTE_PRICE_NAIRA) { alert(`Price is capped at \u20a6${MAX_NOTE_PRICE_NAIRA.toLocaleString()} (max ${MAX_NOTE_POINTS.toLocaleString()} pts) per note.\nYour note must be \u20a60\u2013\u20a6${MAX_NOTE_PRICE_NAIRA.toLocaleString()} (0\u2013${MAX_NOTE_POINTS.toLocaleString()} pts).`); return; }
    const price = Math.min(MAX_NOTE_PRICE_NAIRA, priceRaw);
    if (form.content.trim()) { const qErr = qualityGateError(price, form.content); if (qErr) { alert(qErr); return; } }
    // No duplicates: literally identical title+content, or same attached file.
    const fp = contentFingerprint(form.title, form.content);
    const dupe = listings.find((l) => !isSeedOrDemo(l) && ((l.contentHash && l.contentHash === fp) || (pickedFileHash && l.fileHash && l.fileHash === pickedFileHash) || (normText(l.title) === normText(form.title) && l.content.trim() && normText(l.content) === normText(form.content))));
    if (dupe) { alert(`Already on the market — "${dupe.title}" is literally the same note. Open that note from the list instead of submitting a copy. If your explanation and examples are genuinely different, change the title and wording and try again.`); setSelected(dupe); return; }
    if (price > 0 && (!user || !effectiveSellerVerified)) {
      setShowVerifyGate(true);
      return;
    }
    const mine: Listing = {
      id: `u-${Date.now()}`, title: form.title.trim(), courseCode: form.courseCode.trim(), subject: form.subject.trim() || "General",
      examBoard: form.examBoard,
      description: form.description.trim(), content: form.content, priceNaira: price,
      sellerId: user?.id ?? null, sellerName: user ? ((user.user_metadata as any)?.full_name ?? user.email ?? "You") : "Guest",
      contentHash: fp, fileHash: pickedFileHash,
      verified: false, verifiedBy: null, createdAt: Date.now(), reviewStatus: "pending_review" as ReviewStatus,
    };

    if (usingSupabase && user) {
      try {
        const sellerName = ((user.user_metadata as any)?.full_name ?? user.email ?? "Student") as string;
        if (pickedFile) {
          setUploadingFile(true);
          const safeName = pickedFile.name.replace(/[^\w.\-]+/g, "_");
          const path = `${user.id}/${Date.now()}-${safeName}`;
          const { error: upErr } = await supabase.storage.from("note-attachments").upload(path, pickedFile, { contentType: pickedFile.type || "application/octet-stream", upsert: false });
          setUploadingFile(false);
          if (upErr) { alert("Could not upload your file — the note was not submitted. Check your connection and try again."); return; }
          mine.attachmentPath = path; mine.attachmentName = pickedFile.name;
        }
        const { data: inserted, error } = await supabase.from("notes_market_listings")
          .insert(listingToRow(mine, user.id, sellerName)).select("*").maybeSingle();
        if (!error && inserted) {
          const row = rowToListing(inserted);
          const next = [row, ...listings].slice(0, 100);
          setListings(next);
          saveLocal(next);
          setForm({ title: "", courseCode: "", subject: "", examBoard: "university", department: "all", description: "", content: "", price: "" }); setPickedFile(null); setPickedFileHash(null);
          setShowUpload(false);
          void notifyNotes("payment", "Oga AI is reviewing your note — " + mine.title, "Submitted. Oga AI reads every note before it goes live — usually a few minutes, up to about 30 minutes. You'll get a notice here when it's live or if it needs changes.");
          alert("Submitted — Oga AI is reading your note now. Usually a few minutes, up to ~30 minutes. It is NOT on the market board yet. We'll notify you here when it's live.");
          if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(row.id)) void runReview(row.id);
          return;
        }
      } catch { /* fall through to local */ }
    }

    if (pickedFile) { alert("Sign in to upload a PDF or picture — files need an account so Oga AI can read them before the note goes live."); return; }
    const next = [mine, ...listings].slice(0, 100);
    setListings(next);
    saveLocal(next);
    setForm({ title: "", courseCode: "", subject: "", examBoard: "university", department: "all", description: "", content: "", price: "" }); setPickedFile(null); setPickedFileHash(null);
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
    if (isAdminUser) { downloadText(l); return; }
    if (l.priceNaira <= 0) { markOwned(l.id); await recordPurchase(l.id, 0); return; }
    if (!user) { alert("Please sign in to pay with Paystack."); return; }
    setPaying(l.id);
    try {
      const pubKey = getPaystackPublicKey();
      if (!isPaystackConfigured() || !pubKey) {
        alert(`Test mode: ${formatNairaShort(l.priceNaira)} for "${l.title}". Add VITE_PAYSTACK_PUBLIC_KEY to go live.`);
        markOwned(l.id);
        await recordPurchase(l.id, l.priceNaira);
        setHasPriorPurchase(true);
        await creditSeller(l.sellerId, l.priceNaira, l.id, false, 0);
        void notifyNotes("note_purchase", "Note purchased — " + l.title, "You paid \u20a6" + l.priceNaira + " for this note (test mode). Download is ready.");
        return;
      }
      const loaded = await loadPaystackScript();
      if (!loaded || !window.PaystackPop) throw new Error("Paystack script failed to load");
      const email = user.email ?? "";
      if (!email) throw new Error("Your account email is missing");
      const popup = new window.PaystackPop();
      // Business account: every cash payment settles in the Augur.edu Paystack
      // account (pk_live_* key). No split/subaccount to sellers — sellers are
      // credited internally in their wallet and withdraw via the wallet flow.
      popup.newTransaction({
        key: pubKey, email, amount: nairaToKobo(l.priceNaira), currency: "NGN",
        ref: `augur-notes-${Date.now()}`, reference: `augur-notes-${Date.now()}`,
        metadata: { listing: l.id, user_id: user.id, settles_to: "business_paystack_account" },
        onSuccess: () => {
          markOwned(l.id);
          void recordPurchase(l.id, l.priceNaira);
          setHasPriorPurchase(true);
          void creditSeller(l.sellerId, l.priceNaira, l.id, false, 0);
          void notifyNotes("note_purchase", "Note purchased — " + l.title, "Your Paystack payment (\u20a6" + l.priceNaira + ") was confirmed. Download is ready.");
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

  const isApproved = (l: Listing) => (l.reviewStatus ?? "approved") === "approved";
  const visibleListings = useMemo(() => listings.filter((l) => isApproved(l) || (user && l.sellerId === user.id) || isAdminUser), [listings, user?.id, isAdminUser]);
  const boardCounts = useMemo(() => {
    const m: Record<string, number> = { all: visibleListings.filter(isApproved).length, university: 0, jamb: 0, waec: 0, neco: 0 };
    visibleListings.filter(isApproved).forEach((l) => { const b = (l.examBoard ?? "university") as string; m[b] = (m[b] || 0) + 1; });
    return m;
  }, [visibleListings]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    let rows = visibleListings;
    if (boardFilter !== "all") rows = rows.filter((l) => (l.examBoard ?? "university") === boardFilter);
    if (q) rows = rows.filter((l) => [l.title, l.courseCode, l.subject, l.description, EXAM_BOARD_LABEL[(l.examBoard ?? "university") as ExamBoard]].join(" ").toLowerCase().includes(q));
    return [...rows].sort((a, b) => Number(b.verified) - Number(a.verified) || b.createdAt - a.createdAt);
  }, [visibleListings, query, boardFilter]);

  const gateChecks = {
    signedIn: !!user,
    emailOk: !!user?.email_confirmed_at,
    premiumOk: isPremium,
    profileOk: !!myProfile?.username && !!(myProfile?.school || myProfile?.level),
    studentOk: !!myProfile?.verifiedStudent,
  };
  const sellerVerifiedNow = gateChecks.signedIn && gateChecks.emailOk && (gateChecks.premiumOk || gateChecks.profileOk || gateChecks.studentOk);
  const [storedVerified, setStoredVerified] = useState(false);
  useEffect(() => { setStoredVerified(user ? loadSellerVerifiedFlag(user.id) : false); }, [user]);
  const effectiveSellerVerified = sellerVerifiedNow || storedVerified;

  const openSell = () => {
    if (!user || !effectiveSellerVerified) { setShowVerifyGate(true); return; }
    setShowUpload((s) => !s);
  };

  const sellerVerifiedInfo = (l: Listing): { how: string } | null => {
    const sid = l.sellerId;
    if (isDemoListing(l) || !sid) return null;
    if (user && sid === user.id && effectiveSellerVerified) return { how: "premium" };
    const m = sellerMarks[sid];
    if (!m) return null;
    if (m.verifiedStudent) return { how: "student" };
    if (m.paid) return { how: "premium" };
    return null;
  };

  useEffect(() => {
    const ids = [...new Set(listings.map((l) => l.sellerId).filter((x): x is string => !!x))];
    if (!ids.length) return;
    let cancelled2 = false;
    (async () => {
      try {
        const { data, error } = await supabase.from("profiles").select("id, subscription_tier, subscription_expires_at, is_verified_student").in("id", ids.slice(0, 300));
        if (error || !data || cancelled2) return;
        const m: Record<string, SellerMark> = {};
        (data as any[]).forEach((r) => {
          const t = String(r.subscription_tier || "free");
          const exp = r.subscription_expires_at as string | null;
          m[String(r.id)] = { tier: t, paid: t !== "free" && (!exp || new Date(exp).getTime() > Date.now()), verifiedStudent: !!r.is_verified_student };
        });
        const merged = { ...loadSellerMarks(), ...m };
        saveSellerMarks(merged);
        if (!cancelled2) setSellerMarks(merged);
      } catch { /* best-effort */ }
    })();
    return () => { cancelled2 = true; };
  }, [listings]);

  const inputCls = "min-h-[44px] w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm";
  const labelCls = "block text-xs text-muted-foreground mb-1";

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-4 sm:px-6 pt-14 pb-20">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-muted px-2.5 py-1 text-[11px] text-muted-foreground">
            <BookOpen className="h-3 w-3 text-primary" /> Notes marketplace — handouts for sale, lecturers verify
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Notes Market</h1>
          <p className="mt-1 max-w-2xl text-sm leading-snug text-muted-foreground">University, JAMB, WAEC &amp; NECO notes from students. Lecturers verify quality. Free notes download instantly; paid notes unlock after Paystack or points (1 pt = ₦1). Free: 2,000-pt starter + 300/mo · Basic: 1,500 pts/mo · Premium: 2,500 pts/mo · One purchase covers 5 people in your group.</p>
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

        {user && notesNotifs.length > 0 && (
          <section data-testid="notes-notifications" className="mt-4 rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold"><Bell className="h-4 w-4 text-amber-400" /> Payments &amp; note activity {notesNotifs.some((n) => !n.read_at) ? <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">{notesNotifs.filter((n) => !n.read_at).length} new</span> : null}</h2>
              {notesNotifs.some((n) => !n.read_at) && (
                <button onClick={async () => { setNotesNotifs((prev) => prev.map((n) => n.read_at ? n : { ...n, read_at: new Date().toISOString() })); await (supabase as any).from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null); }} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><Check className="h-3 w-3" /> Mark all read</button>
              )}
            </div>
            <div className="mt-3 space-y-2">
              {notesNotifs.slice(0, 6).map((n) => (
                <div key={n.id} data-testid="notes-notification" className={`rounded-xl border px-3 py-2 ${n.read_at ? "border-border/60 opacity-70" : "border-amber-500/30 bg-amber-500/10"}`}>
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium capitalize text-amber-300">{n.kind === "security" ? "Security alert" : n.kind === "note_sale" ? "Note sale" : n.kind === "note_purchase" ? "Note purchase" : "Payment"}</span>
                    <span className="text-[10px] text-muted-foreground">{new Date(n.created_at).toLocaleDateString()}</span>
                  </div>
                  <div className="mt-1 text-[13px] font-medium leading-snug">{n.title}</div>
                  {n.body && <div className="mt-1 text-xs text-muted-foreground">{n.body}</div>}
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="mt-4 rounded-2xl border border-border bg-card p-4">
          <h2 className="text-sm font-semibold">{"Can't find the note you're looking for?"}</h2>
          <p className="mt-1 text-xs text-muted-foreground">Request it once — every Campus user gets asked. If someone has it, they can add it to the market, and the requester is notified when Oga AI approves it.</p>
          {user ? (
            <>
              <button onClick={() => setShowRequestForm((v) => !v)} className="mt-2 inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-3 py-0 text-xs font-semibold text-primary-foreground"><Search className="h-3.5 w-3.5" /> Request a note</button>
              {showRequestForm && (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div><label className={labelCls}>Note title *</label><input value={reqForm.title} onChange={(e) => setReqForm({ ...reqForm, title: e.target.value })} className={inputCls} placeholder="e.g. BIO 201 — Cell biology notes" /></div>
                  <div><label className={labelCls}>Course code</label><input value={reqForm.courseCode} onChange={(e) => setReqForm({ ...reqForm, courseCode: e.target.value })} className={inputCls} placeholder="e.g. BIO 201" /></div>
                  <div><label className={labelCls}>Exam board</label><select value={reqForm.examBoard} onChange={(e) => setReqForm({ ...reqForm, examBoard: e.target.value })} className={inputCls}>{(["university", "jamb", "waec", "neco"] as const).map((b) => <option key={b} value={b}>{EXAM_BOARD_LABEL[b]}</option>)}</select></div>
                  {reqForm.examBoard !== "university" && <div><label className={labelCls}>Department</label><select value={reqForm.department} onChange={(e) => setReqForm({ ...reqForm, department: e.target.value })} className={inputCls}><option value="all">All departments</option><option value="Arts">Arts</option><option value="Commercial">Commercial</option><option value="Science">Science</option></select></div>}
                  <div><label className={labelCls}>Subject</label><input value={reqForm.subject} onChange={(e) => setReqForm({ ...reqForm, subject: e.target.value })} className={inputCls} placeholder="e.g. Biology" /></div>
                  <div><label className={labelCls}>Extra details (year, lecturer, topics)</label><input value={reqForm.details} onChange={(e) => setReqForm({ ...reqForm, details: e.target.value })} className={inputCls} placeholder="e.g. 2024 set from Dr Oloyede" /></div>
                  <button onClick={submitNoteRequest} disabled={sendingReq} className="sm:col-span-2 min-h-[44px] rounded-full bg-primary text-primary-foreground font-semibold disabled:opacity-50">{sendingReq ? "Sending..." : "Send to everyone on Campus"}</button>
                </div>
              )}
            </>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">Sign in to request notes from Campus.</p>
          )}
        </div>

        {user && noteRequests.filter((r) => r.requester_id !== user.id).length > 0 && (
          <section className="mt-3 rounded-2xl border border-border bg-card p-4">
            <h2 className="text-sm font-semibold">Campus is looking for these notes</h2>
            <div className="mt-3 space-y-3">
              {noteRequests.filter((r) => r.requester_id !== user.id).slice(0, 12).map((r) => (
                <div key={r.id} className="rounded-2xl border border-border bg-background/60 px-4 py-3">
                  <div className="text-sm font-semibold">{r.title}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">{EXAM_BOARD_LABEL[(r.exam_board as ExamBoard) ?? "university"] ?? r.exam_board} · {r.subject}{r.course_code ? ` · ${r.course_code}` : ""}{r.department && r.department !== "all" ? ` · ${r.department}` : ""}</div>
                  {r.details && <div className="mt-1 text-xs text-muted-foreground">{r.details}</div>}
                  <div className="mt-0.5 text-[11px] text-muted-foreground">Campus user is looking for this note. Do you have these notes?</div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button onClick={() => haveNote(r)} className="inline-flex min-h-[44px] items-center rounded-full bg-primary text-primary-foreground px-4 py-2 text-xs font-semibold">I have it</button>
                    <button onClick={() => dismissNoteRequest(r)} className="inline-flex min-h-[44px] items-center rounded-full border border-border px-4 py-2 text-xs font-semibold">Got it</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="mt-5 flex gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title, course code or subject..." className="h-10 w-full rounded-xl border border-border bg-card pl-9 pr-3 text-sm" />
          </div>
          <button onClick={openSell} className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground"><Upload className="h-3.5 w-3.5" /> Sell a note</button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2" role="tablist" aria-label="Filter by exam board">
          {(["all", "university", "jamb", "waec", "neco"] as const).map((b) => (
            <button key={b} role="tab" aria-selected={boardFilter === b} onClick={() => setBoardFilter(b as any)} className={`h-8 rounded-full px-3 py-0 text-[11px] font-semibold ${boardFilter === b ? "bg-primary text-primary-foreground" : "border border-border bg-card text-muted-foreground"}`}>
              {b === "all" ? `All (${boardCounts.all})` : `${EXAM_BOARD_LABEL[b]} (${boardCounts[b] ?? 0})`}
            </button>
          ))}
        </div>

        {showUpload && (
          <div className="mt-3 rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Upload a handout</h2>
              <button onClick={() => setShowUpload(false)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border px-4 py-2 text-xs font-semibold"><X className="h-3.5 w-3.5" /> Close</button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div><label className={labelCls}>Title *</label><input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} placeholder="e.g. BIO 201 — Cell biology" /></div>
              <div><label className={labelCls}>Course code *</label><input value={form.courseCode} onChange={(e) => setForm({ ...form, courseCode: e.target.value })} className={inputCls} placeholder="e.g. BIO 201" /></div>
              <div><label className={labelCls}>Exam board</label><select value={form.examBoard} onChange={(e) => setForm({ ...form, examBoard: e.target.value as ExamBoard })} className={inputCls}>{(["university", "jamb", "waec", "neco"] as const).map((b) => <option key={b} value={b}>{EXAM_BOARD_LABEL[b]}</option>)}</select></div>
              <div><label className={labelCls}>Department (exam notes)</label><select value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value as any })} className={inputCls}><option value="all">All departments</option><option value="Arts">Arts</option><option value="Commercial">Commercial</option><option value="Science">Science</option></select></div>
              <div><label className={labelCls}>Subject</label><select value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className={inputCls}><option value="">Select subject</option>{EXAM_NOTES_SUBJECTS.filter((x) => form.department === "all" || x.departments.includes(form.department as string)).map((x) => <option key={x.subject} value={x.subject}>{x.subject} ({x.departments.join(" / ")})</option>)}<option value="General">General / Other</option></select></div>
              <div><label className={labelCls}>Price in Naira — 0 (free) to \u20a61,500 max (0\u20131,500 pts, 1 pt = \u20a61)</label><input inputMode="numeric" min={0} max={1500} value={form.price} onChange={(e) => { const v = e.target.value.replace(/[^0-9]/g, ""); setForm({ ...form, price: v ? String(Math.min(1500, Number(v))) : "" }); }} className={inputCls} placeholder="0 to 1500" /></div>
              <div className="sm:col-span-2"><label className={labelCls}>Short description</label><textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} className={inputCls} placeholder="What does it cover?" /></div>
              <div className="sm:col-span-2"><label className={labelCls}>Notes text (paste your handout text)</label><textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} rows={6} className={inputCls} placeholder="Paste your notes here. Buyers download this as a text file." /></div>
              <div className="sm:col-span-2"><label className={labelCls}>Attachment — PDF or picture (optional)</label><input type="file" accept=".pdf,image/*" onChange={(e) => void onPickFile(e.target.files?.[0])} className={inputCls} />{pickedFile && <p className="mt-1 text-xs text-muted-foreground">Attached: {pickedFile.name} — Oga AI will read it with your note. If it cannot be read, the note stays off the market.</p>}<p className="mt-1 text-[11px] text-muted-foreground">You can submit with pasted text, a PDF/picture, or both. Literally identical notes (same title + content, or same file) are blocked as already on the market.</p></div>
            </div>
            <button onClick={upload} disabled={!form.title.trim() || !form.courseCode.trim() || (!form.content.trim() && !pickedFile) || uploadingFile} className="mt-4 w-full min-h-[44px] rounded-full bg-primary text-primary-foreground font-semibold disabled:opacity-50">Submit for Oga AI review</button>
            <p className="mt-2 text-[11px] text-muted-foreground">Oga AI reads every note — and every update — before it goes live. Usually a few minutes, up to ~30 minutes; you'll get a notice here when it's live or if it needs changes. AI checks quality and policy; it cannot prove who wrote the note.</p>
            {Number(form.price || 0) >= 1000 && (
              <p className="mt-2 text-[11px] font-semibold text-amber-500">
                {Number(form.price || 0) >= 1500
                  ? `1,500 pts bar: long, detailed and very necessary — need 2,000+ words and 8+ sections (you have ${noteWordCount(form.content).toLocaleString()} words / ${noteSectionCount(form.content)} sections).`
                  : `1,000+ pts bar: long, detailed and very necessary — need 1,200+ words and 5+ sections (you have ${noteWordCount(form.content).toLocaleString()} words / ${noteSectionCount(form.content)} sections).`}
              </p>
            )}
          </div>
        )}


        {user && (
          <section className="mt-3 rounded-2xl border border-border bg-card p-4">
            <div>
              <div>
                <h2 className="flex items-center gap-2 text-sm font-semibold"><Wallet className="h-4 w-4 text-primary" /> My seller wallet</h2>
                <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">Earnings from note sales. Points purchases credit the cash face value in Naira.</p>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-xl border border-border bg-background/70 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Available (spendable)</p>
                  <p className="mt-0.5 text-base font-bold leading-tight">{formatNairaShort(wallet.balance)}</p>
                </div>
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-amber-500">Locked — Processing</p>
                  <p className="mt-0.5 text-base font-bold leading-tight text-amber-400">{formatNairaShort(lockedGross)}</p>
                  {lockedGross > 0 && <p className="text-[10px] leading-tight text-muted-foreground">payout {formatNairaShort(lockedPayout)} + fee {formatNairaShort(lockedFee)}</p>}
                </div>
                <div className="rounded-xl border border-border bg-background/70 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Points</p>
                  <p className="mt-0.5 text-base font-bold leading-tight">{fmtPts(wallet.points)}{isPremium ? " · Premium" : ""}</p>
                  <p className="text-[10px] leading-tight text-muted-foreground">for buying notes</p>
                </div>
                <div className="rounded-xl border border-border bg-background/70 px-3 py-2">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Pending</p>
                  <p className="mt-0.5 text-base font-bold leading-tight">{formatNairaShort(wallet.pending)}</p>
                </div>
              </div>
              {lockedGross > 0 && (
                <p className="mt-2 text-[11px] font-semibold leading-snug text-amber-400">Payout locked at request — already deducted from Available and cannot be re-spent or re-withdrawn.</p>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {isLecturerActive ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-400">Eligible — Instant (when settled)</span>
              ) : withdrawalEligible ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-400">Eligible — Processing — awaiting Paystack settlement</span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-500">Locked — buy a note to unlock withdrawals</span>
              )}
              {withdrawalLocked && wallet.balance >= MIN_WITHDRAWAL_PAYOUT_NAIRA && (
                <span className="text-[11px] font-semibold leading-snug text-muted-foreground">You have {formatNairaShort(wallet.balance)} available but withdrawals unlock after your first purchase (buy a note or a points pack).</span>
              )}
              {!withdrawalLocked && (withdrawalSpeed === "processing") && (
                <span className="text-[11px] leading-snug text-muted-foreground">Your money stays in your wallet until settlement clears to our Kuda account; bank timing varies and is never paid from pocket.</span>
              )}
              {isLecturerActive && (
                <span className="text-[11px] leading-snug text-muted-foreground">Premium (Professor/Lecturer): eligible immediately. Instant only when settled Paystack cash has landed — if the float is short, payout queues to Processing, never paid from pocket.</span>
              )}
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={() => setShowWithdraw((v) => !v)} disabled={withdrawalLocked || wallet.balance < MIN_WITHDRAWAL_PAYOUT_NAIRA + withdrawalFeeNaira(MIN_WITHDRAWAL_PAYOUT_NAIRA)} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50"><Banknote className="h-3.5 w-3.5" /> Withdraw</button>
              <button onClick={() => setShowBuyPoints((v) => !v)} disabled={!user} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-violet-500/50 px-3 text-xs font-semibold text-violet-300 disabled:opacity-50"><Coins className="h-3.5 w-3.5" /> Buy points</button>
              <span className="text-[11px] leading-snug text-muted-foreground">Withdraw to your bank — min ₦1,000 payout (fee on top). 15% fee (min ₦50, no cap).</span>
              <span className="w-full text-[11px] leading-snug text-muted-foreground">e.g. ₦2,000 → request ₦1,000: ₦1,150 deducted (₦1,000 + ₦150 fee), Available shows ₦850, ₦1,000 stays Locked — Processing. Buys don't change it.</span>
            {withdrawalLocked && (
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={() => { setQuery(""); setBoardFilter("all"); }} className="inline-flex min-h-[44px] items-center rounded-full border border-border px-4 py-2 text-xs font-semibold">Browse notes to buy</button>
                <button onClick={() => setShowBuyPoints(true)} className="inline-flex min-h-[44px] items-center rounded-full border border-violet-500/50 px-4 py-2 text-xs font-semibold text-violet-300">Buy points to unlock</button>
              </div>
            )}
            </div>
            {showBuyPoints && (
              <div className="mt-3 rounded-2xl border border-violet-500/30 bg-background/60 p-4">
                <p className="text-sm font-semibold">Buy points — 1 pt = \u20a61</p>
                <p className="mt-1 text-xs text-muted-foreground">Points credit instantly. When you buy a note with points, the seller still gets the full Naira price.</p>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[500, 1000, 1500].map((amt) => (
                    <button key={amt} onClick={() => setBuyPtsAmount(String(amt))} className={`inline-flex min-h-[44px] items-center justify-center rounded-xl border px-2 py-2 text-sm font-semibold ${buyPtsAmount === String(amt) ? "border-violet-500 bg-violet-500/20 text-violet-200" : "border-border"}`}>
                      {amt.toLocaleString()} pts
                    </button>
                  ))}
                </div>
                <input inputMode="numeric" value={buyPtsAmount} onChange={(e) => setBuyPtsAmount(e.target.value.replace(/[^0-9]/g, "").slice(0, 5))} className="mt-2 w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm" placeholder="Custom pts amount" />
                <p className="mt-1 text-[11px] text-muted-foreground">Custom amount: 0\u20131,500 pts per purchase (free cap is 1,500 pts max per note).</p>
                <button onClick={buyPointsFlow} disabled={buyingPts} className="mt-3 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                  {buyingPts ? <Loader2 className="h-4 w-4 animate-spin" /> : <Coins className="h-4 w-4" />}
                  Pay {formatNairaShort(Math.max(0, Math.floor(Number(buyPtsAmount) || 0)))} for {fmtPts(Math.max(0, Math.floor(Number(buyPtsAmount) || 0)))}
                </button>
              </div>
            )}

            {showWithdraw && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <div><label className={labelCls}>Amount to receive (payout)</label><input inputMode="numeric" value={wForm.amount} onChange={(e)=>setWForm({...wForm, amount:e.target.value})} className={inputCls} placeholder="e.g. 2000" /><p className="mt-1 text-[11px] text-muted-foreground">Fee 15% (min ₦50, no cap) added on top: {(() => { const bd = withdrawalBreakdown(Math.floor(Number(wForm.amount) || 0)); return bd.payout > 0 ? `fee ${formatNairaShort(bd.fee)} · total deducted ${formatNairaShort(bd.gross)} · you receive ${formatNairaShort(bd.payout)}` : "enter an amount to see your payout"; })()}</p></div>
                <div><label className={labelCls}>Bank name</label><input value={wForm.bankName} onChange={(e)=>setWForm({...wForm, bankName:e.target.value})} className={inputCls} placeholder="e.g. Opay" /></div>
                <div><label className={labelCls}>Account number (10 digits)</label><input inputMode="numeric" value={wForm.accountNumber} onChange={(e)=>setWForm({...wForm, accountNumber:e.target.value})} className={inputCls} placeholder="0123456789" /></div>
                <div><label className={labelCls}>Account name</label><input value={wForm.accountName} onChange={(e)=>setWForm({...wForm, accountName:e.target.value})} className={inputCls} placeholder="Full name on account" /></div>
                <button onClick={requestWithdraw} className="sm:col-span-2 min-h-[44px] rounded-full bg-primary text-primary-foreground font-semibold">{withdrawalSpeed === "instant" ? "Request withdrawal — Instant" : "Request withdrawal — Processing (awaiting Paystack settlement)"}</button>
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
                    {withdrawals.slice(0,8).map((w)=>{ const bd = (w.feeNaira != null && w.payoutNaira != null) ? { fee: w.feeNaira, payout: w.payoutNaira } : { fee: 0, payout: w.amountNaira }; return (<li key={w.id} className="flex justify-between gap-2 text-xs"><span>{w.bankName} {maskAccount(w.accountNumber)}</span><span className="font-semibold">{formatNairaShort(w.amountNaira)} gross · fee {formatNairaShort(bd.fee)} · payout {formatNairaShort(bd.payout)} · {w.status}{w.speed ? " · " + (w.speed === "instant" ? "Instant" : "Processing") : ""}</span></li>); })}
                    {withdrawals.length===0 && <li className="text-xs text-muted-foreground">No withdrawals yet.</li>}
                  </ul>
                </div>
              </div>
            )}
            {!usingWalletDb && <p className="mt-3 text-[11px] text-muted-foreground">Wallet works on this device until the wallet SQL is run in Supabase — your balances still save here.</p>}
          </section>
        )}

        {results.length === 0 ? (
          <div className="mt-4 rounded-2xl border border-border bg-card p-6 text-center">
            <Search className="h-8 w-8 mx-auto text-muted-foreground" />
            <h2 className="mt-3 font-display text-xl font-semibold">Nothing matched your search</h2>
            <p className="mt-1 text-sm text-muted-foreground">Try another term, or clear the search to browse everything.</p>
            <button onClick={() => { setQuery(""); setBoardFilter("all"); }} className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold">Clear search</button>
          </div>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {results.map((l) => {
              const gShare = groupShares[l.id];
              const sharedUnlocked = !!user && !!gShare && gShare.sharedWith.includes(user.id);
              const isOwned = isAdminUser || l.priceNaira <= 0 || owned[l.id] || sharedUnlocked;
              const gFull = !!gShare && gShare.sharedWith.length >= GROUP_SHARE_MAX;
              const isBuyer = !!user && !!gShare && gShare.buyerId === user.id;
              return (
                <article key={l.id} className={`rounded-2xl border bg-card p-4 ${isDemoListing(l) ? "border-amber-500/40" : "border-border"}`}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-400">{l.courseCode}</span>
                    <span className="rounded-full border border-border px-2 py-0.5 text-[10px] font-semibold text-muted-foreground">{EXAM_BOARD_LABEL[(l.examBoard ?? "university") as ExamBoard]}</span>
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-400">{l.priceNaira > 0 ? `${formatNairaShort(l.priceNaira)} \u00b7 ${fmtPts(pointsForNaira(l.priceNaira))}` : "Free"}</span>
                    {isDemoListing(l) && <DemoNoteBadge />}
                    {l.verified && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-400"><BadgeCheck className="h-3 w-3" /> Lecturer verified</span>}
                  </div>
                  <div className="mt-3">
                    {isDemoListing(l) && (<div className="mt-3"><DemoNoteBanner /></div>)}
                    <NoteCover listing={l} onOpen={() => setSelected(l)} />
                  </div>
                  <h2 className="mt-2 text-base font-semibold leading-snug">{l.title}</h2>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] leading-tight text-muted-foreground"><span className="truncate">by {l.sellerName}</span>{sellerVerifiedInfo(l) && <VerifiedSellerTick how={sellerVerifiedInfo(l)!.how} />}<span className="shrink-0">· {l.subject}</span></p>
                  {!!user && l.sellerId === user.id && (l.reviewStatus ?? "approved") === "pending_review" && (<p className="mt-1 inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-400">{reviewing === l.id ? <Loader2 className="h-3 w-3 animate-spin" /> : null} Oga AI reviewing — up to ~30 min. Not on the market board yet.</p>)}
                  {!!user && l.sellerId === user.id && (l.reviewStatus ?? "approved") === "rejected" && (<p className="mt-1 text-[11px] font-semibold text-rose-400">Needs changes: {l.reviewNote || "Oga AI could not approve this note."} Fix it and resubmit.</p>)}
                  {!!user && l.sellerId === user.id && (l.reviewStatus ?? "approved") === "approved" && (<p className="mt-1 text-[11px] text-muted-foreground">Your note — published notes cannot be deleted. Only an admin can remove a note.</p>)}
                  <p className="mt-1 text-[13px] leading-snug text-muted-foreground line-clamp-2">{l.description}</p>
                  {l.priceNaira > 0 && isOwned && (
                    <div className="mt-3 rounded-xl border border-border bg-background/60 px-3 py-2">
                      {gFull && !isBuyer ? (
                        <p className="text-xs font-semibold text-amber-500">Limit reached ({GROUP_SHARE_MAX}/{GROUP_SHARE_MAX}) — this purchase covers 5 people already.</p>
                      ) : (
                        <p className="text-xs text-muted-foreground">Group share: {gShare ? gShare.sharedWith.length : 1}/{GROUP_SHARE_MAX} people can use this purchase. {gFull ? `Limit reached (${GROUP_SHARE_MAX}/${GROUP_SHARE_MAX}).` : "Buy once, share with your group."}</p>
                      )}
                      <div className="mt-2 flex flex-wrap gap-2">
                        {gFull ? (
                          <>
                            <button onClick={() => reopenGroupAccess(l)} disabled={paying === l.id || wallet.points < GROUP_REOPEN_POINTS} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-[11px] font-semibold disabled:opacity-50"><Coins className="h-3 w-3" /> Reopen access — 100 pts</button>
                            <Link to="/pricing" className="inline-flex min-h-[44px] items-center rounded-full border border-border px-3 py-1.5 text-[11px] font-semibold">Need 100 pts to reopen? Get Premium</Link>
                          </>
                        ) : (
                          <button onClick={() => shareWithGroup(l)} disabled={paying === l.id} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-violet-500/50 px-3 py-1.5 text-[11px] font-semibold text-violet-300 disabled:opacity-50"><Coins className="h-3 w-3" /> Share with group (5 people)</button>
                        )}
                      </div>
                    </div>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    <button onClick={() => setSelected(l)} className="inline-flex h-9 items-center rounded-xl border border-border px-3 text-xs font-semibold">View note</button>
                    {!!user && l.sellerId === user.id && (l.reviewStatus ?? "approved") === "rejected" && (
                      <button onClick={() => { setForm({ title: l.title, courseCode: l.courseCode, subject: l.subject, examBoard: (l.examBoard ?? "university") as ExamBoard, department: "all", description: l.description, content: l.content, price: String(l.priceNaira) }); setShowUpload(true); }} className="inline-flex min-h-[44px] items-center rounded-full bg-primary text-primary-foreground px-4 py-2 text-xs font-semibold">Fix &amp; resubmit</button>
                    )}
                    {!!user && l.sellerId === user.id && (l.reviewStatus ?? "approved") === "pending_review" && (
                      <button onClick={() => void runReview(l.id)} disabled={reviewing === l.id} className="inline-flex min-h-[44px] items-center rounded-full border border-primary px-4 py-2 text-xs font-semibold disabled:opacity-50">{reviewing === l.id ? "Checking..." : "Check review status"}</button>
                    )}
                    {(l.reviewStatus ?? "approved") !== "approved" ? (
                      <span className="inline-flex min-h-[44px] items-center rounded-full border border-border px-4 py-2 text-xs font-semibold text-muted-foreground">{(l.reviewStatus ?? "approved") === "pending_review" ? "Waiting for Oga AI" : "Not live — needs changes"}</span>
                    ) : isOwned ? (
                      <button onClick={() => void downloadText(l)} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground"><Download className="h-3.5 w-3.5" /> Download</button>
                    ) : (
                      <>
                        <button onClick={() => buy(l)} disabled={paying === l.id} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-semibold text-primary-foreground disabled:opacity-50">{paying === l.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CreditCard className="h-3.5 w-3.5" />} Buy for {formatNairaShort(l.priceNaira)}</button>
                        {user ? (
                          <button onClick={() => buyWithPoints(l)} disabled={paying === l.id || wallet.points < pointsForNaira(l.priceNaira)} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-violet-500/50 px-3 text-xs font-semibold text-violet-300 disabled:opacity-50"><Coins className="h-3.5 w-3.5" /> Buy with {fmtPts(pointsForNaira(l.priceNaira))}</button>
                        ) : (
                          <Link to="/auth" className="inline-flex min-h-[44px] items-center rounded-full border border-border px-4 py-2 text-xs font-semibold">Sign in to buy with points</Link>
                        )}
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}


        {showVerifyGate && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3">
            <div className="w-full max-w-md rounded-3xl border border-border bg-card p-5">
              <div className="flex items-start justify-between gap-2">
                <h2 className="flex items-center gap-2 font-display text-lg font-semibold"><ShieldCheck className="h-5 w-5 text-sky-400" /> Get verified to sell paid notes</h2>
                <button onClick={() => setShowVerifyGate(false)} className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-border"><X className="h-4 w-4" /></button>
              </div>
              <p className="mt-2 text-sm text-muted-foreground">Verified sellers get a glowing tick on their notes — buyers trust them more. Free notes can be listed without verification.</p>
              <ol className="mt-4 space-y-3 text-sm">
                <li className="flex items-start gap-2.5">
                  <BadgeCheck className={`mt-0.5 h-5 w-5 shrink-0 ${gateChecks.signedIn && gateChecks.emailOk ? "text-emerald-400" : "text-muted-foreground/40"}`} />
                  <span><span className="font-semibold">Sign in with a verified email.</span><br /><span className="text-xs text-muted-foreground">{gateChecks.signedIn && gateChecks.emailOk ? "Done" : "Required before you can sell paid notes."}</span></span>
                </li>
                <li className="flex items-start gap-2.5">
                  <BadgeCheck className={`mt-0.5 h-5 w-5 shrink-0 ${gateChecks.profileOk || gateChecks.premiumOk ? "text-emerald-400" : "text-muted-foreground/40"}`} />
                  <span><span className="font-semibold">Complete your profile — your @username and school/board.</span><br /><span className="text-xs text-muted-foreground">{gateChecks.profileOk ? "Done" : "Add your @username and school or board on your profile."}</span></span>
                </li>
                <li className="flex items-start gap-2.5">
                  <BadgeCheck className={`mt-0.5 h-5 w-5 shrink-0 ${gateChecks.premiumOk ? "text-emerald-400" : "text-muted-foreground/40"}`} />
                  <span><span className="font-semibold">Or go Premium — verified instantly.</span><br /><span className="text-xs text-muted-foreground">{gateChecks.premiumOk ? "Done" : "Basic, Premium and Lecturer plans are auto-verified sellers."}</span></span>
                </li>
              </ol>
              <p className="mt-4 text-xs font-semibold text-muted-foreground">{effectiveSellerVerified ? "You are verified — you can sell paid notes now." : "You are not verified yet — finish one of the steps above."}</p>
              <div className="mt-4 flex flex-col gap-2">
                {!user && <Link to="/auth" className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold"><LogIn className="h-4 w-4" /> Sign in</Link>}
                <Link to="/pricing" className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold"><ShieldCheck className="h-4 w-4" /> Upgrade to verified</Link>
                <Link to="/profile" className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border px-5 py-2.5 text-sm font-semibold">Complete profile</Link>
                <button onClick={() => { setShowVerifyGate(false); setShowUpload(true); }} className="inline-flex min-h-[44px] items-center justify-center rounded-full border border-border px-5 py-2.5 text-sm font-semibold text-muted-foreground">List a free note instead</button>
              </div>
            </div>
          </div>
        )}

        {selected && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3">
            <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto rounded-3xl border border-border bg-card p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap gap-1.5">
                    <span className="rounded-full bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-400">{selected.courseCode}</span>
                    {isDemoListing(selected) && <DemoNoteBadge />}
                    {selected.verified && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-400"><BadgeCheck className="h-3 w-3" /> Lecturer verified</span>}
                  </div>
                  <h2 className="mt-2 font-display text-xl font-semibold">{selected.title}</h2>
                  <p className="text-xs text-muted-foreground">by {selected.sellerName}{" "}{sellerVerifiedInfo(selected) && <VerifiedSellerTick how={sellerVerifiedInfo(selected)!.how} />} · {selected.subject} · {selected.priceNaira > 0 ? `${formatNairaShort(selected.priceNaira)} \u00b7 ${fmtPts(pointsForNaira(selected.priceNaira))}` : "Free"}</p>
                </div>
                <button onClick={() => setSelected(null)} className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full border border-border"><X className="h-4 w-4" /></button>
              </div>
              {isDemoListing(selected) && (<div className="mt-3"><DemoNoteBanner /></div>)}
              {(selected.reviewStatus ?? "approved") !== "approved" && (
                <div className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2.5">
                  <p className="text-xs font-semibold text-amber-600 dark:text-amber-300">{(selected.reviewStatus ?? "approved") === "pending_review" ? "Oga AI is reviewing this note — usually a few minutes, up to ~30 minutes. It is not on the market board yet." : "Oga AI needs changes: " + (selected.reviewNote || "please fix it and resubmit.")}</p>
                </div>
              )}
              <div className="mt-3"><NoteCover listing={selected} compact /></div>
              <p className="mt-3 text-sm text-muted-foreground">{selected.description}</p>
              <pre className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground font-sans">{selected.content}</pre>
              {!isAdminUser && selected.priceNaira > 0 && (owned[selected.id] || (user && groupShares[selected.id]?.sharedWith.includes(user.id))) && (
                <div className="mt-3 rounded-xl border border-border bg-background/60 px-3 py-2">
                  {(() => { const gs = groupShares[selected.id]; const full = !!gs && gs.sharedWith.length >= GROUP_SHARE_MAX; const buyer = !!user && !!gs && gs.buyerId === user.id; return (<>
                    {full && !buyer ? (
                      <p className="text-xs font-semibold text-amber-500">Limit reached ({GROUP_SHARE_MAX}/{GROUP_SHARE_MAX}) — this purchase covers 5 people already.</p>
                    ) : (
                      <p className="text-xs text-muted-foreground">Group share: {gs ? gs.sharedWith.length : 1}/{GROUP_SHARE_MAX} people can use this purchase.{full ? ` Limit reached (${GROUP_SHARE_MAX}/${GROUP_SHARE_MAX}).` : " One purchase covers 5 people in your group."}</p>
                    )}
                    <div className="mt-2 flex flex-wrap gap-2">
                      {full ? (
                        <>
                          <button onClick={() => reopenGroupAccess(selected)} disabled={paying === selected.id || wallet.points < GROUP_REOPEN_POINTS} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-3 py-1.5 text-[11px] font-semibold disabled:opacity-50"><Coins className="h-3 w-3" /> Reopen access — 100 pts</button>
                          <Link to="/pricing" className="inline-flex min-h-[44px] items-center rounded-full border border-border px-3 py-1.5 text-[11px] font-semibold">Need 100 pts to reopen? Get Premium</Link>
                        </>
                      ) : (
                        <button onClick={() => shareWithGroup(selected)} disabled={paying === selected.id} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-violet-500/50 px-3 py-1.5 text-[11px] font-semibold text-violet-300 disabled:opacity-50"><Coins className="h-3 w-3" /> Share with group (5 people)</button>
                      )}
                    </div>
                  </>); })()}
                </div>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                {(selected.reviewStatus ?? "approved") !== "approved" ? (
                  <span className="inline-flex min-h-[44px] items-center rounded-full border border-border px-5 py-2.5 text-sm font-semibold text-muted-foreground">{(selected.reviewStatus ?? "approved") === "pending_review" ? "Waiting for Oga AI review" : "Not live — needs changes"}</span>
                ) : (selected.priceNaira <= 0 || owned[selected.id] || (user && groupShares[selected.id]?.sharedWith.includes(user.id))) ? (
                  <button onClick={() => void downloadText(selected)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold"><Download className="h-4 w-4" /> Download</button>
                ) : (
                  <>
                    <button onClick={() => buy(selected)} disabled={paying === selected.id} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold disabled:opacity-50">{paying === selected.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Buy for {formatNairaShort(selected.priceNaira)}</button>
                    {user ? (
                      <button onClick={() => buyWithPoints(selected)} disabled={paying === selected.id || wallet.points < pointsForNaira(selected.priceNaira)} className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-violet-500/50 px-5 py-2.5 text-sm font-semibold text-violet-300 disabled:opacity-50"><Coins className="h-4 w-4" /> Buy with {fmtPts(pointsForNaira(selected.priceNaira))}</button>
                    ) : (
                      <Link to="/auth" className="inline-flex min-h-[44px] items-center rounded-full border border-border px-5 py-2.5 text-sm font-semibold">Sign in to buy with points</Link>
                    )}
                  </>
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
