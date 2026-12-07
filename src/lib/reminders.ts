/**
 * Local push reminders for study + predictions.
 * Uses the Notification API + PWA service worker (registration.showNotification).
 * Works while Augur is open / recently used as an installed app.
 * True closed-app Web Push would need a server VAPID key + push service —
 * this local scheduler is the no-backend path and works offline.
 */
import { toast } from "sonner";

export type ReminderKind = "study" | "prediction" | "custom";

export type Reminder = {
  id: string;
  title: string;
  body: string;
  time: string; // "HH:MM" local
  days: number[]; // 0=Sunday … 6=Saturday
  enabled: boolean;
  kind: ReminderKind;
  url: string;
};

const KEY = "auguredu_reminders_v1";
const FIRED_KEY = "auguredu_reminder_fired_v1";
const TIMETABLE_KEY = "auguredu_timetable_v1";
export const DAILY_QUIZ_REMINDER_ID = "daily-quiz";

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {}
}


// ---- Server sync for real Web Push (fire-and-forget) ----
async function syncToServer(list: Reminder[]) {
  try {
    const mod: any = await import("@/lib/push.functions");
    if (mod?.syncReminders) {
      await mod.syncReminders({ data: { reminders: list.map((x) => ({ title: x.title, body: x.body, time: x.time, days: x.days, enabled: x.enabled, kind: x.kind })) } });
    }
  } catch {}
}

export function loadReminders(): Reminder[] {
  try {
    const raw = safeGet(KEY);
    const list = raw ? (JSON.parse(raw) as Reminder[]) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
export function saveReminders(list: Reminder[]) {
  safeSet(KEY, JSON.stringify(list));
  if (typeof window !== 'undefined') syncToServer(list);
}
export function upsertReminder(r: Reminder) {
  const list = loadReminders();
  const i = list.findIndex((x) => x.id === r.id);
  if (i >= 0) list[i] = r;
  else list.push(r);
  saveReminders(list);
}
export function deleteReminder(id: string) {
  saveReminders(loadReminders().filter((r) => r.id !== id));
}
export function setReminderEnabled(id: string, enabled: boolean) {
  const list = loadReminders().map((r) => (r.id === id ? { ...r, enabled } : r));
  saveReminders(list);
}

export function getPermission(): NotificationPermission | "unsupported" {
  if (!("Notification" in window)) return "unsupported";
  return Notification.permission;
}

export async function requestPermission(): Promise<boolean> {
  if (!("Notification" in window)) {
    toast.error("Notifications not supported on this browser.");
    return false;
  }
  if (Notification.permission === "granted") return true;
  try {
    const p = await Notification.requestPermission();
    return p === "granted";
  } catch {
    return false;
  }
}

export function hasTimetableSlots(): boolean {
  try {
    const raw = safeGet(TIMETABLE_KEY);
    const slots = raw ? JSON.parse(raw) : [];
    return Array.isArray(slots) && slots.length > 0;
  } catch {
    return false;
  }
}

export async function showReminderNotification(r: { title: string; body: string; url?: string }) {
  const url = r.url || "/timetable";
  const tag = `augur-${Date.now()}`;
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(r.title, {
          body: r.body,
          icon: "/icon-192.png",
          badge: "/icon-192.png",
          tag,
          data: { url },
        });
        return;
      }
    }
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification(r.title, { body: r.body, icon: "/icon-192.png", tag, data: { url } as any });
      return;
    }
    toast(r.title, { description: r.body, duration: 6000 });
  } catch {
    toast(r.title, { description: r.body, duration: 6000 });
  }
}

export async function sendTestNotification() {
  const ok = await requestPermission();
  if (!ok) {
    toast.error("Notifications are blocked. Allow them in browser settings.");
    return;
  }
  await showReminderNotification({
    title: "Augur reminders on",
    body: "Study and prediction reminders will pop up here.",
    url: "/settings",
  });
  toast.success("Test notification sent");
}

/** Seed defaults: daily quiz + prediction check + timetable auto-follow. */
export function ensureDefaultReminders() {
  const list = loadReminders();
  if (list.length > 0) return list;
  const defaults: Reminder[] = [
    {
      id: DAILY_QUIZ_REMINDER_ID,
      title: "Time for a quick quiz",
      body: "10 questions, 2 minutes. Keep the streak going.",
      time: "07:00",
      days: [1, 2, 3, 4, 5, 6, 0],
      enabled: true,
      kind: "study",
      url: "/quiz",
    },
    {
      id: "prediction-check",
      title: "Check your prediction",
      body: "Re-run the predictor when your results change.",
      time: "18:00",
      days: [0, 3],
      enabled: true,
      kind: "prediction",
      url: "/predictor",
    },
  ];
  saveReminders(defaults);
  return defaults;
}

function firedMap(): Record<string, string> {
  try {
    return safeGet(FIRED_KEY) ? (JSON.parse(safeGet(FIRED_KEY)!) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}
function localTodayKey(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function timeMatches(time: string, now: Date) {
  const [h, m] = time.split(":").map(Number);
  return h === now.getHours() && m === now.getMinutes();
}

/**
 * One scheduler tick: fires due reminders + timetable blocks.
 * Due = time matches current minute, day matches, not already fired today.
 */
export async function checkDueReminders(now = new Date()) {
  if (typeof window === "undefined") return;
  if (getPermission() !== "granted") return;
  const today = localTodayKey(now);
  const day = now.getDay();
  const fired = firedMap();
  let changed = false;

  const fire = async (key: string, title: string, body: string, url: string) => {
    if (fired[key] === today) return;
    fired[key] = today;
    changed = true;
    await showReminderNotification({ title, body, url });
  };

  for (const r of loadReminders()) {
    if (!r.enabled) continue;
    if (!r.days.includes(day)) continue;
    if (!timeMatches(r.time, now)) continue;
    await fire(`rem:${r.id}`, r.title, r.body, r.url);
  }

  // Timetable: follow user's study slots automatically.
  try {
    const raw = safeGet(TIMETABLE_KEY);
    const slots = raw ? JSON.parse(raw) : [];
    if (Array.isArray(slots)) {
      for (const s of slots) {
        if (s.day !== day) continue;
        if (!timeMatches(s.time, now)) continue;
        const title = `Study: ${s.subject}`;
        const body = s.goal ? `${s.goal} — ${s.time}` : `Starts at ${s.time}`;
        await fire(`slot:${s.id}`, title, body, "/timetable");
      }
    }
  } catch {}

  if (changed) safeSet(FIRED_KEY, JSON.stringify(fired));
}
