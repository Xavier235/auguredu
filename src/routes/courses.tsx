import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useState } from "react";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { searchCourses } from "@/lib/course-source.functions";
import { COURSE_DEPARTMENTS, COURSE_LEVELS } from "@/data/courseSource";
import { loadDynamicCourses, toCourseSourceEntry } from "@/lib/dynamic-catalog";
import { Search, ExternalLink, Globe, BookOpen, Loader2 } from "lucide-react";

export const Route = createFileRoute("/courses")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search.q === "string" ? search.q : undefined,
  }),
  head: () => ({
    meta: pageMeta({
      title: "Course Notes Scraper — Lecture Notes & Course Codes | Augur.edu",
      description: "Search Nigerian university course codes (CSC 101, MTH 201…) and get free lecture notes from public open courseware, with source links.",
      path: "/courses",
    }),
    links: canonical("/courses"),
  }),
  component: CoursesPage,
});

type Local = { code: string; title: string; department: string; level: number; semester: number; summary: string; notesUrl: string; source: string };
type Live = { title: string; url: string; source: string; snippet: string };

function CoursesPage() {
  const searchParams = Route.useSearch() as { q?: string };
  const initialQ = searchParams?.q ?? "";
  const search = useServerFn(searchCourses);
  const [q, setQ] = useState(initialQ);
  const [sourced, setSourced] = useState<ReturnType<typeof loadDynamicCourses>>([]);
  useEffect(() => { setSourced(loadDynamicCourses()); }, []);
  useEffect(() => { if (searchParams?.q) setQ(searchParams.q); }, [searchParams?.q]);
  const [level, setLevel] = useState<number | undefined>(undefined);
  const [sem, setSem] = useState<number | undefined>(undefined);
  const [dept, setDept] = useState<string | undefined>(undefined);
  const [local, setLocal] = useState<Local[]>([]);
  const [live, setLive] = useState<Live[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [searched, setSearched] = useState(false);

  async function run(query = q) {
    setLoading(true);
    try {
      const r: any = await search({ data: { query, level, semester: sem, department: dept } });
      setLocal(r.local ?? []); setLive(r.live ?? []); setNotice(r.notice ?? "");
    } catch { setLocal([]); setLive([]); }
    setLoading(false); setSearched(true);
  }
  useEffect(() => { run(initialQ); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const combinedLocal = useMemo(() => {
    const query = q.trim().toLowerCase();
    const dynamicMapped = sourced.map(toCourseSourceEntry);
    const matches = (e: typeof local[number]) => {
      if (!query) return true;
      return (e.code.toLowerCase().includes(query) || e.title.toLowerCase().includes(query) || e.department.toLowerCase().includes(query));
    };
    const byKey = new Map<string, typeof local[number]>();
    for (const e of [...dynamicMapped.filter(matches), ...local]) {
      const key = e.code.toLowerCase() + "::" + e.title.toLowerCase();
      if (!byKey.has(key)) byKey.set(key, e);
    }
    return [...byKey.values()];
  }, [local, sourced, q]);

  const selCls = "rounded-full border border-border bg-background/60 px-4 py-2.5 text-sm outline-none focus:border-cyan-300/50";

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 pt-16 pb-20">
        <div className="text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-xs text-muted-foreground"><Globe className="h-3 w-3 text-primary" /> Course source scraper · public notes only</div>
          <h1 className="font-display text-4xl font-semibold md:text-5xl">Find course codes & <span className="text-gradient">lecture notes</span></h1>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">Search a course name or code — e.g. CSC 101, MTH 201 — and get free notes from public open courseware with clear source links.</p>
        </div>

        <form className="glass mt-10 rounded-[28px] p-5 md:p-6" onSubmit={(e) => { e.preventDefault(); run(); }}>
          <div className="flex flex-col gap-3 md:flex-row">
            <div className="flex flex-1 items-center gap-2 rounded-full border border-cyan-300/25 bg-black/30 px-5 py-3 shadow-[0_0_32px_-8px_rgba(34,211,238,0.5)]">
              <Search className="h-4 w-4 text-cyan-200" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search code or title — try &quot;CSC 201&quot; or &quot;statistics&quot;" className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
            </div>
            <button type="submit" className="btn-futur inline-flex items-center justify-center gap-2 rounded-full px-7 py-3 text-sm font-bold text-white">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} Scrape notes</button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <select aria-label="Level" value={level ?? ""} onChange={(e) => setLevel(e.target.value ? Number(e.target.value) : undefined)} className={selCls}><option value="">All levels</option>{COURSE_LEVELS.map(l => <option key={l} value={l}>{l} level</option>)}</select>
            <select aria-label="Semester" value={sem ?? ""} onChange={(e) => setSem(e.target.value ? Number(e.target.value) : undefined)} className={selCls}><option value="">All semesters</option><option value={1}>1st semester</option><option value={2}>2nd semester</option></select>
            <select aria-label="Department" value={dept ?? ""} onChange={(e) => setDept(e.target.value || undefined)} className={selCls}><option value="">All departments</option>{COURSE_DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}</select>
            <span className="self-center text-xs text-muted-foreground">Filters apply on next search.</span>
          </div>
        </form>

        {loading ? (
          <div className="mt-8 grid gap-4 md:grid-cols-2">{[1,2,3,4].map(i => <div key={i} className="glass animate-pulse rounded-3xl p-6"><div className="h-4 w-1/3 rounded bg-white/10" /><div className="mt-3 h-3 w-full rounded bg-white/10" /><div className="mt-2 h-3 w-2/3 rounded bg-white/10" /></div>)}</div>
        ) : (
          <div className="mt-10 space-y-10">
            <section>
              <h2 className="font-display text-xl font-semibold">Curated course source <span className="text-sm font-normal text-muted-foreground">({combinedLocal.length})</span></h2>
              {combinedLocal.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No curated match — try a code like "CSC 101" or clear a filter and search again.</p> : (
                <div className="mt-4 grid gap-4 md:grid-cols-2">
                  {combinedLocal.map(c => (
                    <article key={c.code + c.title} className="glass rounded-3xl p-6">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full border border-cyan-300/25 bg-cyan-400/10 px-3 py-1 text-xs font-semibold text-cyan-100">{c.code}</span>
                        <span className="rounded-full bg-white/5 px-3 py-1 text-[11px] text-muted-foreground">{c.source}</span>
                      </div>
                      <h3 className="mt-3 font-display text-lg font-semibold">{c.title}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">{c.department} · {c.level} level · {c.semester === 1 ? "1st" : "2nd"} semester</p>
                      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{c.summary}</p>
                      <a href={c.notesUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-cyan-300/30 px-4 py-2 text-sm text-cyan-100 hover:bg-cyan-400/10">Open free notes <ExternalLink className="h-3.5 w-3.5" /></a>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {searched && q.trim() && (
              <section>
                <h2 className="flex items-center gap-2 font-display text-xl font-semibold"><BookOpen className="h-5 w-5 text-primary" /> Live web notes <span className="text-sm font-normal text-muted-foreground">({live.length}) · public open courseware</span></h2>
                {live.length === 0 ? <p className="mt-3 text-sm text-muted-foreground">No live open-courseware matches right now. The curated list above still gives you free notes for common NUC courses.</p> : (
                  <div className="mt-4 space-y-3">
                    {live.map((l, i) => (
                      <a key={i} href={l.url} target="_blank" rel="noreferrer" className="glass flex items-start justify-between gap-4 rounded-3xl p-5 hover:border-cyan-300/40">
                        <div><div className="font-medium">{l.title}</div>{l.snippet && <p className="mt-1 text-sm text-muted-foreground">{l.snippet}</p>}<div className="mt-2 text-xs text-muted-foreground">{l.source}</div></div>
                        <ExternalLink className="mt-1 h-4 w-4 shrink-0 text-cyan-200" />
                      </a>
                    ))}
                  </div>
                )}
              </section>
            )}
            {notice && <p className="text-xs leading-relaxed text-muted-foreground">{notice}</p>}
            <div className="glass rounded-3xl p-6 text-center">
              <p className="text-sm text-muted-foreground">Notes are public OER links — always confirm the outline with your lecturer. Want a study plan for these courses?</p>
              <Link to="/study-plan" className="btn-futur mt-4 inline-flex rounded-full px-6 py-2.5 text-sm font-semibold text-white">Build my study plan</Link>
            </div>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
