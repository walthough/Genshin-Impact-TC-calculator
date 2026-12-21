import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
import { characterCombatAdapter } from "./characterCombat";
import { resolveBuffs } from "./buffs";
const dragon = (action: string, c = 0, s = {}, asc = 6) =>
  preview("durin", action, c, { atk: 1000, ...s }, asc);
const lamp = (action: string, c = 0, s = {}, asc = 6) =>
  preview("flins", action, c, { atk: 1000, baseAtk: 500, ...s }, asc);
const ally = {
  actor: "other",
  active: "other",
  element: "Electro",
  kind: "skill",
  time: 0,
  hp: 1,
};
it("splits Wingslash and Denial, applying the combat and refund gates", () => {
  expect(dragon("n3").packets.map((p) => p.base)).toEqual([291.617, 291.617]);
  expect(dragon("charged").packets[0].base).toBeCloseTo(1134.34);
  expect(dragon("darkness").packets.map((p) => p.base)).toEqual([
    expect.closeTo(722.4), 532, 646.4,
  ]);
  expect(fact(dragon("purity", 5, { refund: 6 }), "Energy restored")).toBe(15);
  for (const s of [{ refund: 5.99 }, { combat: 0 }])
    expect(fact(dragon("purity", 0, s), "Energy restored")).toBe(0);
});
it("defaults to white at 30s and only reduces DEF after contact", () => {
  const p = dragon("burst", 6, { denial: 30 });
  expect(p.packets.map((x) => x.base)).toEqual([1487, 1205, 1398]);
  expect(p.packets[0].defense).toBeCloseTo(1 / 1.7);
  expect(p.packets[1].defense).toBeCloseTo(1 / 1.49);
  expect(
    dragon("dragon", 6, { burstAge: 18, white: 6 }).packets[0]
      .effectiveDefReduction,
  ).toBe(0);
  expect(dragon("dragon", 6, { burstAge: 20 }).packets).toHaveLength(0);
});
it("refreshes Cycle and Fusion, puts C1 outside the Fusion multiplier and rolls C4 per hit", () => {
  const p = dragon("burst", 6, {
    denial: 29.99,
    spent: 10,
    cycle: 0,
    free2: 1,
    first: 1,
    third: 2,
    hexerei: 1,
  });
  expect(fact(p, "Cycle remaining")).toBe(16);
  expect(fact(p, "Fusion remaining")).toBe(10);
  expect(p.packets[0].base).toBeCloseTo(3068);
  expect(p.packets[0].defense).toBeCloseTo(1 / 1.3);
  expect(p.packets.map((x) => x.totalBonus)).toEqual([0.4, 0.9, 0.9]);
  expect(p.packets.map((x) => x.amplificationMultiplier)).toEqual([
    expect.closeTo(2.55),
    1,
    expect.closeTo(3.4),
  ]);
  const s = { burstAge: 1, dark: 1, cycle: 2, spent: 9, atk: 2600 };
  const hit = dragon("dragon", 1, s);
  expect(hit.packets[0].base).toBeCloseTo(2600 * (1.2984 * 1.75 + 1.5));
  expect(fact(hit, "Cycle remaining")).toBe(0);
  expect(fact(hit, "Fusion remaining")).toBe(0);
  expect(
    dragon("dragon", 1, { ...s, cycle: 0, spent: 10 }).packets[0].base,
  ).toBeCloseTo(2600 * 1.2984);
  expect(dragon("dragon", 0, s, 3).packets[0].base).toBeCloseTo(2600 * 1.2984);
});
it("keeps ally quotas individual and separates Pyro reaction recipients and expiries", () => {
  const s = {
    burstAge: 9,
    overload: 5.99,
    burning: 6,
    melt: 1,
    cycle: 1,
    hexerei: 1,
  };
  const p = dragon("ally", 2, s);
  expect(fact(p, "Cycle remaining")).toBe(0);
  const mods = (change = {}) =>
    resolveBuffs(p.buffs, { ...ally, ...change }).modifiers;
  expect(mods().flatBonus).toBe(600);
  expect(mods().resReduction).toBeCloseTo(0.35);
  expect(mods({ active: "durin", element: "Cryo" })).toEqual({
    extraBonus: 0.5,
  });
  expect(mods({ kind: "proc", element: "Dendro" })).toEqual({});
  expect(
    dragon("purity", 0, { ...s, hexerei: 0 }).packets[0].effectiveResistance,
  ).toBeCloseTo(-0.1);
  expect(dragon("purity", 0, s, 0).packets[0].effectiveResistance).toBeCloseTo(
    0.1,
  );
  expect(
    dragon("purity", 0, { ...s, burstAge: 1, melt: -1 }).packets[0]
      .effectiveResistance,
  ).toBeCloseTo(0.1);
});
it("converts Manifest attacks, prevents plunges, stops on swap, and limits particles", () => {
  const p = lamp("n4", 0, { age: 9.99, particle: 2, generated: 4 });
  expect(p.packets.map((x) => x.base)).toEqual([417.252, 417.252]);
  expect(fact(p, "Electro particles gained")).toBe(1);
  for (const s of [{ generated: 5 }, { particle: 1.99 }])
    expect(
      fact(lamp("n4", 0, { age: 1, ...s }), "Electro particles gained"),
    ).toBe(0);
  expect(lamp("charged", 0, { age: 1 }).packets[0].base).toBeCloseTo(1149.6);
  expect(lamp("low", 0, { age: 1 }).packets).toHaveLength(0);
  for (const s of [{ age: 10 }, { age: 1, left: 1 }])
    expect(lamp("n4", 0, s).packets[0].base).toBeCloseTo(320.389);
});
it("gates Spearstorm and C1 Energy separately", () => {
  expect(lamp("spear", 0, { age: 5, storm: 4 }).packets).toHaveLength(0);
  expect(lamp("spear", 1, { age: 5, storm: 4 }).packets[0].base).toBeCloseTo(
    1784,
  );
  expect(lamp("spear", 5, { age: 5 }).packets[0].base).toBeCloseTo(2230 * 1.1);
  expect(fact(lamp("reaction", 1, { refund: 5.5 }), "C1 Energy restored")).toBe(
    8,
  );
  expect(
    fact(lamp("reaction", 1, { refund: 5.49 }), "C1 Energy restored"),
  ).toBe(0);
});
it("splits the conventional opener and cloud-dependent middle phases", () => {
  const p = lamp("burst", 3, { gleam: 1, cloud: 1, bonus: 100 });
  expect(p.packets).toHaveLength(6);
  expect(p.packets[0].base).toBeCloseTo(3248);
  expect(p.packets[0].effectiveResistance).toBe(0.1);
  expect(p.packets[1].normal).toBeCloseTo(
    203 * 3 * 1.07 * (1.2 + 480 / 2080) * 1.075,
  );
  expect(p.packets[5].scaled).toBeCloseTo(1461.6);
  for (const s of [
    { cloud: 1 },
    { gleam: 1 },
    { storm: 6 },
    { storm: 1, used: 1 },
  ])
    expect(lamp("burst", 0, s).packets).toHaveLength(4);
});
it("uses distinct Symphony scaling, capped C4 EM and additive C6 elevation", () => {
  const p = lamp("burst", 6, { storm: 5.99, gleam: 1, cloud: 1, atk: 2200 });
  expect(p.packets).toHaveLength(2);
  expect(fact(p, "Energy cost")).toBe(30);
  expect(fact(p, "EM added")).toBe(220);
  expect(p.packets[0].normal).toBeCloseTo(
    2300 * 0.8932 * 3 * 1.14 * (1.2 + 1320 / 2220) * 0.9 * 1.45,
  );
  expect(p.packets[1].effectiveResistance).toBeCloseTo(-0.15);
  expect(p.packets[1].scaled).toBeCloseTo(2300 * 1.2992);
  expect(
    lamp("burst", 0, { storm: 1, gleam: 1 }, 0).packets[0].normal,
  ).toBeCloseTo(714.56 * 3 * 1.07 * 0.9);
  expect(fact(lamp("burst", 0, { atk: 2100 }), "EM added")).toBe(160);
});
it("adds just one C2 strike and shreds Electro only after the first Electro hit", () => {
  const s = { age: 3, storm: 2, gleam: 1, electro: 7 };
  const p = lamp("n4", 2, s);
  expect(p.packets.map((x) => x.effectiveResistance)).toEqual([
    0.1, -0.15, -0.15,
  ]);
  expect(p.packets[2].scaled).toBe(500);
  expect(resolveBuffs(p.buffs, ally).modifiers.resReduction).toBe(0.25);
  expect(lamp("n4", 2, { ...s, normal: 1 }).packets).toHaveLength(2);
  expect(lamp("n1", 2, { ...s, storm: 6 }).packets).toHaveLength(1);
  expect(
    lamp("n1", 2, { ...s, electro: 6.99 }).packets[0].effectiveResistance,
  ).toBeCloseTo(-0.15);
});
it("runs every action and rejects invalid stack counts and switches", () => {
  for (const slug of ["durin", "flins"])
    for (const action of Object.keys(characterCombatAdapter(slug)!.actions))
      preview(slug, action, 6);
  expect(() => dragon("dragon", 6, { spent: 11 })).toThrow();
  expect(() => lamp("burst", 6, { cloud: 0.5 })).toThrow();
});
