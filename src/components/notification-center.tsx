import { useEffect, useRef, useState } from "react";
import { Bell, Check, Loader2, Trash2, X } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { notificationBodyText } from "@/lib/chat-notifications";

type Notif = {
  id: string;
  kind: string;
  title: string;
  body: string | null;
  href: string | null;
  read_at: string | null;
  created_at: string;
};

const KIND_STYLE: Record<string, string> = {
  payment: "border-amber-500/40 bg-amber-500/10 text-amber-300",
  xp: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  info: "border-primary/40 bg-primary/10 text-primary",
  chat: "border-cyan-500/40 bg-cyan-500/10 text-cyan-300",
  note_sale: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
  note_purchase: "border-violet-500/40 bg-violet-500/10 text-violet-300",
  security: "border-red-500/40 bg-red-500/10 text-red-300",
  quest_reward: "border-violet-500/40 bg-violet-500/10 text-violet-300",
  note_request: "border-amber-500/40 bg-amber-500/10 text-amber-300",
};

const KIND_LABEL: Record<string, string> = {
  payment: "Money",
  note_sale: "Note sold",
  note_purchase: "Note bought",
  security: "Safety",
  quest_reward: "Quest reward",
  note_request: "Note wanted",
  chat: "Chat",
  xp: "Points earned",
  study: "Study",
  info: "Update",
};

function isPaymentsActivity(n: Notif): boolean {
  return n.kind === "payment" || n.kind === "note_sale" || n.kind === "note_purchase" || n.kind === "security" || n.href === "/notes-market";
}

// Every notification deep-links to the exact place it is about.
function hrefFor(n: Notif): string | null {
  if (n.href) {
    const h = n.href;
    // Legacy hash deep-links -> full-screen thread route.
    const dm = h.match(/^\/campus#chat-dm-([a-f0-9-]+)/i);
    if (dm) return `/campus/chat/dm-${dm[1]}`;
    const grp = h.match(/^\/campus#chat-group-([a-f0-9-]+)/i);
    if (grp) return `/campus/chat/group-${grp[1]}`;
    return h;
  }
  if (n.kind === "chat") return "/campus";
  if (n.kind === "xp" || n.kind === "study") return "/study-plan";
  if (n.kind === "payment") return "/notes-market";
  if (n.kind === "quest_reward") return "/?claim=hard";
  if (n.kind === "note_sale" || n.kind === "note_purchase") return "/notes-market";
  return "/campus";
}

export function NotificationCenter() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notif[]>([]);
  const [loading, setLoading] = useState(false);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const dismissedRef = useRef<Set<string>>(new Set());

  const unread = items.filter((n) => !n.read_at).length;

  async function load() {
    if (!user) return;
    setLoading(true);
    const { data } = await (supabase as any)
      .from("notifications")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(30);
    const rows = ((data as Notif[]) ?? []).filter((n) => !dismissedRef.current.has(n.id));
    setItems(rows);
    setLoading(false);
  }

  useEffect(() => {
    if (!user) {
      setItems([]);
      return;
    }
    load();
    const channel = supabase
      .channel(`notif-${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        () => load(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id]);

  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) { if (e.key === "Escape") setOpen(false); }
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onClick); document.removeEventListener("keydown", onKey); };
  }, [open]);

  // Opening the panel means the person has seen these updates:
  // clear their unread state (bell badge included) instead of
  // leaving opened items counted unread until a card is tapped.
  // Runs on open and when a load finishes while the panel is open;
  // markAllRead itself flips unread to 0, so it does not loop.
  useEffect(() => {
    if (!open || loading || unread === 0) return;
    void markAllRead();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, loading, user?.id]);

  async function markAllRead() {
    if (!user || unread === 0) return;
    setItems((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: new Date().toISOString() })));
    await (supabase as any)
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", user.id)
      .is("read_at", null);
  }

  async function markSingleRead(n: Notif) {
    if (!user || n.read_at) return;
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
    await (supabase as any).from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n.id).eq("user_id", user.id);
  }

  async function dismiss(id: string) {
    // Optimistic: it disappears right away; the delete makes it stay gone.
    dismissedRef.current.add(id);
    setItems((prev) => prev.filter((n) => n.id !== id));
    await (supabase as any).from("notifications").delete().eq("id", id).eq("user_id", user!.id);
  }

  async function clearAll() {
    if (!user || items.length === 0) return;
    items.forEach((n) => dismissedRef.current.add(n.id));
    setItems([]);
    await (supabase as any).from("notifications").delete().eq("user_id", user.id);
  }

  if (!user) return null;

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => setOpen((v) => !v)}
        data-testid="notification-bell" aria-label={unread ? `${unread} unread notifications` : "Notifications"}
        className="relative inline-flex h-12 w-12 items-center justify-center rounded-full border border-border bg-background/50 transition-colors hover:bg-accent/20"
      >
        <Bell className="h-5 w-5" />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-bold text-primary-foreground">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div data-testid="notification-panel" role="dialog" aria-label="Notifications" className="fixed right-3 top-[68px] z-[110] w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-3xl border border-border bg-card shadow-2xl">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <div className="text-base font-semibold">Your updates</div>
              <p className="text-sm text-muted-foreground">Tap any card — it takes you there.</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={markAllRead}
                disabled={unread === 0}
                className="inline-flex min-h-[44px] items-center gap-1.5 px-1 text-sm font-medium text-muted-foreground hover:text-foreground disabled:opacity-40"
              >
                <Check className="h-4 w-4" /> Mark all read
              </button>
              <button
                onClick={clearAll}
                disabled={items.length === 0}
                className="inline-flex min-h-[44px] items-center gap-1.5 px-1 text-sm font-medium text-muted-foreground hover:text-foreground disabled:opacity-40"
              >
                <Trash2 className="h-4 w-4" /> Clear all
              </button>
            </div>
          </div>

          <div className="max-h-[26rem] overflow-y-auto">
            {loading && items.length === 0 ? (
              <div className="flex justify-center py-8">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : items.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <p className="text-base font-semibold">All quiet here.</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">When money lands, your note sells, or you earn points, you will see it right here.</p>
              </div>
            ) : (
              <>
                {(() => {
                  const payItems = items.filter(isPaymentsActivity);
                  const otherItems = items.filter((n) => !isPaymentsActivity(n));
                  const renderItem = (n: Notif, asCard: boolean) => {
                    // Chat rows always show context: stored preview when
                    // present, honest derived words for legacy blanks
                    // (21/12, Debola: "not just blanks").
                    const bodyText = notificationBodyText(n);
                    const inner = (
                      <>
                        <div className="flex items-start justify-between gap-2">
                          <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${KIND_STYLE[n.kind] ?? KIND_STYLE.info}`}>
                            {KIND_LABEL[n.kind] ?? n.kind}
                          </span>
                          <span className="shrink-0 text-xs text-muted-foreground">{new Date(n.created_at).toLocaleDateString()}</span>
                        </div>
                        <div className="mt-2 min-w-0 break-words text-base font-semibold leading-snug [overflow-wrap:anywhere]">{n.title}</div>
                        {bodyText && <div className="mt-1 min-w-0 break-words text-sm leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{bodyText}</div>}
                      </>
                    );
                    return (
                      <div key={n.id} className={asCard ? `relative min-w-0 max-w-full rounded-2xl border px-4 py-3 pr-11 ${n.read_at ? "border-border/60 opacity-80" : "border-amber-400/50 bg-amber-500/15"}` : `group relative min-w-0 max-w-full border-b border-border/60 px-4 py-4 pr-11 last:border-0 ${n.read_at ? "opacity-80" : "bg-primary/5"}`}>
                        {hrefFor(n) ? <a href={hrefFor(n) as string} onClick={() => { setOpen(false); void markSingleRead(n); }} className="block">{inner}</a> : inner}
                        <button onClick={() => dismiss(n.id)} aria-label="Remove this update" className="absolute right-2 top-2 inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full p-2 text-muted-foreground hover:text-foreground">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  };
                  return (
                    <>
                      {payItems.length > 0 && (
                        <div className="px-4 pt-4">
                          <div className="flex items-center gap-2 text-sm font-semibold text-amber-300"><Bell className="h-4 w-4 text-amber-400" /> Money &amp; your notes</div>
                          <p className="mt-0.5 text-sm text-muted-foreground">What you earned, paid and withdrew.</p>
                          <div className="mt-3 space-y-2.5">{payItems.map((n) => renderItem(n, true))}</div>
                        </div>
                      )}
                      {otherItems.length > 0 && (
                        <div className={payItems.length > 0 ? "mt-2" : ""}>
                          {payItems.length > 0 && <div className="border-b border-border/60 px-4 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Everything else</div>}
                          {otherItems.map((n) => renderItem(n, false))}
                        </div>
                      )}
                    </>
                  );
                })()}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
