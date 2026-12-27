import { expect, it } from "vitest";
import { preview, fact } from "./combatPreviewFixture";

it("extends Structuration for each excess refund mirror after decay", () => {
  for (const mirrors of [0, 1, 2, 3]) {
    expect(
      fact(
        preview("alhaitham", "refund", 6, { mirrors, remaining: 2 }),
        "C6 CRIT time remaining",
      ),
    ).toBe(2 + 6 * mirrors);
  }
  expect(
    fact(
      preview("alhaitham", "refund", 6, { mirrors: 3, elapsed: 4 }),
      "C6 CRIT time remaining",
    ),
  ).toBe(12);
  expect(
    fact(
      preview("alhaitham", "refund", 5, { mirrors: 3 }),
      "C6 CRIT time remaining",
    ),
  ).toBe(0);
});

it("requires a connected Projection for C1", () => {
  const hit = (missed: number) =>
    preview("alhaitham", "n1", 1, { mirrors: 2, missed });
  expect(hit(1).packets).toHaveLength(2);
  expect(fact(hit(1), "Skill cooldown reduction")).toBe(1.2);
  expect(fact(hit(2), "Skill cooldown reduction")).toBe(0);
  expect(() => hit(3)).toThrow();
});

it("skips only Nefer’s own second hit on dash cancel", () => {
  for (const c of [0, 6]) {
    const s = { dance: 1, dew: 1, gleam: 1, seed1: 1, lifetime: 2 };
    const full = preview("nefer", "charged", c, s);
    const cut = preview("nefer", "charged", c, { ...s, cancel: 1 });
    expect(cut.packets.map((p) => p.normal)).toEqual(
      full.packets.filter((_, i) => i !== 1).map((p) => p.normal),
    );
    expect(fact(cut, "Verdant Dew left")).toBe(0);
    expect(fact(cut, "Veils left")).toBe(1);
  }
});

it("captures eligible Shrine EM separately from current A4 and C4", () => {
  const s = { em: 500, excluded: 200, mark: 1, field: 1 };
  expect(fact(preview("nahida", "burst", 4, s), "Active EM bonus")).toBe(100);
  const p = preview("nahida", "karma", 4, {
    ...s,
    snapshot: 200,
    others: 3,
    atk: 1000,
  });
  expect(fact(p, "Active EM bonus")).toBe(50);
  expect(p.packets[0].base).toBeCloseTo(1290 + 2.58 * 710);
  expect(
    fact(
      preview("nahida", "karma", 4, { ...s, snapshot: 0 }),
      "Active EM bonus",
    ),
  ).toBe(0);
  expect(() =>
    preview("nahida", "burst", 4, { ...s, excluded: 501 }),
  ).toThrow();
});

it("uses the marked target and stacks transformative CRIT up to 100%", () => {
  for (const [action, ratio] of Object.entries({
    Burning: 0.25,
    Bloom: 2,
    Hyperbloom: 3,
    Burgeon: 3,
  })) {
    const dmg = (mark: number, c: number, otherRate = 0) =>
      fact(
        preview("nahida", action, c, { mark, otherRate }),
        "Average reaction damage",
      );
    const base = 1446.853458 * ratio * 0.9;
    expect(dmg(24.99, 2)).toBeCloseTo(base * 1.2);
    expect(dmg(25, 2)).toBeCloseTo(base);
    expect(dmg(1, 1)).toBeCloseTo(base);
    expect(dmg(0, 2, 90)).toBeCloseTo(base * 2);
  }
});

it("adds Nahida C2 to Lunar CRIT and Baizhu Favor to reaction bonus", () => {
  const s = {
    ownerRate: 40,
    ownerDamage: 80,
    lunarTalent: 2000,
    ownerBonus: 20,
  };
  const key = "Average reaction damage";
  expect(
    fact(preview("nahida", "lunar", 2, { ...s, mark: 0 }), key),
  ).toBeCloseTo(2000 * 1.2 * 0.9 * 1.5);
  expect(
    fact(preview("nahida", "lunar", 2, { ...s, mark: 25 }), key),
  ).toBeCloseTo(2000 * 1.2 * 0.9 * 1.32);
  const dmg = (favor: number, asc = 6) =>
    fact(preview("baizhu", "lunar", 0, { ...s, hp: 60000, favor }, asc), key);
  expect(dmg(5.999)).toBeCloseTo(2000 * 1.55 * 0.9 * 1.32);
  expect(dmg(6)).toBeCloseTo(2000 * 1.2 * 0.9 * 1.32);
  expect(dmg(1, 3)).toBeCloseTo(2000 * 1.2 * 0.9 * 1.32);
});
