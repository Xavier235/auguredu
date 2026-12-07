/** Return a copy of a list ordered alphabetically by the text users see. */
export function alphabeticalBy<T>(items: readonly T[], getLabel: (item: T) => string): T[] {
  return [...items].sort((a, b) =>
    getLabel(a).localeCompare(getLabel(b), undefined, {
      sensitivity: "base",
      numeric: true,
    }),
  );
}