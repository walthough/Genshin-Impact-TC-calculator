import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
import { characterCombatAdapter } from "./characterCombat";
import { resolveBuffs } from "./buffs";
const bow = (a: string, c = 0, s = {}, asc = 6) =>
  preview("chasca", a, c, { atk: 1000, ...s }, asc);
const ice = (a: string, c = 0, s = {}, asc = 6) =>
  preview("citlali", a, c, { atk: 1000, em: 375, ...s }, asc);
it("splits arrows and gates mounted attacks", () => {
  expect(bow("n4").packets.map((p) => p.base)).toEqual([
    254.672, 254.672, 254.672,
  ]);
  expect(bow("tap", 0, { points: 0 }).packets).toHaveLength(0);
  expect(bow("skill", 3).packets[0].base).toBeCloseTo(750);
  expect(bow("charged", 0, { flight: 0.75 }).packets[0].base).toBeCloseTo(1116);
});
it("separates teammate count from type count and reverses partial loads", () => {
  const s = { first: 1, second: 1, third: 2, success: 0 };
  const p = bow("hold", 0, s);
  expect(fact(p, "Conversion chance")).toBe(66.7);
  expect(p.packets.map((x) => x.element)).toEqual([
    "Pyro",
    "Pyro",
    "Hydro",
    "Anemo",
    "Anemo",
    "Anemo",
  ]);
  expect(p.packets[0].base).toBeCloseTo(1665.72);
  expect(p.packets[0].totalBonus).toBe(0.35);
  expect(
    bow("hold", 1, { ...s, loaded: 3, roll3: 2 }).packets.map((x) => x.element),
  ).toEqual(["Hydro", "Pyro", "Anemo"]);
  expect(() => bow("hold", 1, { first: 1, roll2: 1 })).toThrow();
});
it("limits C2 and Fatal Rounds to their own packets and windows", () => {
  const s = { first: 1, second: 2, loaded: 2, fatal: 2.99 };
  const p = bow("hold", 6, s).packets;
  expect(p).toHaveLength(7);
  expect(p[0].totalBonus).toBe(0.65);
  expect(p[0].critical / p[0].normal).toBeCloseTo(2.7);
  expect(p[1].base).toBe(4000);
  expect(p[1].totalBonus).toBe(0);
  expect(p[1].critical / p[1].normal).toBeCloseTo(1.5);
  expect(bow("hold", 6, { ...s, spent: 1 }).packets).toHaveLength(3);
  expect(fact(bow("hold", 6, { ...s, fatal: 3 }), "Fatal Rounds granted")).toBe(
    3,
  );
});
it("keeps passive and C4 separate from Shining shell buffs", () => {
  expect(bow("night", 0, {}, 3).packets).toHaveLength(0);
  expect(bow("night", 2, { first: 2 }).packets[0].base).toBeCloseTo(2498.58);
  const p = bow("burst", 5, { first: 1, second: 1 });
  expect(p.packets.map((x) => Math.round(x.base * 10))).toEqual([
    11000, 25850, 40000, 25850, 25850, 25850, 12925, 12925,
  ]);
  expect(fact(p, "Energy restored")).toBe(6);
});
it("uses shield EM once and resets Blades on recast", () => {
  const p = ice("skill", 3, { blades: 15 });
  expect(fact(p, "Shield")).toBeCloseTo(5437.4082);
  expect(fact(p, "Stellar Blades")).toBe(10);
  expect(fact(p, "Nightsoul points")).toBe(24);
  expect(ice("charged").packets[0].base).toBeCloseTo(992);
});
it("starts at 50, sustains until empty and gates C4 independently", () => {
  const s = { age: 19.99, points: 49, c4: 8 };
  expect(ice("storm", 4, s).packets).toHaveLength(0);
  const p = ice("storm", 4, { ...s, fire: 1 });
  expect(p.packets.map((x) => Math.round(x.base * 100))).toEqual([
    66280, 900000,
  ]);
  expect(fact(p, "Energy restored")).toBe(8);
  expect(ice("storm", 4, { ...s, points: 50, c4: 7.99 }).packets).toHaveLength(
    1,
  );
  expect(ice("storm", 6, { age: 20 }).packets).toHaveLength(0);
  const c6 = ice("storm", 6, { age: 0, cifra: 24 });
  expect(c6.packets.map((p) => p.totalBonus)).toEqual([24 * 0.025, 24 * 0.025]);
  expect(fact(c6, "Cifra")).toBe(40);
});
it("refreshes shred even while reaction gains are cooling down", () => {
  const s = { age: 10, last: 7.99, bladeAge: 8, blades: 10, points: 95 };
  const p = ice("reaction", 2, s);
  expect(fact(p, "Stellar Blades")).toBe(13);
  expect(fact(p, "Nightsoul points")).toBe(95);
  expect(fact(p, "Pyro and Hydro RES reduction")).toBe(40);
  expect(fact(ice("reaction", 2, { ...s, last: 8 }), "Nightsoul points")).toBe(
    100,
  );
  expect(
    fact(ice("ally", 2, { mark: 12 }), "Pyro and Hydro RES reduction"),
  ).toBe(0);
});
it("checks active ally, hit kind and element for C1, C2 and C6", () => {
  const p = ice("ally", 6, { age: 2, blades: 1, mark: 11, cifra: 40 });
  expect(fact(p, "Stellar Blades")).toBe(0);
  const event = {
    time: 0,
    actor: "ally",
    active: "ally",
    kind: "skill",
    element: "Hydro",
    hp: 1,
  };
  const b = resolveBuffs(p.buffs, event);
  expect(b.modifiers).toMatchObject({
    extraBonus: 0.6,
    flatBonus: 1000,
    resReduction: 0.4,
  });
  expect(b.sources[0].em).toBe(250);
  for (const patch of [
    { active: "other" },
    { kind: "proc" },
    { actor: "citlali" },
  ])
    expect(
      resolveBuffs(p.buffs, { ...event, ...patch }).modifiers.flatBonus,
    ).toBeUndefined();
});
it("separates Burst and skull scaling and converts points only during C6", () => {
  const p = ice("burst", 5, { targets: 5 });
  expect(p.packets[0].base).toBeCloseTo(12720);
  expect(fact(p, "Skulls summoned")).toBe(3);
  expect(ice("skull", 5).packets[0].base).toBeCloseTo(1680);
  expect(fact(ice("night", 6), "Nightsoul points")).toBe(4);
  expect(fact(ice("skill", 6, { cifra: 40 }), "Cifra")).toBe(24);
  expect(ice("burst", 6, { age: 1, cifra: 20 }).packets[0].totalBonus).toBe(1);
  expect(() => ice("storm", 6, { points: 101 })).toThrow();
});
it("evaluates every action at C6", () => {
  for (const slug of ["chasca", "citlali"])
    for (const action of Object.keys(characterCombatAdapter(slug)!.actions))
      preview(slug, action, 6);
});
