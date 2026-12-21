import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { preview, fact } from "./combatPreviewFixture";
const p = (a: string, c = 6, s = {}, asc = 6) =>
  preview("ororon", a, c, { atk: 1000, baseAtk: 500, ...s }, asc);
it("limits Orb to unique targets and gates Sigil on a hit", () => {
  expect(fact(p("skill", 0, { targets: 8 }), "Distinct Orb hits")).toBe(3);
  const v = p("skill", 5, { targets: 8 });
  expect(fact(v, "Distinct Orb hits")).toBe(5);
  expect(v.packets[0].base).toBe(2470);
  expect(fact(p("skill", 6, { targets: 0 }), "Sigil granted")).toBe(0);
  expect(fact(v, "Sigil granted")).toBe(15);
});
it("checks both gain sources, cap and ten-hit budget", () => {
  const points = "Nightsoul points";
  expect(fact(p("night", 0), points)).toBe(40);
  expect(fact(p("night", 0, { points: 45 }), points)).toBe(80);
  const s = { skillAge: 14.99, gainAge: 0.3, gains: 9 };
  expect(fact(p("ally", 0, s), points)).toBe(5);
  for (const t of [{ skillAge: 15 }, { gainAge: 0.299 }, { gains: 10 }])
    expect(fact(p("ally", 0, { ...s, ...t }), points)).toBe(0);
  expect(() => p("ally", 0, { points: 81 })).toThrow();
});
it("consumes exactly ten on eligible damage and applies Nighttide only to Hypersense", () => {
  const s = {
    points: 10,
    last: 1.8,
    targets: 6,
    mark: 11.99,
    burstAge: 8.99,
    unique: 1,
  };
  const v = p("reaction", 2, s);
  expect(fact(v, "Nightsoul points")).toBe(0);
  expect(fact(v, "Hypersense targets")).toBe(4);
  expect(v.packets[0].base).toBe(1600);
  expect(v.packets[0].totalBonus).toBeCloseTo(0.66);
  expect(
    p("aligned", 2, { ...s, mark: 12, burstAge: 9 }).packets[0].totalBonus,
  ).toBe(0);
  for (const t of [{ points: 9 }, { last: 1.799 }, { targets: 0 }])
    expect(p("reaction", 2, { ...s, ...t }).packets).toHaveLength(0);
  expect(p("reaction", 6, s, 0).packets).toHaveLength(0);
});
it("restores Energy to both participants without double counting Ororon", () => {
  const s = { sigil: 14.99, refund: 1, refunds: 2 };
  const label = "Ororon Energy restored";
  expect(fact(p("attack", 0, s), label)).toBe(3);
  expect(fact(p("attack", 0, s), "Ally Energy restored")).toBe(3);
  expect(fact(p("n1", 0, s), label)).toBe(3);
  expect(fact(p("n1", 0, s), "Ally Energy restored")).toBe(0);
  for (const t of [{ sigil: 15 }, { refund: 0.99 }, { refunds: 3 }])
    expect(fact(p("high", 0, { ...s, ...t }), label)).toBe(0);
  expect(fact(p("charged", 0, s, 3), label)).toBe(0);
});
it("separates free C6 proc and ritual and caps C2", () => {
  const v = p("burst", 6, { last: 0, mark: 1, targets: 5 });
  expect(v.packets.map((x) => x.base)).toEqual([2179.8, 3200]);
  expect(v.packets[0].totalBonus).toBe(0.08);
  expect(v.packets[1].totalBonus).toBeCloseTo(0.82);
  expect(fact(v, "Ororon Energy restored")).toBe(8);
  expect(fact(v, "Oculus rotation speed")).toBe(125);
  expect(p("burst", 5).packets).toHaveLength(1);
  expect(p("wave", 3, { burstAge: 8.99 }).packets[0].base).toBe(415);
  expect(p("wave", 3, { burstAge: 9 }).packets).toHaveLength(0);
});
it("expires active ATK stacks independently before new triggers", () => {
  const s = { points: 10, first: 9, second: 8.99, third: 1 };
  expect(p("reaction", 6, s).packets[0].base).toBe(1600);
  const v = p("reaction", 6, { ...s, active: 1 });
  expect(v.packets[0].base).toBe(1760);
  expect(fact(v, "Active ATK after action")).toBe(30);
  expect(p("aim", 6, s).packets[0].base).toBeCloseTo(482.46);
});
it("evaluates every Ororon action", () => {
  for (const a of Object.keys(characterCombatAdapter("ororon")!.actions)) p(a);
});
