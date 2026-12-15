import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { GraduationCap, ExternalLink, CalendarClock, SearchX } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/scholarships")({
  head: () => ({
    meta: pageMeta({
      title: "Scholarship Finder | Augur.edu",
      description: "Verified Nigerian and international scholarships matched to your course and level.",
      path: "/scholarships",
    }),
    links: canonical("/scholarships"),
  }),
  component: ScholarshipsPage,
});

type Level = "Undergraduate" | "Postgraduate" | "PhD";
type Scholarship = {
  id: string;
  name: string;
  sponsor: string;
  level: Level[];
  courses: string[];
  region: string;
  coverage: string;
  eligibility: string;
  deadline: string;
  deadlineDate: string | null;
  url: string;
};

const TODAY = new Date("2026-12-09T00:00:00+01:00");

const SCHOLARSHIPS: Scholarship[] = [
  {
    id: "nlng",
    name: "NLNG Undergraduate Scholarship Scheme (UGSS)",
    sponsor: "Nigeria LNG",
    level: ["Undergraduate"],
    courses: ["Any course"],
    region: "Nationwide",
    coverage: "Yearly grant to graduation",
    eligibility: "100 level in 2026/27 at a federal/state university; 5 O-Level credits incl. English & Maths in one sitting; JAMB UTME 200+; age 16–25; not on any other scholarship",
    deadline: "31 Dec 2026 (11:59 PM WAT)",
    deadlineDate: "2026-12-31",
    url: "https://nlngscholarships.smapply.io/prog/ugss/",
  },
  {
    id: "nnpcl-snepco",
    name: "NNPC–SNEPCo National University Scholarship",
    sponsor: "Shell Nigeria (SNEPCo) / NNPC",
    level: ["Undergraduate"],
    courses: ["Any course"],
    region: "Nationwide",
    coverage: "Yearly grant from 2nd year to graduation",
    eligibility: "200 level full-time at a public NUC-accredited university; CGPA 3.5/5.0+; not on any other oil & gas scholarship",
    deadline: "30 Nov 2026",
    deadlineDate: "2026-11-30",
    url: "https://candidate.scholastica.ng/schemes/NNPCLTDSNEPCo26",
  },
  {
    id: "mtn-sts",
    name: "MTN Science & Technology Scholarship (STS)",
    sponsor: "MTN Foundation",
    level: ["Undergraduate"],
    courses: ["STEM / Engineering", "Medicine"],
    region: "Nationwide",
    coverage: "₦300,000 per year to graduation",
    eligibility: "300 level (400 level for Medicine) in public universities, polytechnics & colleges of education; CGPA 3.5/5.0+ for university STEM; 400 slots in 2026 (+100 medical)",
    deadline: "Check official page — 2026 window announced, closing date not stated",
    deadlineDate: null,
    url: "https://www.mtn.ng/scholarships/",
  },
  {
    id: "mtn-sbs",
    name: "MTN Scholarship for Blind Students (SBS)",
    sponsor: "MTN Foundation",
    level: ["Undergraduate"],
    courses: ["Any course"],
    region: "Nationwide",
    coverage: "₦300,000 per year (100 students)",
    eligibility: "Blind students at 200/300 level in public tertiary institutions; CGPA 2.5+ at university level",
    deadline: "Check official page",
    deadlineDate: null,
    url: "https://www.mtn.ng/scholarships/",
  },
  {
    id: "mtn-utme",
    name: "MTN Top 10 UTME Scholarship",
    sponsor: "MTN Foundation",
    level: ["Undergraduate"],
    courses: ["Any course"],
    region: "Nationwide",
    coverage: "₦300,000 per year from 100 level to graduation",
    eligibility: "Automatic — top 10 scorers in UTME as announced by JAMB; any course, public or private university",
    deadline: "No application — awarded automatically each year",
    deadlineDate: null,
    url: "https://www.mtn.ng/foundation/mtn-scholarships/",
  },
  {
    id: "seplat",
    name: "NNPC/Seplat JV National Undergraduate Scholarship",
    sponsor: "Seplat Energy",
    level: ["Undergraduate"],
    courses: ["STEM / Engineering", "Medicine", "Business / Management"],
    region: "Nationwide",
    coverage: "Yearly grant to graduation (amount not published)",
    eligibility: "200 level and above at federal/state universities; CGPA 3.5+; 5 O-Level credits incl. English & Maths in one sitting; 20 listed courses (Engineering, Geology, Medicine, Law, Computer Science, Accountancy, etc.)",
    deadline: "Check official page — 2026 round announced Feb 2026, closing date not stated",
    deadlineDate: null,
    url: "https://www.seplatenergy.com/",
  },
  {
    id: "totalenergies-nmss",
    name: "NNPC/TotalEnergies National Merit Scholarship (NMSS)",
    sponsor: "TotalEnergies / NNPC",
    level: ["Undergraduate", "Postgraduate"],
    courses: ["Any course"],
    region: "Nationwide",
    coverage: "Merit award (amount not published)",
    eligibility: "Merit-based since 2003 (39,000+ beneficiaries); check the live application sub-portal for current criteria and window",
    deadline: "Check official page",
    deadlineDate: null,
    url: "https://csr-ngscholarship.totalenergies.com/",
  },
  {
    id: "ptdf-iss",
    name: "PTDF In-Country Scholarship (ISS)",
    sponsor: "Petroleum Technology Development Fund",
    level: ["Undergraduate", "Postgraduate", "PhD"],
    courses: ["STEM / Engineering", "Business / Management"],
    region: "Nationwide",
    coverage: "Full in-country award in public universities",
    eligibility: "Undergrad: 200 level, oil/gas/energy/management courses, CGPA 2.4/5.0+; MSc/PhD: 2:2 minimum in oil/gas-related field; NIN required",
    deadline: "2026 window closed 5 Jun 2026 — check official page for next cycle",
    deadlineDate: null,
    url: "https://scholarship.ptdf.gov.ng/guidelines",
  },
  {
    id: "ptdf-overseas",
    name: "PTDF Overseas Postgraduate Scholarship",
    sponsor: "Petroleum Technology Development Fund",
    level: ["Postgraduate", "PhD"],
    courses: ["STEM / Engineering"],
    region: "International",
    coverage: "Flights, tuition, health insurance, living allowance",
    eligibility: "MSc: 2:1 minimum (2:2 with industry experience) + NYSC; PhD: 2:2 + good postgrad degree; partner universities in UK, Germany, France, Malaysia",
    deadline: "2026 window closed 27 Feb 2026 — check official page for next cycle",
    deadlineDate: null,
    url: "https://scholarship.ptdf.gov.ng/",
  },
  {
    id: "chevron-cnl",
    name: "NNPC/Chevron JV National University Scholarship",
    sponsor: "Chevron Nigeria (CNL)",
    level: ["Undergraduate"],
    courses: ["STEM / Engineering", "Medicine", "Business / Management"],
    region: "Nationwide",
    coverage: "Yearly grant (amount not published)",
    eligibility: "200 level full-time at accredited Nigerian universities; CGPA 3.5/5.0+; 6 O-Level credits in one sitting; 13 listed courses incl. Engineering, Computer Science, Law, Medicine",
    deadline: "2026 window closed 30 Jun 2026 — check official page for next cycle",
    deadlineDate: null,
    url: "https://www.chevron.com/nigeria",
  },
  {
    id: "agbami",
    name: "Agbami Scholarship (Star Deep Water Petroleum)",
    sponsor: "Chevron / Star",
    level: ["Undergraduate"],
    courses: ["Medicine", "STEM / Engineering"],
    region: "Nationwide",
    coverage: "Yearly grant",
    eligibility: "200 level; Medicine & Surgery, Dentistry, Pharmacy or Engineering; CGPA 3.5/5.0+; 6 O-Level credits in one sitting",
    deadline: "2026 window closed 17 Jan 2026 — check official page for next cycle",
    deadlineDate: null,
    url: "https://www.ormng.com/agbamiawards",
  },
  {
    id: "addax",
    name: "Addax/NNPC Scholarship",
    sponsor: "Addax Petroleum / NNPC",
    level: ["Undergraduate"],
    courses: ["Any course"],
    region: "Rivers / Akwa Ibom / Imo",
    coverage: "Yearly grant",
    eligibility: "100 level full-time; 5 O-Level credits incl. English & Maths in one sitting; residents of Addax host communities in Rivers, Akwa Ibom and Imo",
    deadline: "Check official page — typically opens Aug–Sep",
    deadlineDate: null,
    url: "https://candidate.scholastica.ng/schemes/addaxscholarship",
  },
  {
    id: "renaissance",
    name: "NNPC–Renaissance JV University Scholarship",
    sponsor: "Renaissance Africa / NNPC",
    level: ["Undergraduate"],
    courses: ["Any course"],
    region: "Nationwide",
    coverage: "Yearly grant",
    eligibility: "Nigerian full-time undergraduates at accredited universities, 200 level; NOT on any other oil & gas scholarship; host-area award for Bayelsa, Delta, Imo, Rivers indigenes",
    deadline: "Check official page",
    deadlineDate: null,
    url: "https://renaissanceafrica.com/sustainability/education",
  },
  {
    id: "fsb",
    name: "Federal Government / FSB Nigerian Award",
    sponsor: "Federal Scholarship Board",
    level: ["Undergraduate", "Postgraduate"],
    courses: ["Any course"],
    region: "Nationwide",
    coverage: "Federal award (amount varies by cycle)",
    eligibility: "Check the live advert when a cycle is announced — applications are free and only announced on the official FSB page",
    deadline: "Check official page — no live cycle announced at last check",
    deadlineDate: null,
    url: "https://education.gov.ng/",
  },
  {
    id: "chevening",
    name: "Chevening Scholarship (UK)",
    sponsor: "UK Government",
    level: ["Postgraduate"],
    courses: ["Any course"],
    region: "International",
    coverage: "Full master's — tuition, flights, stipend, insurance",
    eligibility: "Nigerian citizen with leadership potential; 2+ years work experience; apply to UK university separately",
    deadline: "2027/28 round closed Oct 2026 — next round expected ~Aug 2027",
    deadlineDate: null,
    url: "https://www.chevening.org/scholarship/nigeria/",
  },
  {
    id: "csc-shared",
    name: "Commonwealth Shared Scholarships (UK)",
    sponsor: "Commonwealth Scholarship Commission",
    level: ["Postgraduate"],
    courses: ["Any course"],
    region: "International",
    coverage: "Full master's — tuition + £1,712/month (£2,000 in London) + flights",
    eligibility: "Nigerian citizen resident in Nigeria; 2:1 or 2:2 + postgrad; must show you cannot afford UK study; approved courses at participating UK universities",
    deadline: "8 Dec 2026, 16:00 GMT",
    deadlineDate: "2026-12-08",
    url: "https://cscuk.fcdo.gov.uk/scholarships/commonwealth-shared-scholarships/",
  },
  {
    id: "csc-masters",
    name: "Commonwealth Master's Scholarships (nominated)",
    sponsor: "Commonwealth Scholarship Commission",
    level: ["Postgraduate"],
    courses: ["Any course"],
    region: "International",
    coverage: "Full master's — tuition, stipend, flights",
    eligibility: "Nigerian citizen; must apply via a national nominating agency as well as CSC Central",
    deadline: "2027/28 round closed 20 Oct 2026 — next round expected ~Sep 2027",
    deadlineDate: null,
    url: "https://cscuk.fcdo.gov.uk/scholarships/",
  },
  {
    id: "daad-epos",
    name: "DAAD EPOS Scholarships (Germany)",
    sponsor: "DAAD",
    level: ["Postgraduate", "PhD"],
    courses: ["Any course"],
    region: "International",
    coverage: "Tuition waived; €992/month (master's), €1,300/month (PhD) + flights & insurance",
    eligibility: "Bachelor's (usually 4 years) + 2 years professional experience; apply to the course, not DAAD; 30+ English-taught programmes",
    deadline: "Course-specific — check each course's deadline",
    deadlineDate: null,
    url: "https://www.daad.de/en/study-and-research/online-databases/list.html",
  },
  {
    id: "fulbright",
    name: "Fulbright Foreign Student Program (USA)",
    sponsor: "U.S. Department of State",
    level: ["PhD"],
    courses: ["Any course"],
    region: "International",
    coverage: "Flights, stipend, housing, insurance, books",
    eligibility: "Doctoral students at least 2 years into a PhD at a Nigerian university; TOEFL 90+; master's and first-degree holders are NOT eligible for this route",
    deadline: "Check embassy page — 2026 round closed 1 Jun",
    deadlineDate: null,
    url: "https://ng.usembassy.gov/the-fulbright-foreign-student-program/",
  },
  {
    id: "mext",
    name: "Japanese Government (MEXT) Scholarship",
    sponsor: "Government of Japan",
    level: ["Undergraduate", "Postgraduate"],
    courses: ["Any course"],
    region: "International",
    coverage: "Tuition waived, monthly allowance, return flight",
    eligibility: "Apply through the Japanese Embassy in Nigeria (embassy route) or a Japanese university (university route); age and grades checked at application",
    deadline: "Check embassy page — 2027 embassy round closed 8 Jun 2026",
    deadlineDate: null,
    url: "https://www.studyinjapan.go.jp/en/planning/scholarship/",
  },
  {
    id: "eiffel",
    name: "France Excellence Eiffel Scholarship",
    sponsor: "Campus France",
    level: ["Postgraduate", "PhD"],
    courses: ["Any course"],
    region: "International",
    coverage: "€1,200/month (master's) + travel & health cover",
    eligibility: "Your French university applies for you — contact the university well before its internal deadline",
    deadline: "Universities submit by 6 Jan 2027",
    deadlineDate: "2027-01-06",
    url: "https://www.campusfrance.org/en/eiffel-excellence-scholarships",
  },
  {
    id: "erasmus",
    name: "Erasmus Mundus Joint Masters",
    sponsor: "European Commission",
    level: ["Postgraduate"],
    courses: ["Any course"],
    region: "International",
    coverage: "Full joint master's across European universities",
    eligibility: "Open to Nigerian graduates; each consortium sets its own rules and closing date (often Oct–Jan)",
    deadline: "Course-specific — check each programme",
    deadlineDate: null,
    url: "https://erasmus-plus.ec.europa.eu/",
  },
  {
    id: "swedish",
    name: "Swedish Institute Scholarship for Global Professionals",
    sponsor: "Swedish Institute",
    level: ["Postgraduate"],
    courses: ["STEM / Engineering", "Business / Management"],
    region: "International",
    coverage: "Full tuition + SEK 12,000/month + travel grant",
    eligibility: "Nigeria is an eligible country; apply to master's programmes by 15 Jan 2027, then the scholarship 8–24 Feb 2027",
    deadline: "15 Jan 2027 (university application), then 8–24 Feb 2027 (scholarship)",
    deadlineDate: "2027-01-15",
    url: "https://si.se/en/apply/scholarships/swedish-institute-scholarship-for-global-professionals/",
  },
  {
    id: "mastercard",
    name: "Mastercard Foundation Scholars Program",
    sponsor: "Mastercard Foundation",
    level: ["Undergraduate", "Postgraduate", "PhD"],
    courses: ["Any course"],
    region: "International",
    coverage: "Full support via partner universities",
    eligibility: "Apply through a participating partner university or institution — each partner sets its own application stages and deadlines",
    deadline: "Partner-specific — check your university",
    deadlineDate: null,
    url: "https://mastercardfdn.org/programs/education/",
  },
];

const COURSE_FILTERS = ["Any course", "STEM / Engineering", "Medicine", "Business / Management", "Arts / Humanities"];
const REGION_FILTERS = ["Nationwide", "International", "Rivers / Akwa Ibom / Imo"];

function ScholarshipsPage() {
  const { user } = useAuth();
  const [level, setLevel] = useState<string>("All");
  const [course, setCourse] = useState<string>("All");
  const [region, setRegion] = useState<string>("All");
  const [upcoming, setUpcoming] = useState(false);
  const [profileNote, setProfileNote] = useState("");

  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase.from("profiles").select("level").eq("id", user.id).maybeSingle();
      const lv = (data as { level?: string | null } | null)?.level ?? "";
      if (lv.includes("100") || lv.includes("200") || lv.includes("300") || lv.includes("400") || lv.includes("500") || lv.includes("600")) {
        setLevel("Undergraduate");
        setProfileNote("Matched to your profile level: Undergraduate.");
      } else if (lv.includes("Master") || lv.includes("PG") || lv.includes("Post")) {
        setLevel("Postgraduate");
        setProfileNote("Matched to your profile level: Postgraduate.");
      } else if (lv.includes("PhD") || lv.includes("Doctor")) {
        setLevel("PhD");
        setProfileNote("Matched to your profile level: PhD.");
      }
    })().catch(() => {});
  }, [user]);

  const results = useMemo(() => {
    let list = SCHOLARSHIPS.filter((s) => {
      if (level !== "All" && !s.level.includes(level as Level)) return false;
      if (course !== "All" && !s.courses.includes(course) && !s.courses.includes("Any course")) return false;
      if (region !== "All" && s.region !== region) return false;
      if (upcoming && !(s.deadlineDate && new Date(s.deadlineDate) > TODAY)) return false;
      return true;
    });
    list = [...list].sort((a, b) => {
      const ad = a.deadlineDate ? new Date(a.deadlineDate).getTime() : Number.MAX_SAFE_INTEGER;
      const bd = b.deadlineDate ? new Date(b.deadlineDate).getTime() : Number.MAX_SAFE_INTEGER;
      return ad - bd;
    });
    return list;
  }, [level, course, region, upcoming]);

  const clearAll = () => { setLevel("All"); setCourse("All"); setRegion("All"); setUpcoming(false); };

  const chip = (active: boolean) => `min-h-[44px] rounded-full border px-4 py-2 text-xs font-semibold ${active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card"}`;
  const selectCls = "min-h-[44px] rounded-xl border border-border bg-card px-3 py-2 text-sm w-full";

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-4 sm:px-6 pt-16 pb-20">
        <div className="text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-1.5 text-xs text-muted-foreground"><GraduationCap className="h-3 w-3 text-primary" /> Scholarship finder — checked against each funder's page</div>
          <h1 className="font-display text-4xl font-semibold md:text-5xl">Scholarships</h1>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">Nigerian and international scholarships, checked against each funder&apos;s own page. If a deadline isn&apos;t published, we say so — always confirm on the official page before you apply.</p>
          {profileNote && <p className="mt-2 text-xs text-primary">{profileNote} <Link to="/profile" className="underline">Update your level</Link></p>}
        </div>

        <div className="mt-8 rounded-3xl border border-border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="text-xs text-muted-foreground">Level</label>
              <select aria-label="Level" value={level} onChange={(e) => setLevel(e.target.value)} className={selectCls}>
                <option value="All">All levels</option>
                <option value="Undergraduate">Undergraduate</option>
                <option value="Postgraduate">Postgraduate</option>
                <option value="PhD">PhD</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">Course / department</label>
              <select aria-label="Course / department" value={course} onChange={(e) => setCourse(e.target.value)} className={selectCls}>
                <option value="All">All courses</option>
                {COURSE_FILTERS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground">State / region</label>
              <select aria-label="State / region" value={region} onChange={(e) => setRegion(e.target.value)} className={selectCls}>
                <option value="All">All regions</option>
                {REGION_FILTERS.map((r) => <option key={r} value={r}>{r}</option>)}
                <option value="International">International</option>
              </select>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => setUpcoming((u) => !u)} className={chip(upcoming)}>Upcoming deadlines only</button>
            <button onClick={clearAll} className={chip(false)}>Clear filters</button>
          </div>
        </div>

        <p className="mt-4 text-xs text-muted-foreground">{results.length} of {SCHOLARSHIPS.length} scholarships shown · sorted by nearest deadline</p>

        {results.length === 0 ? (
          <div className="mt-4 rounded-3xl border border-border bg-card p-8 text-center">
            <SearchX className="h-8 w-8 mx-auto text-muted-foreground" />
            <h2 className="mt-3 font-display text-xl font-semibold">No matches for these filters</h2>
            <p className="mt-1 text-sm text-muted-foreground">Try clearing the filters to see the full verified list.</p>
            <button onClick={clearAll} className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold">Clear filters — show all</button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {results.map((s) => {
              const daysLeft = s.deadlineDate ? Math.ceil((new Date(s.deadlineDate).getTime() - TODAY.getTime()) / 86400000) : null;
              return (
                <article key={s.id} className="rounded-3xl border border-border bg-card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex-1 min-w-[200px]">
                      <span className="text-[11px] uppercase tracking-widest text-primary">{s.sponsor}</span>
                      <h2 className="mt-1 font-display text-lg font-semibold">{s.name}</h2>
                    </div>
                    <span className="rounded-full border border-border px-3 py-1 text-[11px]">{s.region}</span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {s.level.map((l) => <span key={l} className="rounded-full bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-400">{l}</span>)}
                    {s.courses.map((c) => <span key={c} className="rounded-full bg-amber-500/15 px-2.5 py-1 text-[11px] font-semibold text-amber-400">{c}</span>)}
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground"><span className="font-semibold text-foreground">Covers: </span>{s.coverage}</p>
                  <p className="mt-1 text-sm text-muted-foreground"><span className="font-semibold text-foreground">Who: </span>{s.eligibility}</p>
                  <p className="mt-1 text-sm text-muted-foreground inline-flex items-center gap-1.5 flex-wrap"><CalendarClock className="h-3.5 w-3.5 shrink-0" /> <span className="font-semibold text-foreground">Deadline:</span> {s.deadline}{daysLeft !== null && daysLeft >= 0 && daysLeft <= 60 ? ` · ${daysLeft} days left` : ""}</p>
                  <a href={s.url} target="_blank" rel="noreferrer" className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-primary text-primary-foreground px-5 py-2.5 text-sm font-semibold">Official page <ExternalLink className="h-4 w-4" /></a>
                </article>
              );
            })}
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
