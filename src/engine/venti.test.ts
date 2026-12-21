import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const p = (a: string, c = 6, s = {}, asc = 6) =>
  preview("venti", a, c, { atk: 1000, ...s }, asc);
const rite = { homework: 1, hexerei: 1, age: 7.99 };
it("checks independent tracking and extension timers on split normals", () => {
  const v = p("n1", 1, { ...rite, tracked: 0.25, extend: 0.1 });
  expect(v.packets.map((x) => x.base)).toEqual(
    [326.112, 326.112, 65.2224, 65.2224].map((x) => expect.closeTo(x)),
  );
  expect(fact(v, "Stormeye duration")).toBe(9);
  expect(fact(v, "Burst cooldown")).toBe(15.5);
  const early = p("n1", 1, { ...rite, tracked: 0.249, extend: 0.099 });
  expect(early.packets).toHaveLength(2);
  expect(fact(early, "Stormeye duration")).toBe(8);
  expect(
    p("n1", 1, { ...rite, age: 10, extensions: 2 }).packets[0].base,
  ).toBeCloseTo(203.82);
});
it("applies distance to side arrows but not main weak point CRIT", () => {
  const v = p("charged", 1, { flight: 0.8, weakPoint: 1 });
  expect(v.packets[0].base).toBeCloseTo(992);
  expect(v.packets[1].base).toBeCloseTo(327.36);
  expect(v.packets[1].rate).toBe(0.05);
});
it("checks Breeze and party activation independently", () => {
  const s = { homework: 1, breeze: 14.99 };
  expect(p("press", 5, s).packets[0].base).toBeCloseTo(10350);
  expect(p("press", 5, { ...s, breeze: 15 }).packets[0].base).toBe(3450);
  expect(fact(p("hold", 5, s), "Breeze after action")).toBe(1);
  expect(fact(p("hold", 0), "Upcurrent")).toBe(20);
  expect(fact(p("burst", 2, s), "Skill reset")).toBe(1);
  expect(fact(p("n2", 2, { ...rite, roll: 1 }), "Breeze after action")).toBe(1);
});
it("separates converted and Anemo timers, snapshot and Swirl", () => {
  const s = {
    ...rite,
    swirlAge: 3.99,
    sonnet: 1,
    anemo: 10,
    converted: 9.99,
    absorbed: 1,
    c4: 0,
  };
  const a = p("tick", 6, s).packets[0],
    b = p("absorb", 6, s).packets[0];
  expect(a.base).toBeCloseTo(634.5);
  expect(a.bonusMultiplier).toBe(1.25);
  expect(a.effectiveResistance).toBeCloseTo(-0.14);
  expect(b.base).toBeCloseTo(317.25);
  expect(b.bonusMultiplier).toBe(1);
  expect(b.effectiveResistance).toBeCloseTo(-0.1);
  expect(b.critical).toBeCloseTo(2.5 * b.normal);
  expect(p("n2", 6, s).packets[0].bonusMultiplier).toBe(1.75);
  expect(p("tick", 6, { ...s, swirlAge: 4 }).packets[0].base).toBe(470);
});
it("refunds only matching allies after absorption", () => {
  expect(fact(p("end", 0, { absorbed: 2 }), "Energy per matching ally")).toBe(
    15,
  );
  expect(fact(p("end", 0), "Energy per matching ally")).toBe(0);
  expect(fact(p("end", 0, {}, 3), "Venti Energy")).toBeUndefined();
});
it("evaluates every Venti action at C6", () => {
  for (const a of Object.keys(characterCombatAdapter("venti")!.actions)) p(a);
});
