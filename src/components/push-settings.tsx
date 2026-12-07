import { useEffect, useState } from "react";
import { BellRing, Send, Loader2, BellOff } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { getPushStatus, saveSubscription, removeSubscription, sendTestPush } from "@/lib/push.functions";

function b64urlToUint8(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function PushSettings() {
  const statusFn = useServerFn(getPushStatus);
  const saveFn = useServerFn(saveSubscription);
  const removeFn = useServerFn(removeSubscription);
  const testFn = useServerFn(sendTestPush);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [supported, setSupported] = useState(true);

  const refresh = async () => {
    if (!("PushManager" in window) || !("Notification" in window)) { setSupported(false); return; }
    try {
      const s: any = await statusFn();
      setEnabled(!!s.enabled);
    } catch { setEnabled(false); }
  };
  useEffect(() => { refresh(); }, []);

  const enable = async () => {
    setBusy(true);
    try {
      const pubKey = (import.meta as any).env?.VITE_VAPID_PUBLIC_KEY as string | undefined;
      if (!pubKey) throw new Error("VAPID public key not configured (VITE_VAPID_PUBLIC_KEY).");
      const perm = await Notification.requestPermission();
      if (perm !== "granted") throw new Error("Notification permission denied.");
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64urlToUint8(pubKey) as any });
      const json: any = sub.toJSON();
      await saveFn({ data: { endpoint: sub.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth } });
      toast.success("Push notifications enabled — they work even when the app is closed.");
      refresh();
    } catch (e: any) { toast.error(e?.message || "Enable failed"); }
    setBusy(false);
  };

  const disable = async () => {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) { await removeFn({ data: { endpoint: sub.endpoint } }); await sub.unsubscribe(); }
      toast.success("Push disabled on this device.");
      refresh();
    } catch (e: any) { toast.error(e?.message || "Disable failed"); }
    setBusy(false);
  };

  const test = async () => {
    setBusy(true);
    try { await testFn(); toast.success("Test push sent"); }
    catch (e: any) { toast.error(e?.message || "Test failed"); }
    setBusy(false);
  };

  if (!supported) return <p className="text-sm text-muted-foreground">Push not supported in this browser. Install Augur as an app for the best experience.</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs ${enabled ? "bg-emerald-400/10 text-emerald-300" : "bg-amber-400/10 text-amber-300"}`}>
          <BellRing className="h-3.5 w-3.5" /> {enabled ? "Push is on — works when app is closed" : "Push is off"}
        </span>
        {!enabled && <button onClick={enable} disabled={busy} className="btn-futur inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />} Enable push</button>}
        {enabled && <button onClick={disable} disabled={busy} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm disabled:opacity-50"><BellOff className="h-4 w-4" /> Disable</button>}
        {enabled && <button onClick={test} disabled={busy} className="inline-flex items-center gap-2 rounded-full border border-border px-4 py-2.5 text-sm disabled:opacity-50"><Send className="h-4 w-4" /> Send test push</button>}
      </div>
      <p className="text-xs text-muted-foreground">Real push via VAPID — study + prediction reminders and notifications arrive even with the app closed. Your local reminders keep working in-app as a fallback.</p>
    </div>
  );
}
