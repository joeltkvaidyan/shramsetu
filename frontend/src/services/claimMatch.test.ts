import { describe, expect, it } from "vitest";
import { matchClaims, type RegistryEntry } from "./claimMatch";

const entry = (over: Partial<RegistryEntry>): RegistryEntry => ({
  id: "kcw-s45",
  category: "law",
  jurisdiction: "IN",
  title: "Code on Wages, 2019 — section 45 (claims)",
  status: "verified",
  verified_at: "2026-10-15",
  notes: "Wage claim route.",
  url: "https://example.test/s45",
  ...over,
});

const ENTRIES: RegistryEntry[] = [
  entry({}),
  entry({ id: "eshram", title: "e-Shram registration" }),
  entry({ id: "aawaz", title: "AAWAZ health scheme", status: "uncertain" }),
  entry({ id: "aawaz-old", title: "AAWAZ legacy note", status: "superseded" }),
  entry({ id: "onorc", title: "ONORC ration portability" }),
  entry({ id: "bocw", title: "Construction workers' board cess" }),
  entry({ id: "hotel-x", title: "Hotel worker scheme", status: "unverified" }),
];

describe("matchClaims", () => {
  it("always offers the wage-claim entries that are in the registry", () => {
    const { matches } = matchClaims(ENTRIES, {});
    expect(matches.map((m) => m.id)).toContain("kcw-s45");
  });

  it("adds the schemes the worker says they hold", () => {
    const { matches } = matchClaims(ENTRIES, { cards: ["eshram", "aawaz"] });
    const ids = matches.map((m) => m.id);
    expect(ids).toContain("eshram");
    // `uncertain` is shown — with its status intact, not upgraded to verified.
    expect(ids).toContain("aawaz");
    expect(matches.find((m) => m.id === "aawaz")?.status).toBe("uncertain");
  });

  it("matches by trade as well as card", () => {
    const { matches } = matchClaims(ENTRIES, { workType: "construction" });
    expect(matches.map((m) => m.id)).toContain("bocw");
  });

  it("never returns a superseded or unverified entry, and counts what it withheld", () => {
    const { matches, withheld } = matchClaims(ENTRIES, {
      cards: ["aawaz"],
      workType: "hospitality",
    });
    const ids = matches.map((m) => m.id);
    expect(ids).not.toContain("aawaz-old");
    expect(ids).not.toContain("hotel-x");
    expect(withheld).toBe(2);
  });

  it("returns nothing for an unknown selection rather than inventing an entry", () => {
    const { matches } = matchClaims([], { cards: ["eshram"], workType: "construction" });
    expect(matches).toEqual([]);
  });

  it("caps the list so the screen stays readable", () => {
    const many = Array.from({ length: 30 }, (_, i) =>
      entry({ id: `kcw-s45-${i}`, title: `Wage claim ${i}` }),
    );
    expect(matchClaims(many, { limit: 5 }).matches).toHaveLength(5);
  });
});
