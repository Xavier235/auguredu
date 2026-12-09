import { useEffect, useRef, useState } from "react";
import { resolveAvatarUrl, cacheBustAvatarUrl } from "@/lib/avatar";
import { ArrowUp, Loader2, Crown, Paperclip, Camera, X, ImageOff, Copy, Check } from "lucide-react";
import type { Role } from "@/lib/roles";
import { copyText } from "@/lib/clipboard";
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
  const cls = size === "sm" ? "h-8 w-8 text-[10px]" : size === "lg" ? "h-12 w-12 text-sm" : "h-11 w-11 text-[11px]";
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
    <div className="flex min-w-0 max-w-full items-center gap-2.5 overflow-hidden border-b border-border px-3 py-2.5">
      {onProfileClick ? (
        <button
          type="button"
          onClick={onProfileClick}
          aria-label={`View ${name} profile`}
          className="flex min-h-[44px] min-w-0 flex-1 items-center gap-2.5 rounded-full p-0.5 text-left transition-colors hover:bg-accent/40 active:bg-accent/60"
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
  imageUrl,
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
  imageUrl?: string | null;
  groupedBefore?: boolean;
  groupedAfter?: boolean;
  showTime?: boolean;
  onProfileClick?: () => void;
}) {
  const showAvatar = !mine && !groupedBefore;
  const [lightbox, setLightbox] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);
  const hasBody = (body ?? "").trim().length > 0;
  const radius = mine
    ? `rounded-[20px] ${groupedBefore ? "rounded-tr-[6px]" : ""} ${groupedAfter ? "rounded-br-[6px]" : ""}`
    : `rounded-[20px] ${groupedBefore ? "rounded-tl-[6px]" : ""} ${groupedAfter ? "rounded-bl-[6px]" : ""}`;
  return (
    <div className={`flex w-full min-w-0 max-w-full items-end gap-1.5 ${mine ? "justify-end" : "justify-start"}`}>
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
      <div className="flex min-w-0 max-w-[85%] flex-col sm:max-w-[72%] min-w-0">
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
          {imageUrl ? (
            imgBroken ? (
              <div className="flex max-w-[240px] items-center gap-2 rounded-xl bg-black/20 px-3 py-2 text-xs opacity-80">
                <ImageOff className="h-4 w-4 shrink-0" /> Image unavailable
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setLightbox(true)}
                aria-label="View photo full size"
                className="mb-1.5 block overflow-hidden rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-white/70"
              >
                <img
                  src={imageUrl}
                  alt="Shared photo"
                  loading="lazy"
                  decoding="async"
                  onError={() => setImgBroken(true)}
                  className="h-auto max-h-[320px] w-full max-w-full rounded-xl object-cover"
                />
              </button>
            )
          ) : null}
          {hasBody ? (
            <div
              className="min-w-0 select-text whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
              style={{ WebkitTouchCallout: "default" } as React.CSSProperties}
            >
              {body}
            </div>
          ) : !imageUrl ? (
            <div
              className="min-w-0 select-text whitespace-pre-wrap break-words [overflow-wrap:anywhere]"
              style={{ WebkitTouchCallout: "default" } as React.CSSProperties}
            >
              {body}
            </div>
          ) : null}
          {hasBody ? (
            <div className="mt-1.5 flex items-center justify-end">
              <CopyButton text={body} mine={mine} />
            </div>
          ) : null}
          {lightbox && imageUrl ? (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Photo"
              onClick={() => setLightbox(false)}
              className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4"
            >
              <button
                type="button"
                aria-label="Close photo"
                onClick={() => setLightbox(false)}
                className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
              >
                <X className="h-5 w-5" />
              </button>
              <img
                src={imageUrl}
                alt="Shared photo full size"
                onClick={(e) => e.stopPropagation()}
                className="max-h-[90vh] max-w-full rounded-xl object-contain"
                onError={() => setImgBroken(true)}
              />
            </div>
          ) : null}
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

function CopyButton({ text, mine }: { text: string; mine: boolean }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = async () => {
    const ok = await copyText(text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };
  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={copied ? "Copied" : "Copy message"}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium transition-all ${
        copied
          ? "bg-emerald-500/20 text-emerald-300"
          : mine
            ? "bg-white/15 text-white/85 hover:bg-white/25"
            : "bg-white/10 text-gray-300 hover:bg-white/15"
      }`}
    >
      {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
      <span>{copied ? "Copied" : "Copy"}</span>
    </button>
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
    <div className="-mx-1 flex w-full max-w-full gap-1.5 overflow-x-auto px-1 py-1">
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
  onImageSelect,
  imagePreview,
  onClearImage,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  sending: boolean;
  placeholder: string;
  /** Optional: image button (paperclip/camera) next to the text input. */
  onImageSelect?: (file: File) => void;
  /** Pending photo preview shown above the input row. */
  imagePreview?: { url: string; name: string } | null;
  onClearImage?: () => void;
}) {
  const taRef = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [value]);

  const canSend = value.trim().length > 0 || !!imagePreview;

  return (
    <div className="sticky bottom-0 z-10 w-full min-w-0 max-w-full border-t border-white/10 bg-[#0B141A]/95 px-2 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-3">
      {imagePreview ? (
        <div className="mb-2 flex items-center gap-2 rounded-2xl bg-[#202C33] p-2">
          <img
            src={imagePreview.url}
            alt={imagePreview.name}
            className="h-14 w-14 shrink-0 rounded-xl object-cover"
          />
          <span className="min-w-0 flex-1 truncate text-xs text-gray-300">
            {imagePreview.name}
          </span>
          <button
            type="button"
            onClick={onClearImage}
            aria-label="Remove photo"
            className="shrink-0 rounded-full p-1.5 text-gray-300 hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : null}
      <div className="flex w-full min-w-0 max-w-full items-center gap-1.5 sm:gap-2">
        {onImageSelect ? (
          <>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              aria-label="Choose a photo"
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) onImageSelect(f);
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={sending}
              aria-label="Send a photo"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"
            >
              <Paperclip className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={sending}
              aria-label="Take or choose a photo"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-gray-300 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"
            >
              <Camera className="h-5 w-5" />
            </button>
          </>
        ) : null}
        <div className="flex min-h-[44px] min-w-0 flex-1 items-center rounded-full bg-[#202C33] px-3 sm:px-4">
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
            className="max-h-[120px] min-w-0 w-full resize-none bg-transparent py-2.5 text-base leading-relaxed text-gray-100 outline-none placeholder:text-gray-400"
          />
        </div>
        <button
          onClick={onSend}
          disabled={sending || !canSend}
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
