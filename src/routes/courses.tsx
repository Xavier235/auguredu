import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { searchCourses } from "@/lib/course-source.functions";
import { COURSE_DEPARTMENTS, COURSE_LEVELS, COURSE_SOURCE, type CourseSourceEntry } from "@/data/courseSource";
import { LIBRARY_INDEX } from "@/lib/library-catalogue";
import { LIBRARY } from "@/lib/library";
import { loadDynamicCourses, toCourseSourceEntry } from "@/lib/dynamic-catalog";
import { topicMatch, TOPIC_SUGGESTIONS } from "@/lib/topic-index";
import { Search, ExternalLink, Globe, BookOpen, Crown, Star, Loader2, RefreshCw, WifiOff, BookMarked, FlaskConical, Presentation } from "lucide-react";
import { ThesisSync } from "@/components/thesis-sync";
import { CodeChecker } from "@/components/code-checker";
import { SeminarGenerator } from "@/components/seminar-generator";
import { getMyProfileBadges } from "@/lib/chat.functions";
import { SearchClearButton } from "@/components/micro-interactions";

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

const LIVE_TIMEOUT_MS = 15000;
const PREMIUM_LIBRARY_IDS = new Set(LIBRARY.filter((i) => i.premium).map((i) => i.id));

function filterCourses(list: CourseSourceEntry[], query: string, level?: number, semester?: number, department?: string): CourseSourceEntry[] {
  const q = query.trim().toLowerCase();
  return list.filter((c) => {
    if (level && c.level !== level) return false;
    if (semester && c.semester !== semester) return false;
    if (department && c.department !== department) return false;
    if (!q) return true;
    return topicMatch(c, q);
  });
}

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
  const [error, setError] = useState("");
  const [liveUnavailable, setLiveUnavailable] = useState(false);
  const [libLimit, setLibLimit] = useState(60);
  const [tool, setTool] = useState<null | "thesis" | "code" | "seminar">(null);
  const [isPremium, setIsPremium] = useState(false);
  useEffect(() => { getMyProfileBadges({}).then((r: any) => setIsPremium((r?.subscription_tier ?? "free") !== "free")).catch(() => {}); }, []);
  const requestRef = useRef(0);
  const mountedRef = useRef(true);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);

  async function run(query = q, opts?: { level?: number; semester?: number; department?: string }) {
    const id = ++requestRef.current;
    setLoading(true);
    setError("");
    const filters = opts ?? { level, semester: sem, department: dept };
    try {
      const timeout = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("timeout")), LIVE_TIMEOUT_MS),
      );
      const r: any = await Promise.race([
        search({ data: { query, level: filters.level, semester: filters.semester, department: filters.department } }),
        timeout,
      ]);
      if (!mountedRef.current || requestRef.current !== id) return;
      setLocal(r.local ?? []);
      setLive(r.live ?? []);
      setNotice(r.notice ?? "");
      setLiveUnavailable(r.liveStatus === "unavailable");
      if (r.liveStatus === "unavailable") {
        setError("Live web notes couldn't load, so you're seeing the built-in course list. Check your connection and tap Retry to scrape again.");
      }
    } catch {
      if (!mountedRef.current || requestRef.current !== id) return;
      setLocal([]);
      setLive([]);
      setLiveUnavailable(true);
      setError("Live notes couldn't load (network or scraper timeout). The built-in course list below still works — tap Retry when you're back online.");
    } finally {
      if (mountedRef.current && requestRef.current === id) {
        setLoading(false);
        setSearched(true);
      }
    }
  }

  useEffect(() => { run(initialQ, { level: undefined, semester: undefined, department: undefined }); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const combinedLocal = useMemo(() => {
    const dynamicMapped = sourced.map(toCourseSourceEntry);
    // Built-in curated list renders instantly, even if the live scrape fails.
    const curated = filterCourses(COURSE_SOURCE, q, level, sem, dept);
    const dynamic = dynamicMapped.filter((e) => filterCourses([e], q, level, sem, dept).length > 0);
    const serverFiltered = filterCourses(local as CourseSourceEntry[], q, level, sem, dept);
    const byKey = new Map<string, Local>();
    for (const e of [...dynamic, ...curated, ...serverFiltered]) {
      const key = e.department.toLowerCase() + "::" + e.code.toLowerCase() + "::" + e.title.toLowerCase();
      if (!byKey.has(key)) byKey.set(key, e);
    }
    return [...byKey.values()];
  }, [local, sourced, q, level, sem, dept]);

  function clearAll() {
    setQ("");
    setLevel(undefined);
    setSem(undefined);
    setDept(undefined);
    setLibLimit(60);
    run("", { level: undefined, semester: undefined, department: undefined });
  }

  const libraryItems = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return LIBRARY_INDEX.filter((i) => {
      if (level && i.level !== String(level)) return false;
      if (sem && i.semester !== sem) return false;
      if (dept && i.department !== dept) return false;
      if (!needle) return true;
      return topicMatch(i, needle);
    });
  }, [q, level, sem, dept]);

  useEffect(() => { setLibLimit(60); }, [q, level, sem, dept]);

  const selCls = "rounded-full border border-border bg-background/60 px-4 py-2.5 text-sm outline-none focus:border-primary";

  return (
    <div className="page-enter relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 sm:px-6 pt-16 pb-20">
        <div className="text-center">
          <div className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-muted-foreground"><Globe className="h-3 w-3 text-primary" /> Course notes &amp; Library · NUC courses · public notes only</div>
          <h1 className="font-display text-4xl font-semibold md:text-5xl">Find course codes & <span className="text-primary">lecture notes</span></h1>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">Search a course code, title or topic — “thermodynamics”, “contract law”, CSC 101 — for free open-courseware notes, plus the full NUC University Library below with readings, flashcards and quizzes. Verified courses join the list automatically.</p>
        </div>

        <form className="glass mt-10 rounded-[28px] p-5 md:p-6" onSubmit={(e) => { e.preventDefault(); run(); }}>
          <div className="flex flex-col gap-3 md:flex-row">
            <div className="flex flex-1 items-center gap-2 rounded-full border border-border bg-card px-5 py-3">
              <Search className="h-4 w-4 text-muted-foreground" />
              <input aria-label="Search courses" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search code, title or topic — try &quot;thermodynamics&quot;, &quot;contract law&quot; or &quot;CSC 201&quot;" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
              {q ? <SearchClearButton onClear={() => setQ("")} /> : null}
            </div>
            <button type="submit" disabled={loading} className="btn-futur inline-flex items-center justify-center gap-2 rounded-full px-7 py-3 text-sm font-bold text-white disabled:opacity-60">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />} {loading ? "Scraping…" : "Scrape notes"}</button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <select aria-label="Level" value={level ?? ""} onChange={(e) => setLevel(e.target.value ? Number(e.target.value) : undefined)} className={selCls}><option value="">All levels</option>{COURSE_LEVELS.map(l => <option key={l} value={l}>{l} level</option>)}</select>
            <select aria-label="Semester" value={sem ?? ""} onChange={(e) => setSem(e.target.value ? Number(e.target.value) : undefined)} className={selCls}><option value="">All semesters</option><option value={1}>1st semester</option><option value={2}>2nd semester</option></select>
            <select aria-label="Department" value={dept ?? ""} onChange={(e) => setDept(e.target.value || undefined)} className={selCls}><option value="">All departments</option>{COURSE_DEPARTMENTS.map(d => <option key={d} value={d}>{d}</option>)}</select>
            <span className="self-center text-xs text-muted-foreground">Filters update the list instantly. Search by topic — e.g. “thermodynamics” or “contract law” finds related courses.</span>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {TOPIC_SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => setQ(s)} className="btn-press inline-flex min-h-[44px] items-center rounded-full border border-border bg-background/60 px-3 py-1 text-xs text-muted-foreground hover:border-primary/50 hover:text-primary">{s}</button>
            ))}
          </div>
        </form>

        <div className="mt-6 w-full min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Graduate tools — one tap, no flows</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => setTool(tool === "thesis" ? null : "thesis")} className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-semibold"><BookMarked className="h-4 w-4 text-primary" /> Thesis sync</button>
            <button type="button" onClick={() => setTool(tool === "code" ? null : "code")} className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-semibold"><FlaskConical className="h-4 w-4 text-primary" /> Code checker</button>
            <button type="button" onClick={() => setTool(tool === "seminar" ? null : "seminar")} className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border bg-card px-4 text-xs font-semibold"><Presentation className="h-4 w-4 text-primary" /> Seminar slides</button>
          </div>
          <div className="mt-3 min-w-0">
            {tool === "thesis" && <ThesisSync isPremium={isPremium} />}
            {tool === "code" && <CodeChecker />}
            {tool === "seminar" && <SeminarGenerator />}
          </div>
        </div>

        {error && !loading && (
          <div role="alert" className="glass mt-6 flex flex-col items-start justify-between gap-3 rounded-3xl border border-amber-300/30 p-5 md:flex-row md:items-center">
            <div className="flex items-start gap-3">
              <WifiOff className="mt-0.5 h-4 w-4 shrink-0 text-amber-200" />
              <p className="text-sm text-amber-100/90">{error}</p>
            </div>
            <button onClick={() => run()} className="inline-flex shrink-0 items-center gap-2 rounded-full border border-amber-300/40 px-5 py-2.5 text-sm font-semibold text-amber-100 hover:bg-amber-300/10"><RefreshCw className="h-4 w-4" /> Retry live search</button>
          </div>
        )}

        <div className="mt-10 space-y-10">
          <section aria-live="polite">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold">Curated course source <span className="text-sm font-normal text-muted-foreground">({combinedLocal.length})</span>{loading && <span className="inline-flex items-center gap-1.5 text-xs font-normal text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" /> loading live notes…</span>}</h2>
            {combinedLocal.length === 0 ? (
              <div className="glass mt-4 rounded-3xl p-6 text-center">
                <p className="text-sm text-muted-foreground">No courses match {q ? <span className="font-semibold text-foreground">“{q}”</span> : "those filters"} yet. Try a code like “CSC 101” or “PHT 403”, or clear everything to see the full list.</p>
                <button onClick={clearAll} className="btn-futur mt-4 inline-flex items-center gap-2 rounded-full px-4 sm:px-6 py-2.5 text-sm font-semibold text-white"><RefreshCw className="h-4 w-4" /> Show all courses</button>
              </div>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {combinedLocal.map((c, idx) => (
                  <article key={c.code + c.title} style={{ animationDelay: `${Math.min(idx, 8) * 45}ms` }} className="glass card-lift row-enter rounded-3xl p-6">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{c.code}</span>
                      <span className="rounded-full bg-muted px-3 py-1 text-[11px] text-muted-foreground">{c.source}</span>
                    </div>
                    <h3 className="mt-3 font-display text-lg font-semibold">{c.title}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{c.faculty ? `${c.faculty} · ` : ""}{c.department} · {c.level} level · {c.semester === 1 ? "1st" : "2nd"} semester</p>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{c.summary}</p>
                    <a href={c.notesUrl} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-border px-4 py-2 text-sm font-medium text-primary hover:bg-primary/10">Open free notes <ExternalLink className="h-3.5 w-3.5" /></a>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section aria-live="polite">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold"><BookOpen className="h-5 w-5 text-primary" /> University Library <span className="text-sm font-normal text-muted-foreground">({libraryItems.length} NUC courses) — open any course for full notes, flashcards, quiz &amp; summary</span></h2>
            {libraryItems.length === 0 ? (
              <p className="mt-3 text-sm text-muted-foreground">No library courses match the current search or level. Clear the search above to browse the full NUC catalogue.</p>
            ) : (
              <>
                <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                  {libraryItems.slice(0, libLimit).map((i, idx) => (
                    <Link key={i.id} to="/library/$itemId" params={{ itemId: i.id }} style={{ animationDelay: `${Math.min(idx, 8) * 45}ms` }} className="glass card-lift row-enter flex flex-col rounded-3xl p-5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{i.code}</span>
                        {i.curatedId && PREMIUM_LIBRARY_IDS.has(i.curatedId) ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-300"><Crown className="h-3 w-3" /> Pro</span>
                        ) : i.curated ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium text-amber-300"><Star className="h-3 w-3" /> Curated</span>
                        ) : null}
                      </div>
                      <h3 className="mt-2 font-display text-base font-semibold leading-snug">{i.title}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">{i.faculty} · {i.department} · {i.level} level · {i.semester === 1 ? "1st" : "2nd"} semester · {i.units} units</p>
                      <span className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary">Read notes <ExternalLink className="h-3.5 w-3.5" /></span>
                    </Link>
                  ))}
                </div>
                {libraryItems.length > libLimit && (
                  <button onClick={() => setLibLimit((v) => v + 60)} className="btn-press mt-4 rounded-full border border-border px-4 sm:px-6 py-2.5 text-sm font-semibold hover:bg-muted">Show more ({libraryItems.length - libLimit} more)</button>
                )}
              </>
            )}
          </section>

          <section aria-live="polite">
            <h2 className="flex items-center gap-2 font-display text-xl font-semibold"><BookOpen className="h-5 w-5 text-primary" /> Live web notes <span className="text-sm font-normal text-muted-foreground">({loading ? "…" : live.length}) · public open courseware</span></h2>
            {loading ? (
              <div className="mt-4 grid gap-4 md:grid-cols-2">{[1,2,3,4].map(i => <div key={i} className="glass animate-pulse rounded-3xl p-6"><div className="h-4 w-1/3 rounded bg-white/10" /><div className="mt-3 h-3 w-full rounded bg-white/10" /><div className="mt-2 h-3 w-2/3 rounded bg-white/10" /></div>)}</div>
            ) : searched && q.trim() ? (
              live.length === 0 ? (
                <p className="mt-3 text-sm text-muted-foreground">{liveUnavailable ? "Live notes are unavailable right now (connection or scraper hiccup). The curated list above still gives you free notes for common NUC courses — tap Retry when you're online." : "No live open-courseware matches right now. The curated list above still gives you free notes for common NUC courses. Not in the list? Search the course code and Augur sources it live from open courseware — tap Retry and it fetches for you."}</p>
              ) : (
                <div className="mt-4 space-y-3">
                  {live.map((l, i) => (
                    <a key={i} href={l.url} target="_blank" rel="noreferrer" className="glass flex items-start justify-between gap-4 rounded-3xl p-5 hover:border-primary/50">
                      <div><div className="font-medium">{l.title}</div>{l.snippet && <p className="mt-1 text-sm text-muted-foreground">{l.snippet}</p>}<div className="mt-2 text-xs text-muted-foreground">{l.source}</div></div>
                      <ExternalLink className="mt-1 h-4 w-4 shrink-0 text-primary" />
                    </a>
                  ))}
                </div>
              )
            ) : (
              <p className="mt-3 text-sm text-muted-foreground">Type a course code above and hit “Scrape notes” to pull fresh links from open courseware.</p>
            )}
          </section>
          {notice && <p className="text-xs leading-relaxed text-muted-foreground">{notice}</p>}
          <div className="glass rounded-3xl p-6 text-center">
            <p className="text-sm text-muted-foreground">Notes are public OER links — always confirm the outline with your lecturer. Want a study plan for these courses?</p>
            <Link to="/study-plan" className="btn-futur mt-4 inline-flex rounded-full px-4 sm:px-6 py-2.5 text-sm font-semibold text-white">Build my study plan</Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
