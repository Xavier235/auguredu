const CORE_CACHE = "augur-core-v72";
// v72: policy pages dated for 2027 (1 Jan 2027) — "Last updated: 1 January 2027" added to the Privacy, Terms, Cookie and Refund pages, wording otherwise unchanged — v72 name forces purge of v71 caches.
// v71: Safari fix (30 Dec 2026) — service-worker registration now checks navigator.serviceWorker is actually usable and never throws, so Safari Private Browsing (where the worker is unavailable) loads the site normally instead of landing on the error screen — v71 name forces purge of v70 caches.
// v70: first-login tour made playful (29 Dec 2026) — springy sheet rise, per-stop slide-in from the side you came from, icon pop per stop, friendly progress cheers and stops-left line, one small burst on the last stop; all motion stills under prefers-reduced-motion, tour resume via "Take me there" unchanged — v70 name forces purge of v69 caches.
// v69: unhappy-moments guards (reference 84) — bio capped at 500 characters with a counter on Settings and Profile, spaces-only passwords refused at sign-up and password change, emails trimmed before sending, plain offline message before file uploads, first-login tour saves your step when you leave via "Take me there" — v69 name forces purge of v68 caches.
// v68: sent chat messages get small Copy + Edit pills (Edit saves through a scoped server function); assistant Listen/Copy/Regenerate unchanged — v68 name forces purge of v67 caches.
// v67: chat action pills render small-but-tappable (visible min-height opt-out + invisible .hit-44 tap area; the global 44px rule made Copy fill the bubble) and predictive-back direction comes from the router history index — v67 name forces purge of v66 caches.
// v66: only successful (ok) responses are cached — error responses (e.g. a chunk 404 during a deploy rollout) were being stored and kept pages broken on later loads. v65 caches purged.
// v65: offline-first study shell — core study route documents precached at install (network-first navigations still win online, so no stale shell), real offline.html fallback replaces the plain 503 text, v64 caches purged.
// v64: Course Access expanded to all departments — CS 100-400 from Drive bundle outlines plus Science/Engineering from NOUN/UNILAG OER outlines, original primers+quizzes, level display fixed — v64 name forces purge of v63 caches.
// v61: Fix Continue/Start quest buttons — /quests, /admin and /auth now render their child pages (Outlet) so /quests/easy|hard, /admin/payments and /auth/callback actually show — v61 name forces purge of v60 caches.
// v55: Remove SQL/database/Supabase build info from Quests UI (student-friendly copy only), dedup menu drawer (quickTiles vs All tools overlap removed) — v55 name forces purge of v54 caches.
// v54: Student Quests under the home greeting — daily easy note-points quest, very hard daily choice of 5,000 points or Premium for a month, 7-day streak bonus, weekly leaderboard, server-recorded attempts and strict bot/anti-farm guards; bank-like wallet unchanged — v54 name forces purge of v53 caches.
// v53: Student-friendly everywhere — plain-English notifications & marketplace copy, bigger readable type, higher light-mode contrast, wide phone-safe cards; bank-like wallet kept — v53 name forces purge of v52 caches.
// v52: Payments & note activity moved into the Notifications tab (bell); Notes Market duplicate panel removed; Clear/dismiss deletes immediately and persists — v52 name forces purge of v51 caches.
// v50: Atomic withdrawal deduction (server-first, fail-closed) + anti-tamper wallet guards, audit log, rate limits, idempotency; Available/Locked/Points buckets separated — v50 name forces purge of v49 caches.
// v49: Withdrawal eligibility gate — Premium/Lecturer Instant, Basic/Free locked until first purchase (note or points pack) then Processing; server guard + wallet flags — v49 name forces purge of v48 caches.
const RUNTIME_CACHE = "augur-runtime-v72";
// v60: Quests fix live — NECO/WAEC answers now mark (dense answers), tapping one quest no longer re-rolls others, university students get university quests only, quest questions on own /quests/easy|hard pages — v60 name forces purge of v59 caches.
// v59: Course-aware quiz defaults — year + course from profile sets the quiz; new students get 100-level first-year questions; instant score kept — v59 name forces purge of v58 caches.
// v58: Quizzes off the homepage onto their own /quiz page; university difficulty scales 100→200→300→400 from profile level; Finish & see score now auto-marks instantly (unanswered = wrong) — v58 name forces purge of v57 caches.

// NOTE (pre-v65): "/" and "/quiz" were once left out of the precache
// because a cached HTML shell made the old home reappear after deploys.
// v65 precaches them in CORE_ROUTES instead, safely: navigations are
// network-first (fresh copy wins online) and each SW bump purges them.
// v18: stale bundle (tutorial 1-of-3 / blank home) — v18 name forces purge of all v17 caches.
// v27: Seasonal window widened — Christmas Dec 25-26 (2 days), New Year Jan 1-4 (4 days) — v27 name forces purge of v26 caches.
// v28: Remove duplicate account items (Profile/Insights/Settings/Pricing/Help/Admin) from menu drawer; they live only in the avatar bubble — v28 name forces purge of v27 caches.
// v29: Quiz tab WAEC + NECO banks (5 subjects x 20 each, copyright-safe originals) + exam bank WAEC/NECO core subjects — v29 name forces purge of v28 caches.
// v34: Professor Augur free time use — 25 tokens / 4h window (text 1, image 3), countdown + Study Buddy handoff with last prompt — v34 name forces purge of v33 caches.
// v36: Notes Market seller wallet + Premium points — Withdraw flow, Buy with pts (1pt=₦1, seller credited Naira), wallet/withdrawal/points tables + local fallback, Shared banner clears once tables live — v36 name forces purge of v35 caches.
// v37: Notes Market points economy up — Premium grant 2,500 pts/month (was 500), price 1.5 pts per \u20a61 (was 1), \u20a62,000 note = 3,000 pts, \u20a61,500 note = 2,250 pts, seller still credited cash face value — v37 name forces purge of v36 caches.
// v35: Home screen consolidated to 5 tools + 1 CTA card (was ~26 guest / ~12 dashboard), violet/primary tokens only, featured carousel (CBT/Quiz/Snap/Notes/Scholarships + seasonal) with swipe, arrows, dots, keyboard, 6s autoplay — v35 name forces purge of v34 caches.
// v33: Notes Marketplace migrated off-device (shared Supabase) — v33 name forces purge of v32 caches.
// v32: 5 new tools — CBT simulator (/cbt), Snap-to-solve (/snap), Voice tutor in /chat (already had mic), Scholarship finder (/scholarships), Notes marketplace (/notes-market) — v32 name forces purge of v31 caches.
// v31: Full department coverage in /quiz — WAEC 20 + NECO 20 subjects x 20 Qs, JAMB 19 subjects x 10 Qs, Arts/Commercial/Science filters — v31 name forces purge of v30 caches.
// v46: Notes Market withdrawal fee — 15% on withdrawals (min ₦50, no cap), fee added on top of payout and deducted from Available, fee + payout breakdown in UI/ledger, fee_naira/payout_naira columns — v46 name forces purge of v45 caches.
// v30: Retry remix — failing an exam/quiz/study quiz and retrying auto-generates a new random set (subset + shuffled questions/options, never the same sequence twice) — v30 name forces purge of v29 caches.
const CORE_ASSETS = [
  "/manifest.webmanifest",
  "/offline.html",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-192-maskable.png",
  "/icon-512-maskable.png",
  "/apple-touch-icon.png",
  "/favicon.ico",
];

// Core study route documents, precached so the installed app opens
// offline after one online load. These were deliberately left out
// before because a cached shell resurrected old bundles; that risk is
// handled by network-first navigations below (a fresh copy replaces
// the cached one on every online visit) plus this versioned cache
// purge on each service-worker bump. Route JS/CSS chunks are warmed
// by the client (src/lib/offline-warmup.ts) into the runtime cache.
const CORE_ROUTES = ["/", "/quiz", "/cbt", "/predictor", "/courses", "/library", "/exam"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CORE_CACHE)
      .then(async (cache) => {
        // Cache each asset/route independently so one failing route
        // document cannot stop the rest of the shell precaching.
        await Promise.all(
          [...CORE_ASSETS, ...CORE_ROUTES].map(async (url) => {
            try {
              await cache.add(url);
            } catch {}
          })
        );
      })
      .then(() => self.skipWaiting())
      .catch(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.map((key) => {
            if (key !== CORE_CACHE && key !== RUNTIME_CACHE) return caches.delete(key);
          })
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Navigation: network-first, fall back to cached page/home when offline.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request, { ignoreSearch: true });
          if (cached) return cached;
          const home = await caches.match("/", { ignoreSearch: true });
          if (home) return home;
          const offlinePage = await caches.match("/offline.html", { ignoreSearch: true });
          if (offlinePage) return offlinePage;
          return new Response("You are offline. Please reconnect and try again.", {
            status: 503,
            headers: { "Content-Type": "text/html" },
          });
        })
    );
    return;
  }

  if (/\.(js|css|png|jpg|jpeg|svg|ico|woff2?|webp)$/.test(url.pathname)) {
    event.respondWith(
      // Network-first so a new deploy's JS/CSS shows on the next load;
      // fall back to cache only when offline. (Cache-first here kept
      // stale bundles alive, e.g. Campus taps still running old code.)
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          return fetch(request);
        })
    );
  }
});

// Local reminders: open/focus the right page when tapped.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/timetable";
  const targetUrl = url.startsWith("/") ? url : "/timetable";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeControlled: true })
      .then((clients) => {
        for (const client of clients) {
          if (client.url.includes(targetUrl) && "focus" in client) return client.focus();
        }
        if (clients.length > 0 && "focus" in clients[0]) return clients[0].focus();
        return self.clients.openWindow(targetUrl);
      })
  );
});

// Future server Web Push hook (works once a push service sends).
self.addEventListener("push", (event) => {
  let payload = { title: "Augur", body: "You have a reminder." };
  try {
    if (event.data) payload = { ...payload, ...event.data.json() };
  } catch {}
  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/icon-512.png",
      badge: "/icon-192.png",
      tag: payload.tag || "augur-push",
      data: { url: payload.url || "/timetable" },
    })
  );
});
