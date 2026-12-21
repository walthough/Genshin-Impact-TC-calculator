import { it, expect } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { preview, fact } from "./combatPreviewFixture";
const p = (a: string, c = 6, s = {}, asc = 6) =>
  preview("raidenshogun", a, c, { atk: 1000, ...s }, asc);
it("preserves fractional Resolve and handles independent A1 and C1 gains", () => {
  const label = "Resolve after action";
  expect(fact(p("ally", 1, { cost: 65, electro: 1 }), label)).toBeCloseTo(
    17.55,
  );
  expect(fact(p("ally", 1, { cost: 65 }), label)).toBeCloseTo(11.7);
  expect(fact(p("ally", 0, { cost: 65 }), label)).toBeCloseTo(9.75);
  expect(fact(p("particle", 6, { resolve: 59, pickup: 3 }), label)).toBe(60);
  expect(fact(p("particle", 6, { pickup: 2.99 }), label)).toBe(0);
  expect(fact(p("particle", 6, {}, 0), label)).toBe(0);
  expect(fact(p("particle", 6, { resolve: 50, absence: 300 }), label)).toBe(2);
  expect(() => p("burst", 6, { resolve: 61 })).toThrow();
});
it("consumes current Resolve only on the initial slash and combines Eye and A4", () => {
  const v = p("burst", 6, {
    resolve: 12.5,
    eyeAge: 24.99,
    er: 250,
    absence: 299.99,
  });
  expect(v.packets[0].base).toBeCloseTo(5617.5);
  expect(v.packets[0].totalBonus).toBeCloseTo(0.825);
  expect(v.packets[0].defense).toBeCloseTo(5 / 7);
  expect(fact(v, "Resolve after action")).toBe(0);
  expect(fact(v, "Energy per member")).toBe(0);
  expect(p("burst", 0, { eyeAge: 25, er: 200 }, 3).packets[0].totalBonus).toBe(
    0,
  );
});
it("adds spent Resolve to each split and switches talent tables on expiry", () => {
  const s = { stance: 6.999, spent: 12.5, resolve: 10 };
  const v = p("n4", 0, s);
  expect(v.packets[0].base).toBeCloseTo(399.655);
  expect(v.packets[1].base).toBeCloseTo(400.535);
  expect(v.packets.map((x) => x.kind)).toEqual(["burst", "burst"]);
  const charged = p("charged", 0, s);
  expect(charged.packets[0].base).toBeCloseTo(706.775);
  expect(charged.packets[1].base).toBeCloseTo(834.375);
  expect(fact(charged, "Stamina cost")).toBe(20);
  expect(p("n4", 0, { stance: 7 }).packets.map((x) => x.base)).toEqual([
    expect.closeTo(289.82), expect.closeTo(289.82),
  ]);
});
it("separates Energy and C6 triggers with one proc per split attack", () => {
  const s = { stance: 2, refund: 1, cut: 1, refunds: 4, cuts: 4, er: 250 };
  const values = (t: {}) => {
    const v = p("charged", 6, { ...s, ...t });
    return [
      fact(v, "Energy per member"),
      fact(v, "Ally Burst cooldown reduction"),
    ];
  };
  expect(values({})).toEqual([3.61, 1]);
  expect(values({ cut: 0.99 })).toEqual([3.61, 0]);
  expect(values({ refund: 0.99 })).toEqual([0, 1]);
  expect(values({ cuts: 5, refunds: 5 })).toEqual([0, 0]);
});
it("requires damage to coordinate and applies C2 to the Eye only during Isshin", () => {
  const s = { eyeAge: 1, coordinated: 0.9, stance: 1, coop: 1 };
  const hit = p("eye", 6, s).packets[0];
  expect(hit.base).toBeCloseTo(105);
  expect(hit.defense).toBeCloseTo(5 / 7);
  expect(hit.totalBonus).toBe(0);
  expect(p("eye", 6, { ...s, stance: 7 }).packets[0].defense).toBe(0.5);
  for (const t of [{ eyeAge: 25 }, { damage: 0 }, { coordinated: 0.89 }])
    expect(p("eye", 6, { ...s, ...t }).packets).toHaveLength(0);
});
it("starts C4 on swap or natural expiry and excludes self", () => {
  const label = "Ally ATK bonus";
  expect(fact(p("swap", 4, { stance: 3 }), label)).toBe(30);
  expect(fact(p("n1", 4, { stance: 7 }), label)).toBe(30);
  expect(fact(p("n1", 4, { end: 10 }), label)).toBe(0);
  expect(p("n1", 4, { end: 9.99 }).packets[0].base).toBeCloseTo(396.46);
});
it("evaluates every Raiden action", () => {
  for (const a of Object.keys(characterCombatAdapter("raidenshogun")!.actions))
    p(a);
});
