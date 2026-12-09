import { useEffect, useRef, useState } from "react";
import { resolveAvatarUrl, cacheBustAvatarUrl } from "@/lib/avatar";
import { ArrowUp, Loader2, Crown } from "lucide-react";
import type { Role } from "@/lib/roles";
function roleBadgeClass(role: Role): string {
  if (role === "Creator") return "border-amber-400/50 bg-amber-400/15 text-amber-300";
  if (role === "Lecturer") return "border-violet-400/40 bg-violet-400/10 text-violet-300";
  return "border-white/10 bg-white/5 text-white/60";
}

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

const AVATAR_COLORS = ["#00A884", "#0088CC", "#A033FF", "#F15C6D", "#F5A623", "#25D366", "#6C5CE7", "#E17055"];
export function avatarColorFor(name: string): string {
  let hash = 0;
  for (const ch of name || "?") hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function RoleBadge({ role, className = "" }: { role: Role; className?: string }) {
  if (role === "Student") return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${roleBadgeClass(role)} ${className}`}
    >
      {role === "Creator" ? <Crown className="h-3 w-3" /> : null}
      {role}
    </span>
  );
}

export function AvatarInitials({
  name,
  size = "md",
  avatarUrl,
  className = "",
}: {
  name: string;
  size?: "sm" | "md" | "lg";
  /** Raw avatar value from profiles: full URL (Google) OR bucket path. Resolved here. */
  avatarUrl?: string | null;
  className?: string;
}) {
  const initials = (name || "?")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");
  const [resolved, setResolved] = useState<string | null>(null);
  const [broken, setBroken] = useState(false);
  useEffect(() => {
    let alive = true;
    setBroken(false);
    if (!avatarUrl) { setResolved(null); return; }
    if (/^https?:\/\//i.test(avatarUrl)) {
      setResolved(cacheBustAvatarUrl(avatarUrl, avatarUrl));
      return;
    }
    resolveAvatarUrl(avatarUrl).then((u) => { if (alive) setResolved(u); });
    return () => { alive = false; };
  }, [avatarUrl]);
  const cls = size === "sm" ? "h-6 w-6 text-[9px]" : size === "lg" ? "h-12 w-12 text-sm" : "h-8 w-8 text-[11px]";
  if (resolved && !broken) {
    return (
      <span className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full font-bold text-white ${cls} ${className}`} style={{ background: avatarColorFor(name) }}>
        {initials || "?"}
        <img
          src={resolved}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          loading="lazy"
          decoding="async"
          onError={() => setBroken(true)}
        />
      </span>
    );
  }
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full font-bold text-white ${cls} ${className}`} style={{ background: avatarColorFor(name) }}>
      {initials || "?"}
    </span>
  );
}

export function ChatHeader({
  name,
  subtitle,
  avatarUrl,
  role,
  onProfileClick,
}: {
  name: string;
  subtitle?: string;
  avatarUrl?: string | null;
  role?: Role;
  onProfileClick?: () => void;
}) {
  return (
    <div className="flex items-center gap-2.5 border-b border-border px-3 py-2.5">
      {onProfileClick ? (
        <button
          type="button"
          onClick={onProfileClick}
          aria-label={`View ${name} profile`}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full p-0.5 text-left transition-colors hover:bg-accent/40 active:bg-accent/60"
        >
          <AvatarInitials name={name} avatarUrl={avatarUrl} />
          <span className="min-w-0">
            <span className="flex items-center gap-1.5 text-sm font-semibold leading-tight">
              <span className="truncate">{name}</span>
              {role ? <RoleBadge role={role} /> : null}
            </span>
            {subtitle && <span className="block truncate text-[11px] font-medium leading-tight text-primary">{subtitle}</span>}
            {role === "Creator" && <span className="block truncate text-[10px] font-medium leading-tight text-amber-300">Founder of AugurEdu</span>}
            <span className="flex items-center gap-1.5 text-[11px] leading-tight text-muted-foreground">
              <span className="inline-block h-2 w-2 rounded-full bg-green-500" />
              Active now
            </span>
          </span>
        </button>
      ) : (
        <>
          <AvatarInitials name={name} avatarUrl={avatarUrl} />
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-sm font-semibold leading-tight">
              <span className="truncate">{name}</span>
              {role ? <RoleBadge role={role} /> : null}
            </p>
            {subtitle && <p className="truncate text-[11px] font-medium leading-tight text-primary">{subtitle}</p>}
            {role === "Creator" && <p className="truncate text-[10px] font-medium leading-tight text-amber-300">Founder of AugurEdu</p>}
            <p className="flex items-center gap-1.5 text-[11px] leading-tight text-muted-foreground">
              <span className="inline-block h-2 w-2 rounded-full bg-green-500" />
              Active now
            </p>
          </div>
        </>
      )}
    </div>
  );
}

export function ChatBubble({
  mine,
  name,
  body,
  time,
  avatarUrl,
  groupedBefore = false,
  groupedAfter = false,
  showTime = true,
  onProfileClick,
}: {
  mine: boolean;
  name?: string;
  body: string;
  time: string;
  avatarUrl?: string | null;
  groupedBefore?: boolean;
  groupedAfter?: boolean;
  showTime?: boolean;
  onProfileClick?: () => void;
}) {
  const showAvatar = !mine && !groupedBefore;
  const radius = mine
    ? `rounded-[20px] ${groupedBefore ? "rounded-tr-[6px]" : ""} ${groupedAfter ? "rounded-br-[6px]" : ""}`
    : `rounded-[20px] ${groupedBefore ? "rounded-tl-[6px]" : ""} ${groupedAfter ? "rounded-bl-[6px]" : ""}`;
  return (
    <div className={`flex items-end gap-1.5 ${mine ? "justify-end" : "justify-start"}`}>
      {showAvatar ? (
        onProfileClick ? (
          <button
            type="button"
            onClick={onProfileClick}
            aria-label={name ? `View ${name} profile` : "View profile"}
            className="shrink-0 rounded-full outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-primary"
          >
            <AvatarInitials name={name ?? "?"} size="sm" avatarUrl={avatarUrl} />
          </button>
        ) : (
          <AvatarInitials name={name ?? "?"} size="sm" avatarUrl={avatarUrl} />
        )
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
            onProfileClick ? (
              <button
                type="button"
                onClick={onProfileClick}
                aria-label={`View ${name} profile`}
                className="mb-0.5 text-left text-[11px] font-semibold text-gray-300 underline-offset-2 hover:underline"
              >
                {name}
              </button>
            ) : (
              <div className="mb-0.5 text-[11px] font-semibold text-gray-300">{name}</div>
            )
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
    <div className="sticky bottom-0 z-10 border-t border-white/10 bg-[#0B141A]/95 px-3 py-2.5 backdrop-blur-md">
      <div className="flex items-center gap-2">
        <div className="flex min-h-[44px] flex-1 items-center rounded-full bg-[#202C33] px-4">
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
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#00A884] text-[#06251F] shadow-lg shadow-[#00A884]/25 transition-transform hover:scale-105 disabled:opacity-40 disabled:hover:scale-100"
        >
          {sending ? <Loader2 className="h-4.5 w-4.5 animate-spin" /> : <ArrowUp className="h-5 w-5" />}
        </button>
      </div>

    </div>
  );
}

/** Thin styled scrollbar for chat panes. */
export const CHAT_SCROLL_CLASS = "chat-scroll overflow-y-auto";
