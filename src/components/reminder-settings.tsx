import { useEffect, useState } from "react";
import { Bell, BellRing, Plus, Trash2, ToggleLeft, ToggleRight, Send } from "lucide-react";
import { toast } from "sonner";
import {
  loadReminders,
  saveReminders,
  deleteReminder,
  setReminderEnabled,
  getPermission,
  requestPermission,
  sendTestNotification,
  ensureDefaultReminders,
  hasTimetableSlots,
  type Reminder,
  type ReminderKind,
} from "@/lib/reminders";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function ReminderSettings() {
  const [perm, setPerm] = useState<ReturnType<typeof getPermission>>("unsupported");
  const [items, setItems] = useState<Reminder[]>([]);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [time, setTime] = useState("07:00");
  const [kind, setKind] = useState<ReminderKind>("study");
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);

  const refresh = () => {
    setPerm(getPermission());
    setItems(loadReminders());
  };
  useEffect(() => {
    ensureDefaultReminders();
    refresh();
  }, []);

  const enable = async () => {
    const ok = await requestPermission();
    if (ok) toast.success("Notifications enabled");
    else toast.error("Notifications blocked — allow them in browser settings.");
    refresh();
  };

  const toggleDay = (d: number) => {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort()));
  };

  const add = () => {
    if (!title.trim() || days.length === 0) {
      toast.error("Add a title and pick at least one day.");
      return;
    }
    const r: Reminder = {
      id: `custom-${Date.now()}`,
      title: title.trim(),
      body: body.trim() || "Time to study.",
      time,
      days,
      enabled: true,
      kind,
      url: kind === "prediction" ? "/predictor" : "/quiz",
    };
    saveReminders([...loadReminders(), r]);
    setTitle("");
    setBody("");
    refresh();
    toast.success("Reminder added");
  };

  const granted = perm === "granted";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={`inline-flex items-center gap-1.5 text-sm font-medium ${
            granted ? "text-emerald-600 dark:text-emerald-300" : "text-amber-600 dark:text-amber-300"
          }`}
        >
          <Bell className="h-3.5 w-3.5" />
          {perm === "unsupported"
            ? "Not supported here"
            : granted
              ? "Notifications on"
              : perm === "denied"
                ? "Notifications blocked"
                : "Notifications off"}
        </span>
        {!granted && perm !== "unsupported" && (
          <button
            onClick={enable}
            className="btn-futur inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white"
          >
            <BellRing className="h-4 w-4" /> Enable reminders
          </button>
        )}
        {granted && (
          <button
            onClick={sendTestNotification}
            className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm"
          >
            <Send className="h-4 w-4" /> Send test
          </button>
        )}
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">
        In-app reminders fire while Augur is open. Timetable study blocks remind you automatically at their times.
        {hasTimetableSlots() ? " Your timetable has blocks — they will remind you." : " Add blocks on the Timetable page and they will remind you too."}
      </p>

      <div className="space-y-2">
        {items.map((r) => (
          <div
            key={r.id}
            className="flex items-start justify-between gap-3 rounded-2xl border border-border/60 bg-surface/40 p-3"
          >
            <div className="min-w-0">
              <div className="text-sm font-medium leading-tight">
                {r.title} <span className="text-muted-foreground">· {r.time}</span>
              </div>
              <div className="text-xs text-muted-foreground truncate">{r.body}</div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                {r.days.map((d) => DAY_NAMES[d]).join(", ")} · {r.kind}
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => {
                  setReminderEnabled(r.id, !r.enabled);
                  refresh();
                }}
                aria-label={r.enabled ? "Disable reminder" : "Enable reminder"}
                className="inline-flex min-h-11 min-w-11 items-center justify-center p-1 text-muted-foreground hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {r.enabled ? <ToggleRight className="h-6 w-6 text-primary" /> : <ToggleLeft className="h-6 w-6" />}
              </button>
              <button
                onClick={() => {
                  deleteReminder(r.id);
                  refresh();
                }}
                aria-label="Delete reminder"
                className="inline-flex min-h-11 min-w-11 items-center justify-center p-1 text-muted-foreground hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
        {items.length === 0 && <p className="text-xs text-muted-foreground">No reminders yet.</p>}
      </div>

      <div className="rounded-2xl border border-border/60 p-4 space-y-3">
        <p className="text-sm font-medium">Add a reminder</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <input aria-label="Reminder title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title e.g. Morning quiz"
            className="min-h-11 rounded-lg border border-border bg-background/60 px-4 py-2.5 text-sm outline-none focus:border-cyan-300/50 focus-visible:ring-2 focus-visible:ring-ring"
          />
          <input aria-label="Reminder time"
            type="time"
            value={time}
            onChange={(e) => setTime(e.target.value)}
            className="min-h-11 rounded-lg border border-border bg-background/60 px-4 py-2.5 text-sm outline-none focus:border-cyan-300/50 focus-visible:ring-2 focus-visible:ring-ring"
          />
          <input aria-label="Reminder note"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Note e.g. 10 questions before school"
            className="min-h-11 rounded-lg border border-border bg-background/60 px-4 py-2.5 text-sm outline-none focus:border-cyan-300/50 focus-visible:ring-2 focus-visible:ring-ring sm:col-span-2"
          />
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as ReminderKind)}
            className="min-h-11 rounded-lg border border-border bg-background/60 px-4 py-2.5 text-sm outline-none focus:border-cyan-300/50 focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Reminder type"
          >
            <option value="study">Study</option>
            <option value="prediction">Prediction</option>
            <option value="custom">Custom</option>
          </select>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {DAY_NAMES.map((n, d) => (
            <button
              key={n}
              onClick={() => toggleDay(d)}
              aria-pressed={days.includes(d)}
              className={`inline-flex min-h-11 items-center rounded-full px-4 py-2 text-xs border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                days.includes(d) ? "border-cyan-600/60 bg-cyan-400/15 text-cyan-800 dark:border-cyan-300/60 dark:text-white" : "border-border text-muted-foreground"
              }`}
            >
              {n}
            </button>
          ))}
        </div>
        <button
          onClick={add}
          className="btn-futur inline-flex min-h-11 items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white"
        >
          <Plus className="h-4 w-4" /> Add reminder
        </button>
      </div>
    </div>
  );
}
