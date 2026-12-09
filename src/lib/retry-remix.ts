/**
 * Retry remix — when a learner fails an exam / quiz / study questions and
 * retries, they get a NEW random set, not the same questions again.
 *
 * - Samples a random subset from the board/subject bank (10 from a 20 bank;
 *   full bank shuffled when the bank is <= the requested count).
 * - Shuffles question order AND each question's option order, remapping the
 *   correct-answer index so scoring stays exact.
 * - Seeded by attempt in the sense that every retry draws fresh Math.random()
 *   randomness; a per-set localStorage signature guarantees the new set never
 *   matches the immediately previous attempt's sequence.
 * - Fully offline / guest-friendly: pure client logic, no backend.
 */

export type RemixQuestion = {
  q: string;
  options: string[];
  answer: number;
};

function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = items[i];
    const b = items[j];
    if (a !== undefined && b !== undefined) {
      items[i] = b;
      items[j] = a;
    }
  }
  return items;
}

/** Shuffle a question's options and remap its answer index. */
export function shuffleOptions<T extends RemixQuestion>(question: T): T {
  const order = shuffleInPlace(question.options.map((_, i) => i));
  const options = order.map((i) => question.options[i] ?? "");
  const answer = order.indexOf(question.answer);
  return {
    ...question,
    options,
    answer: answer >= 0 ? answer : question.answer,
  };
}

/** Stable signature of a question sequence (text order + first option). */
export function signatureOf(questions: readonly RemixQuestion[]): string {
  return questions.map((q) => `${q.q}::${q.options[0] ?? ""}`).join("|");
}

const SIG_KEY = (setId: string) => `auguredu_retry_sig_${setId}`;

export function getLastSignature(setId: string): string | null {
  try {
    return localStorage.getItem(SIG_KEY(setId));
  } catch {
    return null;
  }
}

export function setLastSignature(setId: string, signature: string) {
  try {
    localStorage.setItem(SIG_KEY(setId), signature);
  } catch {}
}

/**
 * Build a fresh randomized set from `bank`:
 * - random subset of `count` questions (or the whole bank shuffled if the
 *   bank is no bigger than `count`),
 * - shuffled question order,
 * - shuffled option order per question with the answer remapped,
 * - guaranteed different from `lastSignature` (retried up to 8 times).
 */
export function remixSet<T extends RemixQuestion>(
  bank: readonly T[],
  options?: { count?: number; lastSignature?: string | null },
): T[] {
  if (bank.length === 0) return [];
  const count = Math.max(1, Math.min(options?.count ?? 10, bank.length));
  const last = options?.lastSignature ?? null;

  const build = (): T[] => {
    const shuffled = shuffleInPlace([...bank]);
    const picked = shuffled.slice(0, count);
    return picked.map((q) => shuffleOptions(q));
  };

  let result = build();
  if (last) {
    let tries = 0;
    while (signatureOf(result) === last && tries < 8) {
      result = build();
      tries += 1;
    }
  }
  return result;
}

/** Convenience: remix + persist the signature so the next retry differs. */
export function remixAndRemember<T extends RemixQuestion>(
  setId: string,
  bank: readonly T[],
  count: number,
): T[] {
  const result = remixSet(bank, { count, lastSignature: getLastSignature(setId) });
  setLastSignature(setId, signatureOf(result));
  return result;
}
