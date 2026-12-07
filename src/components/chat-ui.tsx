import { useEffect, useRef } from "react";
import { ArrowUp, Camera, Loader2, Plus } from "lucide-react";

/** Shared Messenger-style pieces for campus chat panes. */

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

export function AvatarInitials({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  const initials = (name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  const cls = size === "sm" ? "h-6 w-6 text-[9px]" : "h-8 w-8 text-[11px]";
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full bg-[#3a4048] font-bold text-white ${cls}`}>
      {initials || "?"}
    </span>
  );
}

export function ChatHeader({ name, subtitle }: { name: string; subtitle?: string }) {
  return (
    <div className="flex items-center gap-2.5 border-b border-border px-3 py-2.5">
      <AvatarInitials name={name} />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold leading-tight">{name}</p>
        {subtitle && <p className="truncate text-[11px] font-medium leading-tight text-primary">{subtitle}</p>}
        <p className="flex items-center gap-1.5 text-[11px] leading-tight text-muted-foreground">
          <span className="inline-block h-2 w-2 rounded-full bg-green-500" />
          Active now
        </p>
      </div>
    </div>
  );
}

export function ChatBubble({
  mine,
  name,
  body,
  time,
  groupedBefore = false,
  groupedAfter = false,
  showTime = true,
}: {
  mine: boolean;
  name?: string;
  body: string;
  time: string;
  groupedBefore?: boolean;
  groupedAfter?: boolean;
  showTime?: boolean;
}) {
  const showAvatar = !mine && !groupedBefore;
  const radius = mine
    ? `rounded-[20px] ${groupedBefore ? "rounded-tr-[6px]" : ""} ${groupedAfter ? "rounded-br-[6px]" : ""}`
    : `rounded-[20px] ${groupedBefore ? "rounded-tl-[6px]" : ""} ${groupedAfter ? "rounded-bl-[6px]" : ""}`;
  return (
    <div className={`flex items-end gap-1.5 ${mine ? "justify-end" : "justify-start"}`}>
      {showAvatar ? (
        <AvatarInitials name={name ?? "?"} size="sm" />
      ) : (
        !mine && <span className="w-6 shrink-0" />
      )}
      <div className="flex max-w-[78%] flex-col">
        <div
          className={`px-3.5 py-2 text-sm leading-relaxed ${radius} ${
            mine
              ? "bg-gradient-to-br from-[#0084FF] to-[#A033FF] text-white"
              : "bg-[#2E3338] text-gray-100"
          }`}
        >
          {!mine && name && !groupedBefore && (
            <div className="mb-0.5 text-[11px] font-semibold text-gray-300">{name}</div>
          )}
          <div className="whitespace-pre-wrap break-words">{body}</div>
        </div>
        {showTime && (
          <span className={`mt-1 px-1 text-[10px] text-muted-foreground ${mine ? "text-right" : ""}`}>
            {time}
          </span>
        )}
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
          className="shrink-0 rounded-full bg-[#2E3338] px-3 py-1.5 text-xs font-medium text-gray-200 transition-colors hover:bg-[#3a4048]"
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
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label="Add"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#0084FF] transition-colors hover:bg-[#2E3338]"
        >
          <Plus className="h-5 w-5" />
        </button>
        <button
          type="button"
          aria-label="Camera"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#0084FF] transition-colors hover:bg-[#2E3338]"
        >
          <Camera className="h-5 w-5" />
        </button>
        <div className="flex min-h-[44px] flex-1 items-center rounded-full bg-[#2E3338] px-4">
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
            className="max-h-[120px] w-full resize-none bg-transparent py-2.5 text-base leading-relaxed text-gray-100 outline-none placeholder:text-gray-400"
          />
        </div>
        <button
          onClick={onSend}
          disabled={sending || !value.trim()}
          aria-label="Send message"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0084FF] text-white shadow-lg shadow-[#0084FF]/30 transition-transform hover:scale-105 disabled:opacity-50 disabled:hover:scale-100"
        >
          {sending ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <ArrowUp className="h-5 w-5" />}
        </button>
      </div>
      <p className="mt-1.5 text-center text-[10px] text-muted-foreground">Enter to send · Shift+Enter for a new line</p>
    </div>
  );
}

/** Thin styled scrollbar for chat panes. */
export const CHAT_SCROLL_CLASS = "chat-scroll overflow-y-auto";
