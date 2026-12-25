import { describe, expect, it } from "vitest";
import { insertHistoryEntry, type HistoryEntry } from "./history";

const entry = (id: string) =>
  ({ id, createdAt: 0, label: id, input: {}, result: {} }) as unknown as HistoryEntry;

describe("insertHistoryEntry (undo restore, reference 77)", () => {
  it("puts a deleted entry back at its original index", () => {
    const list = [entry("a"), entry("c")];
    const next = insertHistoryEntry(list, entry("b"), 1);
    expect(next.map((e) => e.id)).toEqual(["a", "b", "c"]);
  });
  it("does not duplicate an entry that is already there", () => {
    const list = [entry("a")];
    expect(insertHistoryEntry(list, entry("a"), 0)).toBe(list);
  });
  it("clamps an out-of-range index", () => {
    expect(insertHistoryEntry([entry("a")], entry("z"), 99).map((e) => e.id)).toEqual(["a", "z"]);
    expect(insertHistoryEntry([entry("a")], entry("z"), -5).map((e) => e.id)).toEqual(["z", "a"]);
  });
});
