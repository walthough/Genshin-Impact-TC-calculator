import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";

it("keeps derived ATK on Prune's hits but excludes it from a refreshed Rally", () => {
  const s = {
    atk: 3200,
    excluded: 800,
    element: 2,
    baseAtk: 1000,
    burstAge: 1,
    rally: 1,
    snapshot: 4000,
  };
  const p = preview("prune", "bell", 2, s);
  expect(p.packets[1].base).toBeCloseTo(3350 * 1.5);
  expect(fact(p, "Rally snapshot ATK")).toBe(2600);
  expect(fact(p, "Other members DMG bonus")).toBeCloseTo(15);
  expect(fact(preview("prune", "skill", 2, s), "Anemo particles")).toBe(5);
  expect(fact(p, "Anemo particles")).toBe(0);
  expect(() =>
    preview("prune", "skill", 0, { ...s, excluded: 3300 }),
  ).toThrow();
});

it("consumes old Directive stacks per enemy for Valeriy before refreshing", () => {
  const s = { directive: 1, spent: 13, targets: 3, momentum: 50 };
  const p = preview("valeriy", "charged", 1, s);
  expect(fact(p, "Stacks consumed")).toBe(2);
  expect(fact(p, "Directive left")).toBe(15);
  expect(fact(p, "Refund")).toBe(7.5);
  expect(
    fact(preview("valeriy", "charged", 1, { ...s, momentum: 49 }), "Refund"),
  ).toBe(6);
  expect(
    fact(preview("valeriy", "burst", 1, { ...s, field: 1 }), "Stacks consumed"),
  ).toBe(0);
  expect(() => preview("valeriy", "skill", 0, { targets: 0 })).toThrow();
});

it("uses prior shield ATK and converts only gains starting at cap", () => {
  const s = {
    atk: 1500,
    shieldAtk: 1000,
    skillAge: 1,
    burstAge: 1,
    momentum: 129,
  };
  const p = preview("valeriy", "ally", 5, s);
  expect(fact(p, "Converted excess")).toBe(0);
  expect(fact(p, "Shield capacity")).toBeCloseTo(2611.2 + 1735.33);
  expect(
    fact(
      preview("valeriy", "ally", 5, { ...s, momentum: 130 }),
      "Converted excess",
    ),
  ).toBe(6.5);
  expect(
    fact(preview("valeriy", "skill", 5, s), "Shield capacity"),
  ).toBeCloseTo(3916.8 + 1735.33);
});

it("uses initial power for Prism and carries observed Hover losses into Tactics", () => {
  const p = preview("sandrone", "skill", 0, {
    atk: 1000,
    field: 1,
    power: 51,
    lost: 15,
    partial: 5,
  });
  expect(p.packets[1].base).toBeCloseTo(864 * 1.07);
  expect(fact(p, "Power after action")).toBe(36);
  expect(fact(p, "Refined Tactics remaining")).toBe(2);
});

it("extends Swirl Radiance only for entry during Song, with Field priority", () => {
  const s = { songEntry: 1, swirlAge: 8, others: 1 };
  const em = (age: number, entry = 1) =>
    fact(
      preview("vesna", "burst", 0, { ...s, swirlAge: age, songEntry: entry }),
      "EM gained",
    );
  expect(em(8, 0)).toBe(0);
  expect(em(11.99)).toBe(25);
  expect(em(12)).toBe(0);
  for (const slug of ["sandrone", "odette"]) {
    const state = (field: number, swirlAge = 8) =>
      fact(
        preview(slug, "burst", 0, { field, swirlAge, songEntry: 1 }),
        "Radiance",
      );
    expect(state(0)).toBe("Stellar Swirl");
    expect(state(1)).toBe("Stellar-Conduct");
    expect(state(0, 12)).toBe("None");
  }
});

it("advances Vesna's Sword level on Sword casts only", () => {
  const level = (a: string, uses: number) =>
    fact(preview("vesna", a, 0, { mode: 2, uses }), "Next Sword level");
  expect(level("burst", 1)).toBe(2);
  expect(level("sword", 1)).toBe(3);
  expect(level("sword", 4)).toBe(0);
});

it("limits vocal coverage by pool and keeps the prior heal separate from current Max HP", () => {
  const s = {
    hp: 50000,
    healHp: 45000,
    heal: 2,
    song: 4,
    lead: 4,
    chorus: 2,
    targets: 3,
  };
  const p = preview("vodyanitsa", "horn", 1, { ...s, away: 1 });
  expect(fact(p, "Party ATK")).toBe(360);
  expect(fact(p, "Added damage")).toBeCloseTo(1400);
  expect(fact(p, "Lead Vocal remaining")).toBe(4);
  expect(fact(p, "Chorus remaining")).toBe(0);
  expect(fact(p, "Vocal stacks consumed")).toBe(2);
  expect(fact(preview("vodyanitsa", "heal", 1, s), "Party ATK")).toBe(400);
  expect(
    fact(preview("vodyanitsa", "ally", 1, s), "Lead Vocal remaining"),
  ).toBe(1);
  expect(
    fact(
      preview("vodyanitsa", "ally", 1, { ...s, vortex: 1 }),
      "Vocal stacks consumed",
    ),
  ).toBe(0);
});
