import { useEffect, useRef, useState } from "react";
import {
  TURNSTILE_LOAD_ERROR_MESSAGE,
  TURNSTILE_SITE_KEY,
} from "@/lib/turnstile";

/*
 * Official Cloudflare Turnstile embed (standard snippet pattern):
 * load https://challenges.cloudflare.com/turnstile/v0/api.js once,
 * render into a container with the public site key, receive a
 * single-use token via callback. No custom captcha lookalike.
 *
 * Disabled mode (no site key): renders nothing at all, loads no
 * script, and never calls the callbacks — the surrounding form
 * behaves exactly as it did before Turnstile existed.
 */

const TURNSTILE_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js";

type TurnstileApi = {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      callback?: (token: string) => void;
      "expired-callback"?: () => void;
      "error-callback"?: () => void;
    },
  ) => string;
  reset: (widgetId: string) => void;
  remove: (widgetId: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let turnstileScriptPromise: Promise<void> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  if (!turnstileScriptPromise) {
    turnstileScriptPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement("script");
      script.src = TURNSTILE_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        turnstileScriptPromise = null;
        reject(new Error("Turnstile failed to load"));
      };
      document.head.appendChild(script);
    });
  }
  return turnstileScriptPromise;
}

export type TurnstileWidgetProps = {
  /** Public site key. Defaults to VITE_TURNSTILE_SITE_KEY (empty = disabled). */
  siteKey?: string;
  onTokenChange: (token: string) => void;
  /** Called when the solved token expires before use. */
  onExpire?: () => void;
  /** Called when the widget script cannot load. */
  onError?: (message: string) => void;
  /**
   * Increment to reset the widget (tokens are single-use, so reset
   * after an auth attempt). 0/undefined = no reset requested.
   */
  resetSignal?: number;
};

export function TurnstileWidget({
  siteKey,
  onTokenChange,
  onExpire,
  onError,
  resetSignal,
}: TurnstileWidgetProps) {
  const effectiveKey = (siteKey ?? TURNSTILE_SITE_KEY).trim();
  const enabled = Boolean(effectiveKey);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Keep callbacks fresh without re-rendering the widget every render.
  const tokenCbRef = useRef(onTokenChange);
  tokenCbRef.current = onTokenChange;
  const expireCbRef = useRef(onExpire);
  expireCbRef.current = onExpire;
  const errorCbRef = useRef(onError);
  errorCbRef.current = onError;

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        if (widgetIdRef.current) return;
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: effectiveKey,
          callback: (token) => {
            setLoadError(null);
            tokenCbRef.current(token);
          },
          "expired-callback": () => {
            tokenCbRef.current("");
            expireCbRef.current?.();
          },
          "error-callback": () => {
            tokenCbRef.current("");
            setLoadError(TURNSTILE_LOAD_ERROR_MESSAGE);
            errorCbRef.current?.(TURNSTILE_LOAD_ERROR_MESSAGE);
          },
        });
      })
      .catch(() => {
        if (cancelled) return;
        setLoadError(TURNSTILE_LOAD_ERROR_MESSAGE);
        errorCbRef.current?.(TURNSTILE_LOAD_ERROR_MESSAGE);
      });
    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Widget already gone (e.g. navigation) — nothing to clean.
        }
        widgetIdRef.current = null;
      }
    };
  }, [enabled, effectiveKey]);

  useEffect(() => {
    if (!resetSignal) return;
    if (widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // Widget not ready yet; the next render creates a fresh one.
      }
    }
  }, [resetSignal]);

  if (!enabled) return null;

  return (
    <div role="group" aria-label="Security check" className="space-y-2">
      <p className="text-sm font-medium">Security check</p>
      <div ref={containerRef} />
      {loadError && (
        <p
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
        >
          <span>{loadError}</span>
        </p>
      )}
    </div>
  );
}
