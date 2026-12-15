import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { pageMeta, canonical } from "@/lib/seo";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { CalendarDays, Plus, Trash2, Bell, BellRing } from "lucide-react";
import { getPermission, requestPermission } from "@/lib/reminders";
import { toast } from "sonner";

export const Route = createFileRoute("/timetable")({
  head: () => ({
    meta: pageMeta({
      title: "Weekly Study Timetable | Augur.edu",
      description: "Build your weekly study timetable with subjects and times. Saved on your device, tuned for JAMB/WAEC/NECO prep.",
      path: "/timetable",
    }),
    links: canonical("/timetable"),
  }),
  component: TimetablePage,
});

const KEY = "auguredu_timetable_v1";
const DAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];

type Slot = { id: string; day: number; subject: string; time: string; goal: string };

function load(): Slot[] { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } }

function TimetablePage() {
  const [slots, setSlots] = useState<Slot[]>([]);
  const [day, setDay] = useState(0);
  const [subject, setSubject] = useState("");
  const [time, setTime] = useState("07:00");
  const [goal, setGoal] = useState("");

  useEffect(() => { setSlots(load()); }, []);
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify(slots)); } catch {} }, [slots]);

  const add = () => {
    if (!subject.trim()) return;
    setSlots(s => [...s, { id: `${Date.now()}`, day, subject: subject.trim(), time, goal: goal.trim() || "Study block" }]);
    setSubject(""); setGoal("");
  };

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-4 sm:px-6 pt-16 pb-20">
        <div className="text-center">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full glass px-4 py-1.5 text-xs text-muted-foreground"><CalendarDays className="h-3 w-3 text-primary" /> Weekly planner · saved on your device</div>
          <h1 className="break-words font-display text-[clamp(1.9rem,7vw,3rem)] font-semibold leading-tight">Study <span className="text-gradient">timetable</span></h1>
          <p className="mx-auto mt-4 max-w-xl text-muted-foreground">Add subjects and times per day. Pair blocks with the Quiz and course notes for exam prep.</p>
        </div>

        <div className="glass mt-10 rounded-3xl p-6">
          <div className="flex flex-wrap gap-3 items-end">
            <select aria-label="Day" value={day} onChange={e => setDay(Number(e.target.value))} className="min-h-[44px] rounded-full border border-border bg-background/60 px-4 py-2.5 text-sm">{DAYS.map((d,i) => <option key={d} value={i}>{d}</option>)}</select>
            <input aria-label="Subject" value={subject} onChange={e => setSubject(e.target.value)} placeholder="Subject e.g. Mathematics" className="min-h-[44px] min-w-0 flex-1 rounded-full border border-border bg-background/60 px-4 py-2.5 text-sm outline-none focus:border-cyan-300/50" />
            <input aria-label="Time" type="time" value={time} onChange={e => setTime(e.target.value)} className="min-h-[44px] rounded-full border border-border bg-background/60 px-4 py-2.5 text-sm" />
            <input aria-label="Goal" value={goal} onChange={e => setGoal(e.target.value)} placeholder="Goal e.g. Past questions" className="min-h-[44px] min-w-0 flex-1 rounded-full border border-border bg-background/60 px-4 py-2.5 text-sm outline-none focus:border-cyan-300/50" />
            <button onClick={add} className="btn-futur inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white"><Plus className="h-4 w-4" /> Add</button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><Bell className="h-3.5 w-3.5" /> Blocks remind you automatically at their times.</span>
            <button onClick={async () => { const ok = await requestPermission(); toast[ok ? "success" : "error"](ok ? "Reminders on — blocks will remind you" : "Notifications blocked — allow them in settings"); }} className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-[11px]"><BellRing className="h-3 w-3" /> {getPermission() === "granted" ? "Reminders on" : "Enable reminders"}</button>
          </div>
        </div>

        <div className="mt-8 grid min-w-0 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {DAYS.map((d, di) => (
            <div key={d} className="glass rounded-3xl p-5">
              <h2 className="font-display text-lg font-semibold">{d}</h2>
              <div className="mt-3 space-y-2">
                {slots.filter(s => s.day === di).sort((a,b) => a.time.localeCompare(b.time)).map(s => (
                  <div key={s.id} className="flex items-start justify-between gap-2 rounded-2xl border border-border/60 bg-surface/40 p-3">
                    <div><div className="text-sm font-medium">{s.subject}</div><div className="text-xs text-muted-foreground">{s.time} · {s.goal}</div></div>
                    <button onClick={() => setSlots(x => x.filter(y => y.id !== s.id))} aria-label="Delete slot" className="p-1 text-muted-foreground hover:text-rose-300"><Trash2 className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
                {slots.filter(s => s.day === di).length === 0 && <p className="text-xs text-muted-foreground">No blocks yet.</p>}
              </div>
            </div>
          ))}
        </div>

        <div className="glass mt-8 rounded-3xl p-6 text-center">
          <p className="text-sm text-muted-foreground">Study smarter: run the Predictor to see your target, then drill weak topics in the Quiz.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Link to="/quiz" className="btn-futur rounded-full px-4 sm:px-6 py-2.5 text-sm font-semibold text-white">Open quiz bank</Link>
            <Link to="/courses" className="rounded-full border border-border px-4 sm:px-6 py-2.5 text-sm">Find course notes</Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
