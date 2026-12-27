// Guard against slow chat loads landing out of order. When a student taps
// chat B while chat A's messages are still loading, A's late reply must
// never overwrite B's screen. Each load takes a token; only the latest
// token for the thread that is still open may apply its result.

export type ThreadLoadToken = {
  threadId: string;
  seq: number;
};

export type ThreadLoadGuard = {
  /** Start (or restart) loading for a thread; invalidates older tokens. */
  begin: (threadId: string) => ThreadLoadToken;
  /** Forget the open thread; every outstanding token goes stale. */
  invalidate: () => void;
  /** True only for the newest load of the thread that is still open. */
  isCurrent: (token: ThreadLoadToken) => boolean;
  activeThreadId: () => string | null;
};

export function createThreadLoadGuard(): ThreadLoadGuard {
  let seq = 0;
  let activeThreadId: string | null = null;
  return {
    begin(threadId) {
      activeThreadId = threadId;
      seq += 1;
      return { threadId, seq };
    },
    invalidate() {
      activeThreadId = null;
      seq += 1;
    },
    isCurrent(token) {
      return token.seq === seq && token.threadId === activeThreadId;
    },
    activeThreadId() {
      return activeThreadId;
    },
  };
}

/**
 * For reloads fired by an action (send, retry) rather than the open-thread
 * effect: apply the result only while that same thread is still the open
 * one. A null/undefined active id means no thread switch has happened yet
 * (for example a just-created thread whose navigation has not landed), so
 * the result is still safe to show.
 */
export function shouldApplyThreadResult(
  threadId: string,
  activeThreadId: string | null | undefined,
): boolean {
  if (!activeThreadId) return true;
  return threadId === activeThreadId;
}
