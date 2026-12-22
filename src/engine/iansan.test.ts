import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const i = (action: string, c = 6, s = {}, asc = 6) =>
  preview("iansan", action, c, { atk: 1000, baseAtk: 500, ...s }, asc);
it("replaces only the quick opener and applies Precise Movement after contact", () => {
  const s = { points: 54, quick: 4.99 };
  expect(i("n1", 0, s).packets.map((p) => p.base)).toEqual([841.94]);
  expect(fact(i("n1", 0, s), "Stamina cost")).toBe(0);
  expect(i("n1", 0, { ...s, quick: 5 }).packets[0].base).toBeCloseTo(469.758);
  expect(i("charged", 0, { ...s, precise: 14.99 }).packets[0].base).toBeCloseTo(
    926.134,
  );
  expect(i("skill", 3).packets[0].base).toBe(3580);
});
it("switches conversion at 42 with rank caps and no recursive scaling", () => {
  expect(fact(i("burst", 0, { points: 26 }), "Scale flat ATK")).toBeCloseTo(
    205,
  );
  expect(fact(i("burst", 0, { points: 27 }), "Scale flat ATK")).toBeCloseTo(
    270,
  );
  expect(fact(i("burst", 2, { points: 27 }), "Scale flat ATK")).toBeCloseTo(
    297,
  );
  expect(fact(i("burst", 2, { points: 27, atk: 2000 }), "Scale flat ATK")).toBe(
    330,
  );
  expect(fact(i("burst", 5, { points: 27, atk: 2000 }), "Scale flat ATK")).toBe(
    450,
  );
  expect(i("burst", 5).packets[0].base).toBeCloseTo(5380);
});
it("checks the movement and healing timers and consumes a Force stack", () => {
  const s = {
    points: 30,
    scale: 1,
    precise: 3,
    recovery: 2,
    changed: 1,
    last: 2.8,
    warm: 9.99,
    heal: 2.8,
    force: 2,
  };
  const v = i("restore", 4, s);
  expect(fact(v, "Points after event")).toBe(40);
  expect(fact(v, "Active healing")).toBe(660);
  expect(fact(v, "Other active character ATK bonus")).toBe(30);
  expect(fact(v, "Surging Force remaining")).toBe(1);
  const early = i("restore", 4, { ...s, last: 2.79, heal: 2.79 });
  expect(fact(early, "Points after event")).toBe(37);
  expect(fact(early, "Active healing")).toBe(0);
  expect(
    fact(i("ally", 4, { points: 30, scale: 1 }), "Surging Force remaining"),
  ).toBe(2);
  expect(
    fact(
      i("ally", 4, { points: 30, scale: 1, spent: 1 }),
      "Surging Force remaining",
    ),
  ).toBe(0);
});
it("handles overflow, carry, combat exit and C6 expiry", () => {
  const s = { points: 53, recovery: 3, overflow: 4, scale: 14.99 };
  const v = i("restore", 6, s);
  expect(fact(v, "Next Scale carry")).toBe(2);
  expect(fact(v, "Active DMG bonus")).toBe(25);
  for (const t of [{ scale: 15 }, { idle: 1 }])
    expect(fact(i("restore", 6, { ...s, ...t }), "Scale flat ATK")).toBe(0);
  expect(i("skill", 6, { extreme: 3 }).packets[0].bonusMultiplier).toBe(1);
  expect(i("skill", 6, { extreme: 2.99 }).packets[0].bonusMultiplier).toBe(
    1.25,
  );
});
it("checks C1 consumption and cooldown", () => {
  const s = { points: 10, scale: 1, cost: 5, progress: 1, energy: 18 };
  expect(fact(i("consume", 1, s), "Energy restored")).toBe(15);
  for (const t of [{ progress: 0 }, { energy: 17.99 }, { idle: 0.1 }])
    expect(fact(i("consume", 1, { ...s, ...t }), "Energy restored")).toBe(0);
  expect(() => i("consume", 1, { ...s, cost: 11 })).toThrow();
});
it("evaluates every Iansan action at C6", () => {
  for (const a of Object.keys(characterCombatAdapter("iansan")!.actions)) i(a);
});
it("uses ally movement only on a live Scale and prefers measured points", () => {
  const s = { scale: 1, points: 38, distance: 8 };
  const points = (t = {}) =>
    fact(i("restore", 0, { ...s, ...t }), "Points after event");
  expect(points()).toBe(42);
  expect(points({ off: 0 })).toBe(38);
  expect(points({ scale: 12 })).toBe(0);
  expect(points({ recovery: 3 })).toBe(41);
  expect(points({ precise: 1, primed: 1 })).toBe(46);
  expect(() => points({ distance: -1 })).toThrow();
});
it("excludes converted ATK from Scale but keeps it for healing and personal damage", () => {
  const s = { points: 42, scale: 1, converted: 200, warm: 1, distance: 2 };
  const v = i("restore", 0, s);
  expect(fact(v, "Scale flat ATK")).toBeCloseTo(216);
  expect(fact(v, "Active healing")).toBe(600);
  expect(i("n1", 0, s).packets[0].base).toBeCloseTo(469.758 * 1.216);
  expect(() => i("burst", 0, { converted: 1001 })).toThrow();
});
