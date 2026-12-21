import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const f = (action: string, c = 6, s = {}, asc = 6) =>
  preview("faruzan", action, c, { atk: 1000, baseAtk: 500, ...s }, asc);
it("consumes Hurricane shots only inside Gale", () => {
  expect(fact(f("skill", 0), "Hurricane Arrows remaining")).toBe(1);
  const v = f("charged", 1, { gale: 17.99 });
  expect(v.packets[0].base).toBe(1240);
  expect(fact(v, "Hurricane Arrows remaining")).toBe(1);
  expect(fact(v, "Charge time reduction for this shot")).toBe(60);
  for (const s of [{ gale: 18 }, { gale: 1, used: 2 }])
    expect(
      fact(f("charged", 1, s), "Charge time reduction for this shot"),
    ).toBe(0);
  expect(() => f("charged", 0, { used: 2 })).toThrow();
});
it("resolves vortex before new Bale and caps the independent refund", () => {
  const v = f("vortex", 4, { enemies: 4, particles: 5.5 });
  expect(v.packets[0].base).toBe(1350);
  expect(v.packets[0].effectiveResistance).toBe(0.1);
  expect(fact(v, "Anemo RES reduction after event")).toBe(30);
  expect(fact(v, "Energy restored")).toBe(3.5);
  expect(fact(v, "Anemo particles")).toBe(2);
  expect(fact(f("vortex", 4, { enemies: 6 }), "Energy restored")).toBe(4);
  expect(fact(f("vortex", 3), "Energy restored")).toBe(0);
  expect(fact(f("vortex", 0, {}, 0), "Anemo RES reduction after event")).toBe(
    0,
  );
  expect(fact(f("vortex", 0, { particles: 5.49 }), "Anemo particles")).toBe(0);
});
it("separates damage from pulse refresh and C2 duration", () => {
  expect(f("burst", 5).packets[0].base).toBe(4720);
  expect(fact(f("burst", 1), "Polyhedron duration")).toBe(12);
  expect(fact(f("burst", 2), "Polyhedron duration")).toBe(18);
  expect(f("pulse").packets).toHaveLength(0);
});
it("checks independent Guard, Benefit, Bale and C6 windows", () => {
  const v = f("skill", 6, { benefit: 3.99, bale: 4, guard: 0.8 });
  const p = v.packets[0];
  expect(p.base).toBe(2020);
  expect(p.bonusMultiplier).toBeCloseTo(1.225);
  expect(p.critical).toBeCloseTo(1.9 * p.normal);
  expect(p.effectiveResistance).toBe(0.1);
  expect(f("skill", 6, { benefit: 0, guard: 0.79 }).packets[0].base).toBe(1860);
  expect(
    f("skill", 6, { benefit: 4, bale: 3 }).packets[0].effectiveResistance,
  ).toBeCloseTo(-0.2);
  expect(
    fact(f("ally", 6, { benefit: 1, collapse: 3 }), "C6 Collapse triggered"),
  ).toBe(1);
  expect(
    fact(f("ally", 6, { benefit: 1, collapse: 2.99 }), "C6 Collapse triggered"),
  ).toBe(0);
  expect(
    fact(f("vortex", 6, { benefit: 1, active: 0 }), "C6 Collapse triggered"),
  ).toBe(0);
});
it("evaluates every Faruzan action at C6", () => {
  for (const a of Object.keys(characterCombatAdapter("faruzan")!.actions)) f(a);
});
