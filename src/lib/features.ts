import {
  Zap, Gift, Wallet, BrainCircuit, GraduationCap, ClipboardList,
  Timer, TrendingUp, MessagesSquare, Flame, UserRound, BookOpen, Trophy,
} from "lucide-react";

export type Audience = "university" | "jamb" | "waec" | "neco" | "all";

export type FeatureEntry = {
  id: string;
  title: string;
  body: string;
  to: string;
  audience: Audience;
  since_version: string;
  icon: any;
};

function v(n: string): number {
  const m = String(n).match(/v?(\d+)/);
  return m ? parseInt(m[1], 10) : 0;
}

export const FEATURES: FeatureEntry[] = [
  { id: "quests", title: "Daily Quests", body: "Your own Quests tab: easy quests earn note points. Today's very hard quest (90%+) lets you choose 5,000 points or a month of Premium — just one. Quests adapt to your class and get harder as you improve.", to: "/quests", audience: "all", since_version: "v54", icon: Zap },
  { id: "claim", title: "Claim your reward", body: "Finish a hard quest and you get a notification. Tap it to choose your reward — 5,000 points or Premium for a month. One choice only.", to: "/quests", audience: "all", since_version: "v54", icon: Gift },
  { id: "quests-tab", title: "Quests tab", body: "Your quests, claim rewards, streaks and the monthly top-5 leaderboard in one place. Stay in the top 5 and keep 5,000 note points every month.", to: "/quests", audience: "all", since_version: "v57", icon: Trophy },
  { id: "beat-augur", title: "Beat Augur AI", body: "A timed battle: answer 10 questions and beat my score. Two halls — University hall and exam hall (JAMB · WAEC · NECO). Your hall follows \u201cWho are you studying as?\u201d. First win of the day pays 200 note points. You can't beat me — try.", to: "/beat-augur", audience: "all", since_version: "v57", icon: Zap },
  { id: "journey", title: "Your learning journey", body: "On Profile, Who are you studying as? tells Augur your track. Augur notices when you move and suggests a switch.", to: "/profile", audience: "all", since_version: "v56", icon: UserRound },
  { id: "timeline", title: "Your exam timeline", body: "WAEC, NECO, JAMB and university dates with countdowns — Augur counts down so you plan ahead.", to: "/timetable", audience: "all", since_version: "v56", icon: Timer },
  { id: "market", title: "Notes Marketplace", body: "Buy notes with points, or sell yours. Your wallet is bank-like: top up, withdraw, and request a note.", to: "/notes-market", audience: "all", since_version: "v40", icon: Wallet },
  { id: "buddy", title: "Study Buddy", body: "Your university tutor — knows your stage and courses.", to: "/chat", audience: "university", since_version: "v1", icon: BrainCircuit },
  { id: "professor", title: "Professor Augur", body: "Exam coach for JAMB, WAEC and NECO — drills, past-question patterns and 3-point checklist answers.", to: "/chat", audience: "all", since_version: "v1", icon: GraduationCap },
  { id: "cbt", title: "Exam simulator", body: "Timed CBT practice that feels like the real exam.", to: "/cbt", audience: "all", since_version: "v20", icon: ClipboardList },
  { id: "quiz", title: "Quiz JAMB / WAEC / NECO", body: "Timed drills, fresh questions on every retry.", to: "/quiz", audience: "all", since_version: "v20", icon: BookOpen },
  { id: "predictor", title: "Predictor & CGPA", body: "Honest admission chance in about 60 seconds, plus CGPA tools.", to: "/predictor", audience: "university", since_version: "v1", icon: TrendingUp },
  { id: "campus", title: "Campus chat", body: "Find classmates by @username and start group chats.", to: "/campus", audience: "all", since_version: "v1", icon: MessagesSquare },
  { id: "streaks", title: "Streaks & homework", body: "Deadlines, streaks and bonuses that keep you going.", to: "/study-plan", audience: "all", since_version: "v1", icon: Flame },
];

export function featuresForTrack(track: string): FeatureEntry[] {
  const t = String(track || "").toLowerCase();
  const isExam = ["jamb", "waec", "neco"].includes(t);
  const order = isExam ? ["quiz", "timeline", "quests", "claim", "quests-tab", "beat-augur", "journey", "cbt", "professor", "market", "campus", "streaks", "buddy"]
                     : ["quests", "claim", "quests-tab", "beat-augur", "journey", "timeline", "buddy", "market", "predictor", "campus", "streaks", "professor", "quiz", "cbt"];
  const wanted = new Set<string>(order);
  const sorted = FEATURES.filter((f) => wanted.has(f.id) && (f.audience === "all" || isExam ? f.audience === "all" || ["jamb", "waec", "neco", "all"].includes(f.audience) : f.audience === "university" || f.audience === "all"));
  const byId = new Map(sorted.map((f) => [f.id, f]));
  const out: FeatureEntry[] = [];
  for (const id of order) { const f = byId.get(id); if (f) out.push(f); }
  return out;
}

export function newSinceVersion(stored: string, current: string): FeatureEntry[] {
  return FEATURES.filter((f) => v(f.since_version) > v(stored || "v0") && v(f.since_version) <= v(current));
}
