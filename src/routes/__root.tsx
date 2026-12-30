import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { OG_IMAGE, SITE_URL } from "@/lib/seo";
import { AuthProvider } from "@/hooks/use-auth";
import { PaymentNotifier } from "@/components/payment-notifier";
import { AugurBubble } from "@/components/augur-bubble";
import { Onboarding } from "@/components/onboarding";
import { PwaPrompt } from "@/components/pwa-prompt";
import { OfflineNotice } from "@/components/offline-notice";
import { OfflineSync } from "@/components/offline-sync";
import { warmCoreRoutes } from "@/lib/offline-warmup";
import { CookieBanner } from "@/components/cookie-banner";
import { MfaChallengeGate } from "@/components/mfa-challenge-gate";
import { ReminderChecker } from "@/components/reminder-checker";
import { ThemeProvider } from "@/hooks/use-theme";
import { Toaster } from "@/components/ui/sonner";
import { AppSplash } from "@/components/app-splash";
import { SeasonalCover } from "@/components/seasonal-cover";
import { FirstLoginTutorial } from "@/components/first-login-tutorial";
import { PoppyFx } from "@/components/poppy-fx";
import { installPhonePredictiveBackMarker } from "@/lib/predictive-back";


function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "theme-color", content: "#050510" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Augur" },
      { name: "application-name", content: "Augur.edu" },
      { title: "Augur.edu — Predict Admission, Forecast CGPA, Ace JAMB/WAEC/NECO" },
      { name: "description", content: "Augur.edu predicts Nigerian university admission chances, forecasts CGPA, and helps you study NUC courses with an AI buddy. Free JAMB/WAEC/NECO quiz practice." },
      { name: "author", content: "Augur.edu" },
      { property: "og:title", content: "Augur.edu — Predict Admission, Forecast CGPA, Ace JAMB/WAEC/NECO" },
      { property: "og:description", content: "Predict admission chances at LASU, UNILAG, UI, OAU and more. Forecast CGPA and practise JAMB/WAEC/NECO quizzes free." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:url", content: SITE_URL },
      { property: "og:image", content: OG_IMAGE },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "Augur.edu — Your grades, without the guesswork" },
      { name: "twitter:title", content: "Augur.edu — Predict Admission, Forecast CGPA" },
      { name: "twitter:description", content: "Augur.edu predicts Nigerian university admission chances, forecasts CGPA, and helps you study NUC courses with an AI buddy. Free JAMB/WAEC/NECO quiz practice." },
      { name: "twitter:image", content: OG_IMAGE },
      { name: "google-site-verification", content: "tL1tIoeb_qcFclrnn79WQitPNtGPA0QiBb3RmiaNkDc" },
      { property: "og:site_name", content: "Augur.edu" },
    ],

    links: [
      { rel: "icon", href: "https://www.auguredu.com.ng/favicon.ico", sizes: "16x16 32x32 48x48 64x64 128x128 256x256" },
      { rel: "shortcut icon", href: "https://www.auguredu.com.ng/favicon.ico" },
      { rel: "icon", href: "https://www.auguredu.com.ng/favicon-48.png", sizes: "48x48", type: "image/png" },
      { rel: "icon", href: "https://www.auguredu.com.ng/favicon-32.png", sizes: "32x32", type: "image/png" },
      { rel: "icon", href: "https://www.auguredu.com.ng/favicon-16.png", sizes: "16x16", type: "image/png" },
      { rel: "apple-touch-icon", href: "https://www.auguredu.com.ng/apple-touch-icon.png" },
      {
        rel: "manifest",
        href: "/manifest.webmanifest",
      },
      { rel: "icon", href: "https://www.auguredu.com.ng/icon-192.png", sizes: "192x192", type: "image/png" },
      { rel: "icon", href: "https://www.auguredu.com.ng/icon-512.png", sizes: "512x512", type: "image/png" },
      { rel: "apple-touch-icon", href: "/icon-180.png", sizes: "180x180" },
      {
        rel: "stylesheet",
        href: appCss,
      },
    ],
    // Microsoft Clarity analytics is deliberately NOT loaded here: it starts
    // only after the visitor acknowledges the cookie notice (see
    // components/cookie-banner.tsx and lib/clarity.ts), so no session
    // recording begins before that choice.
    scripts: [
      {
        // Blocking theme init: runs in <head> before first paint so a saved
        // dark preference never flashes light on refresh.
        children: `(function(){try{var t=localStorage.getItem("augur-theme");if(t==="dark"){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";}else{document.documentElement.style.colorScheme="light";}}catch(e){}})();`,
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();

  // Phone-only predictive back label: passive Navigation-API watcher
  // that marks a real browser back swipe on <html> so styles.css can
  // slide it. No-ops on desktop/tablet/reduced-motion/unsupported
  // browsers; cleanup removes the listener and the label.
  useEffect(() => {
    const cleanup = installPhonePredictiveBackMarker();
    return cleanup ?? undefined;
  }, []);

  // Register PWA service worker once (production only, safe to no-op elsewhere).
  useEffect(() => {
    // Safari Private Browsing can leave navigator.serviceWorker present
    // but undefined (or make register() throw synchronously). A truthiness
    // check plus try/catch keeps the whole page from collapsing to the
    // error screen there — the site simply loads without a worker.
    if (!navigator.serviceWorker) return;
    if (import.meta.env.DEV) return;
    const register = () => {
      try {
        navigator.serviceWorker.register("/sw.js")
          .then((reg) => { reg.update().catch(() => {}); })
          .catch(() => {});
      } catch { /* no worker available here — page still loads normally */ }
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
    // Pick up a new deploy's service worker (and its fresh bundles)
    // when the app comes back to the front, instead of serving stale.
    const onFocus = () => {
      if (!navigator.serviceWorker) return;
      navigator.serviceWorker.getRegistration().then((reg) => { reg?.update().catch(() => {}); }).catch(() => {});
    };
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") onFocus(); });
    // Warm the offline cache (core route documents + their assets) a
    // few seconds after load, while online, at most twice a day.
    const warmTimer = setTimeout(() => { warmCoreRoutes().catch(() => {}); }, 5000);
    return () => clearTimeout(warmTimer);
  }, []);

  return (
    <QueryClientProvider client={queryClient}>

      <ThemeProvider>
        <AuthProvider>
          <AppSplash />
          <SeasonalCover />
          <PoppyFx />
          <PaymentNotifier />
          <Outlet />
          <FirstLoginTutorial />
          <AugurBubble />
          <Onboarding />
          <PwaPrompt />
          <CookieBanner />
          <ReminderChecker />
          <OfflineNotice />
          <OfflineSync />
          <MfaChallengeGate />
          <Toaster />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

