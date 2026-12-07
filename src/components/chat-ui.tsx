import { useEffect, useRef } from "react";
import { Loader2, Send } from "lucide-react";

/** Shared messenger-style pieces for campus chat panes. */

export function formatMsgTime(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const time = d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (sameDay) return time;
  return `${d.toLocaleDateString([], { month: "short", day: "numeric" })} · ${time}`;
}

export function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return "Today";
  const y = new Date(now);
  y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
}

export function AvatarInitials({ name }: { name: string }) {
  const initials = (name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  return (
    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/40 bg-primary/15 text-[10px] font-bold text-primary">
      {initials || "?"}
    </span>
  );
}

export function ChatBubble({
  mine,
  name,
  body,
  time,
}: {
  mine: boolean;
  name?: string;
  body: string;
  time: string;
}) {
  return (
    <div className={`flex gap-2 ${mine ? "justify-end" : "justify-start"}`}>
      {!mine && <AvatarInitials name={name ?? "?"} />}
      <div className="flex max-w-[80%] flex-col">
        <div
          className={`rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
            mine
              ? "rounded-br-md bg-gradient-to-br from-primary to-accent text-primary-foreground"
              : "rounded-bl-md border border-border bg-background/70"
          }`}
        >
          {!mine && name && <div className="mb-1 text-[11px] font-semibold text-primary">{name}</div>}
          <div className="whitespace-pre-wrap break-words">{body}</div>
        </div>
        <span className={`mt-1 text-[10px] text-muted-foreground ${mine ? "text-right" : ""}`}>{time}</span>
      </div>
    </div>
  );
}

export function DayDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 py-2">
      <span className="h-px flex-1 bg-border" />
      <span className="rounded-full border border-border bg-background/60 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
        {label}
      </span>
      <span className="h-px flex-1 bg-border" />
    </div>
  );
}

export function QuickReplies({
  items,
  onPick,
}: {
  items: string[];
  onPick: (text: string) => void;
}) {
  return (
    <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 py-1">
      {items.map((item) => (
        <button
          key={item}
          type="button"
          onClick={() => onPick(item)}
          className="shrink-0 rounded-full border border-primary/40 bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
        >
          {item}
        </button>
      ))}
    </div>
  );
}

export function ChatComposer({
  value,
  onChange,
  onSend,
  sending,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  sending: boolean;
  placeholder: string;
}) {
  const taRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [value]);

  return (
    <div className="sticky bottom-0 z-10 -mx-3 border-t border-border bg-background/90 px-3 pb-2 pt-2 backdrop-blur-md">
      <div className="flex items-end gap-2">
        <textarea
          ref={taRef}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              onSend();
            }
          }}
          placeholder={placeholder}
          rows={1}
          className="min-h-[56px] max-h-[120px] flex-1 resize-none rounded-2xl border border-border bg-background/80 px-4 py-3.5 text-base leading-relaxed outline-none transition-colors placeholder:text-muted-foreground/70 focus:border-primary"
        />
        <button
          onClick={onSend}
          disabled={sending || !value.trim()}
          aria-label="Send message"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent text-primary-foreground shadow-lg shadow-primary/25 transition-transform hover:scale-105 disabled:opacity-50 disabled:hover:scale-100"
        >
          {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
        </button>
      </div>
      <p className="mt-1.5 text-center text-[10px] text-muted-foreground">Enter to send · Shift+Enter for a new line</p>
    </div>
  );
}

/** Thin styled scrollbar for chat panes. */
export const CHAT_SCROLL_CLASS = "chat-scroll overflow-y-auto";
