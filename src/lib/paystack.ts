/**
 * Paystack client helpers — best for Nigeria (Naira, local banks/USSD).
 * Test mode safe: no real keys committed. Configure via env vars.
 *
 * Public key (browser): VITE_PAYSTACK_PUBLIC_KEY
 * Secret key (server): PAYSTACK_SECRET_KEY — never expose to frontend.
 * Webhook secret: PAYSTACK_WEBHOOK_SECRET
 */

export interface PaystackPaymentSuccess {
  reference: string;
  trans?: string;
  status?: string;
  amount?: number;
  email?: string;
}

declare global {
  interface Window {
    PaystackPop?: {
      setup: (options: {
        key: string;
        email: string;
        amount: number; // kobo
        currency?: string;
        ref?: string;
        metadata?: Record<string, unknown>;
        onClose?: () => void;
        callback?: (res: PaystackPaymentSuccess) => void;
      }) => { openIframe: () => void };
    };
  }
}

let scriptPromise: Promise<boolean> | null = null;

export function loadPaystackScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  if (window.PaystackPop) return Promise.resolve(true);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = "https://js.paystack.co/v1/paystack.js";
    s.async = true;
    s.onload = () => resolve(true);
    s.onerror = () => {
      scriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(s);
  });
  return scriptPromise;
}

export function getPaystackPublicKey(): string {
  // Vite exposes VITE_ prefixed vars at build time
  const key =
    (typeof import.meta !== "undefined" && (import.meta as any).env?.VITE_PAYSTACK_PUBLIC_KEY) ||
    "";
  return String(key || "").trim();
}

export function isPaystackConfigured(): boolean {
  return getPaystackPublicKey().startsWith("pk_test_") || getPaystackPublicKey().startsWith("pk_live_");
}

export function nairaToKobo(naira: number): number {
  return Math.round(naira * 100);
}

export function formatNairaShort(naira: number): string {
  return "₦" + naira.toLocaleString("en-NG");
}
