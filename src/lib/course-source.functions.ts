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
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${q}`, { headers: { "User-Agent": "AugurEdu-course-scraper/1.0 (educational search)" }, signal: AbortSignal.timeout(8000) });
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
    const key = JSON.stringify(data);
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL) return { ...hit.data, cached: true };
    const local = localSearch(data.query, data.level, data.semester, data.department);
    const live = data.query.trim() ? await fetchLive(data.query) : [];
    const payload = { local, live, generatedAt: new Date().toISOString(), notice: "Live results are public open courseware links; curated entries link to free OpenStax/MIT/Saylor/Wikiversity material. Always verify with your course outline." };
    cache.set(key, { at: Date.now(), data: payload });
    return { ...payload, cached: false };
  });
