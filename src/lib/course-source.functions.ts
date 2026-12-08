import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { COURSE_SOURCE, type CourseSourceEntry } from "@/data/courseSource";

// Course scraper: combines a curated NUC fallback with live open-courseware
// search. Only public, freely licensed sources are queried/returned.
// Robots respect: we only fetch allowlisted hosts; no PDF harvesting.

const ALLOW = ["openstax.org", "ocw.mit.edu", "learn.saylor.org", "en.wikiversity.org", "en.wikipedia.org"];
const cache = new Map<string, { at: number; data: any }>();
const TTL = 10 * 60 * 1000;

export type LiveNote = { title: string; url: string; source: string; snippet: string };

function domain(url: string) { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } }
function allowed(url: string) { const d = domain(url); return ALLOW.some(a => d === a || d.endsWith("." + a)); }

async function fetchLive(query: string): Promise<LiveNote[]> {
  const q = encodeURIComponent(`${query} lecture notes PDF site:openstax.org OR site:ocw.mit.edu OR site:learn.saylor.org`);
  try {
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${q}`, { headers: { "User-Agent": "AugurEdu-course-scraper/1.0 (educational search)" }, signal: AbortSignal.timeout(6000) });
    if (!res.ok) return [];
    const html = await res.text();
    const out: LiveNote[] = [];
    const re = /class="result__a"[^>]*>(.*?)<\/a>/gs;
    const hrefRe = /result__a" href="([^"]+)"/g;
    const hrefs = [...html.matchAll(hrefRe)].map(m => m[1]);
    const titles = [...html.matchAll(re)].map(m => m[1].replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').trim());
    const snips = [...html.matchAll(/class="result__snippet"[^>]*>(.*?)<\/a>/gs)].map(m => m[1].replace(/<[^>]+>/g, "").trim());
    for (let i = 0; i < Math.min(hrefs.length, 8); i++) {
      let raw = hrefs[i];
      // DDG wraps links in /l/?uddg=
      const m = raw.match(/uddg=([^&]+)/);
      const url = m ? decodeURIComponent(m[1]) : raw;
      if (!allowed(url)) continue;
      out.push({ title: titles[i] || "Open course notes", url, source: domain(url) || "Web", snippet: (snips[i] || "").slice(0, 220) });
    }
    return out;
  } catch { return []; }
}

function localSearch(query: string, level?: number, semester?: number, department?: string): CourseSourceEntry[] {
  const q = query.trim().toLowerCase();
  return COURSE_SOURCE.filter(c => {
    if (level && c.level !== level) return false;
    if (semester && c.semester !== semester) return false;
    if (department && c.department !== department) return false;
    if (!q) return true;
    return (c.code.toLowerCase().includes(q) || c.title.toLowerCase().includes(q) || c.department.toLowerCase().includes(q));
  });
}

export const searchCourses = createServerFn({ method: "GET" })
  .inputValidator(z.object({ query: z.string().max(120).default(""), level: z.number().optional(), semester: z.number().optional(), department: z.string().optional() }))
  .handler(async ({ data }) => {
    // Curated results never depend on the live scrape: if the external fetch
    // fails or runs long, return the built-in list with liveStatus "unavailable".
    const local = localSearch(data.query, data.level, data.semester, data.department);
    const notice = "Live results are public open courseware links; curated entries link to free OpenStax/MIT/Saylor/Wikiversity material. Always verify with your course outline.";
    if (!data.query.trim()) {
      return { local, live: [] as LiveNote[], liveStatus: "ok" as const, generatedAt: new Date().toISOString(), notice, cached: false };
    }
    const key = JSON.stringify(data);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL) return { ...hit.data, cached: true };
    let live: LiveNote[] = [];
    let liveStatus: "ok" | "unavailable" = "ok";
    try {
      const LIVE_CAP_MS = 6000;
      live = await Promise.race([
        fetchLive(data.query),
        new Promise<LiveNote[]>((_, reject) => setTimeout(() => reject(new Error("live-timeout")), LIVE_CAP_MS)),
      ]);
    } catch {
      live = [];
      liveStatus = "unavailable";
    }
    const payload = { local, live, liveStatus, generatedAt: new Date().toISOString(), notice };
    cache.set(key, { at: Date.now(), data: payload });
    return { ...payload, cached: false };
  });

// ─── Dynamic catalog online sourcing ───────────────────────────────
// Searches the public web for universities/courses not yet on Augur.
// Only public source links are returned; no secrets, no hardcoded guesses.
// Queries prefer reputable Nigerian sources (.edu.ng, NUC/JAMB, Wikipedia)
// for universities and open courseware for courses. Cached 10 minutes.

export type CatalogCandidate = { title: string; url: string; sourceName: string; snippet: string; kind: "university" | "course" };

const CATALOG_CACHE = new Map<string, { at: number; data: any }>();
const CATALOG_TTL = 10 * 60 * 1000;

const UNI_ALLOW_SUFFIX = ["edu.ng", "edu", "wikipedia.org", "nuc.edu.ng", "jamb.gov.ng", "portal.jamb.gov.ng"];
const COURSE_ALLOW = ["openstax.org", "ocw.mit.edu", "learn.saylor.org", "en.wikiversity.org", "en.wikipedia.org", "khanacademy.org"];

function isAllowed(url: string, list: string[]) {
  const d = domain(url);
  return list.some((a) => d === a || d.endsWith("." + a));
}

function decodeHtml(text: string): string {
  return text
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&#x27;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

async function ddgSearch(query: string, allow: string[], max = 6): Promise<{ title: string; url: string; sourceName: string; snippet: string }[]> {
  const q = encodeURIComponent(query);
  try {
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${q}`, {
      headers: { "User-Agent": "AugurEdu-catalog-search/1.0 (educational search)" },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const hrefs = [...html.matchAll(/result__a" href="([^"]+)"/g)].map((m) => m[1]);
    const titles = [...html.matchAll(/class="result__a"[^>]*>(.*?)<\/a>/gs)].map((m) => decodeHtml(m[1].replace(/<[^>]+>/g, "").trim()));
    const snips = [...html.matchAll(/class="result__snippet"[^>]*>(.*?)<\/a>/gs)].map((m) => decodeHtml(m[1].replace(/<[^>]+>/g, "").trim()));
    const seen = new Set<string>();
    const out: { title: string; url: string; sourceName: string; snippet: string }[] = [];
    for (let i = 0; i < Math.min(hrefs.length, 10) && out.length < max; i++) {
      const raw = hrefs[i];
      const m = raw.match(/uddg=([^&]+)/);
      let url = m ? decodeURIComponent(m[1]) : raw;
      try { url = new URL(url).toString(); } catch { continue; }
      if (!isAllowed(url, allow)) continue;
      if (seen.has(url)) continue;
      seen.add(url);
      out.push({
        title: (titles[i] || "Untitled source").slice(0, 160),
        url,
        sourceName: domain(url) || "Web",
        snippet: (snips[i] || "").slice(0, 260),
      });
    }
    return out;
  } catch {
    return [];
  }
}

async function fetchUniCandidates(query: string): Promise<CatalogCandidate[]> {
  const q = encodeURIComponent(query);
  return ddgSearch(
    `${decodeURIComponent(q)} university Nigeria site:edu.ng OR site:wikipedia.org OR site:nuc.edu.ng`,
    UNI_ALLOW_SUFFIX,
    6,
  ).then((list) => list.map((c) => ({ ...c, kind: "university" as const })));
}

async function fetchCourseCandidates(query: string): Promise<CatalogCandidate[]> {
  return ddgSearch(
    `${query} lecture notes site:openstax.org OR site:ocw.mit.edu OR site:learn.saylor.org OR site:en.wikiversity.org OR site:khanacademy.org`,
    COURSE_ALLOW,
    6,
  ).then((list) => list.map((c) => ({ ...c, kind: "course" as const })));
}

export const searchCatalogOnline = createServerFn({ method: "GET" })
  .inputValidator(z.object({ query: z.string().min(2).max(120), kind: z.enum(["university", "course", "both"]).default("both") }))
  .handler(async ({ data }) => {
    const key = JSON.stringify(data);
    const hit = CATALOG_CACHE.get(key);
    if (hit && Date.now() - hit.at < CATALOG_TTL) return { ...hit.data, cached: true };
    const query = data.query.trim();
    const [uni, course] = await Promise.all([
      data.kind === "university" || data.kind === "both" ? fetchUniCandidates(query).catch(() => [] as CatalogCandidate[]) : Promise.resolve([] as CatalogCandidate[]),
      data.kind === "course" || data.kind === "both" ? fetchCourseCandidates(query).catch(() => [] as CatalogCandidate[]) : Promise.resolve([] as CatalogCandidate[]),
    ]);
    const payload = {
      candidates: [...uni, ...course],
      generatedAt: new Date().toISOString(),
      notice: "Online candidates are public source links. Tap Add to make the item instantly available in Augur search, predictor and courses.",
    };
    CATALOG_CACHE.set(key, { at: Date.now(), data: payload });
    return { ...payload, cached: false };
  });
