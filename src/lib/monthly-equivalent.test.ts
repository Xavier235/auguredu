import { describe, expect, it } from "vitest";
import { monthlyEquivalent } from "./payments-config";

describe("monthlyEquivalent", () => {
  it("divides a yearly price evenly over 12 months", () => {
    expect(monthlyEquivalent(30000)).toBe(2500);
  });
  it("rounds a yearly price that does not divide evenly", () => {
    expect(monthlyEquivalent(25000)).toBe(2083);
  });
});
