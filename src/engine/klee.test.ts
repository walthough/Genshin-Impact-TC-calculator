import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const p = (a: string, c = 6, s = {}, asc = 6) =>
  preview("klee", a, c, { atk: 1000, baseAtk: 500, ...s }, asc);
const rite = { homework: 1, hexerei: 1, sparks: 1, burstAge: 1 };
it("separates homework and team requirements", () => {
  expect(fact(p("skill", 0, { homework: 1 }), "Sparks remaining")).toBe(1);
  expect(
    fact(p("burst", 0, { homework: 1, sparks: 3 }), "Sparks remaining"),
  ).toBe(3);
  expect(p("n3", 0, { ...rite, hexerei: 0 }).packets).toHaveLength(1);
  expect(() => p("n3", 0, { sparks: 2 })).toThrow();
  expect(fact(p("n1", 0, { gain: 1 }, 0), "Sparks remaining")).toBe(0);
});
it("counts independent Badges and consumes or saves a Spark", () => {
  const v = p("n3", 6, {
    ...rite,
    skillBadge: 19.99,
    burstBadge: 20,
    critical: 1,
  });
  expect(v.packets[1].base).toBeCloseTo(1573.6 * 1.3);
  expect(v.packets[1].bonusMultiplier).toBe(2);
  expect(fact(v, "Energy per party member")).toBe(2);
  expect(fact(v, "Sparks remaining")).toBe(0);
  expect(
    fact(p("n1", 6, { ...rite, early: 1, keep: 1 }), "Sparks remaining"),
  ).toBe(1);
  expect(p("n1", 6, { ...rite, early: 1, burstAge: 10 }).packets).toHaveLength(
    1,
  );
  expect(p("n2", 5, { ...rite, early: 1 }).packets).toHaveLength(1);
});
it("charges stamina only without a Spark", () => {
  expect(fact(p("charged", 0), "Stamina cost")).toBe(50);
  expect(fact(p("charged", 0, { sparks: 1 }), "Stamina cost")).toBe(0);
  expect(p("charged", 0, { sparks: 1 }).packets[0].bonusMultiplier).toBe(1.5);
});
it("resolves C1 after the triggering hit and upgrades C2", () => {
  const v = p("bounce", 5, { homework: 1, proc: 1, previous: 12 });
  expect(v.packets).toHaveLength(1);
  const cast = p("skill", 5, { homework: 1, proc: 1, previous: 12 });
  expect(v.packets[0].base).toBe(1190);
  expect(cast.packets[0].base).toBeCloseTo(0.6396 * 1300);
  expect(fact(v, "DEF reduction after hit")).toBe(23);
  expect(fact(p("bounce", 2), "DEF reduction after hit")).toBe(0);
  expect(p("mine", 3, { shred: 9.99 }).packets[0].normal).toBeCloseTo(
    (410 * 0.9) / 1.77,
  );
});
it("checks early exit and natural expiration separately", () => {
  expect(p("end", 4).packets).toHaveLength(0);
  expect(p("swap", 4, { burstAge: 9.99 }).packets[0].base).toBe(5550);
  expect(p("swap", 4, { burstAge: 10 }).packets).toHaveLength(0);
  const v = p("end", 6, { homework: 1 });
  expect(v.packets[0].bonusMultiplier).toBe(2.5);
  expect(fact(v, "Other member Energy through event")).toBe(9);
  expect(
    fact(p("swap", 6, { burstAge: 5.99 }), "Other member Energy through event"),
  ).toBe(3);
  expect(p("n1", 6, { burstAge: 25 }).packets[0].bonusMultiplier).toBe(1);
});
it("evaluates every Klee action at C6", () => {
  for (const a of Object.keys(characterCombatAdapter("klee")!.actions)) p(a);
});
