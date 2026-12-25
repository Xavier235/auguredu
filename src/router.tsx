import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import {
  detectPredictiveBackEnvironment,
  predictiveBackTransitionTypes,
} from "./lib/predictive-back";

export const getRouter = () => {
  const queryClient = new QueryClient();

  // Phone-only predictive back (25 Dec 2026, Debola: "add predictive
  // back on phones only"): on a phone-width finger-pointer screen in
  // a browser with view transitions, path changes run inside a page
  // transition typed "augur-predictive-back" so a real back swipe can
  // slide (see styles.css + lib/predictive-back.ts). Everywhere else
  // this is false — no transition, back behaves exactly as before.
  // Safe during SSR: detection returns "off" with no window.
  const predictiveBackTypes = predictiveBackTransitionTypes(
    detectPredictiveBackEnvironment(),
  );

  const router = createRouter({
    routeTree,
    context: { queryClient },
    scrollRestoration: true,
    defaultPreloadStaleTime: 0,
    defaultViewTransition: predictiveBackTypes
      ? {
          types: ({ pathChanged }) => (pathChanged ? predictiveBackTypes : false),
        }
      : false,
  });

  return router;
};
