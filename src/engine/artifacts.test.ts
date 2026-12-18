import { it, expect } from "vitest";
import {
  calculateArtifacts,
  changePiece,
  starter,
  mainValue,
  substats,
  allowed,
  type ArtifactBuild,
  type Substat,
} from "./artifacts";
import { evaluate, defaults } from "../data/build";
const calc = (changes: Partial<ArtifactBuild> = {}) =>
  calculateArtifacts({ ...starter, ...changes });
it("computes a 40-roll Hu Tao allocation and separates its main stats", () => {
  const x = calc();
  expect(x).toMatchObject({
    budget: 20,
    assigned: 20,
    remaining: 0,
    weight: 1,
    fixed: 2,
  });
  expect(x.main).toMatchObject({
    hp: 4780,
    atk: 311,
    hpPct: 0.466,
    Pyro: 0.466,
    critRate: 0.311,
  });
  expect(x.sub.critRate).toBeCloseTo(0.331);
  expect(x.sub.critDamage).toBeCloseTo(0.5958);
  expect(x.sub.em).toBeCloseTo(99.1);
  expect(x.sub.hpPct).toBeCloseTo(0.1984);
  expect(x.total.critRate).toBeCloseTo(0.642);
});
it.each([
  ["hp", 507.88],
  ["atk", 33.08],
  ["def", 39.36],
  ["hpPct", 0.0992],
  ["atkPct", 0.0992],
  ["defPct", 0.124],
  ["critRate", 0.0662],
  ["critDamage", 0.1324],
  ["em", 39.64],
  ["er", 0.1102],
] as const)(
  "fixes two %s rolls even when no rolls are assigned",
  (key, value) => {
    const x = calc({ rolls: {} });
    expect(x.sub[key]).toBeCloseTo(value, 8);
    expect(x.remaining).toBe(20);
  },
);
it("matches published KQMS distribution example", () => {
  const x = calc({ rolls: { critRate: 8, critDamage: 10, atkPct: 2 } });
  expect(x.sub.atkPct).toBeCloseTo(0.1984);
  expect(x.sub.critDamage).toBeCloseTo(0.7944);
});
it.each([
  ["hp", 4780, 3571],
  ["atk", 311, 232],
  ["hpPct", 0.466, 0.348],
  ["atkPct", 0.466, 0.348],
  ["defPct", 0.583, 0.435],
  ["em", 186.5, 139.3],
  ["er", 0.518, 0.387],
  ["critRate", 0.311, 0.232],
  ["critDamage", 0.622, 0.464],
  ["Physical", 0.583, 0.435],
  ["healing", 0.359, 0.268],
] as const)("uses max level %s values", (key, five, four) => {
  expect(mainValue(key, 5)).toBe(five);
  expect(mainValue(key, 4)).toBe(four);
});
it("supports all seven elements and restricts slot choices", () => {
  for (const key of [
    "Anemo",
    "Geo",
    "Electro",
    "Hydro",
    "Dendro",
    "Pyro",
    "Cryo",
  ] as const) {
    expect(mainValue(key, 5)).toBe(0.466);
    expect(mainValue(key, 4)).toBe(0.348);
  }
  expect(() => changePiece(starter, "sands", { main: "critRate" })).toThrow();
  expect(() => changePiece(starter, "flower", { main: "em" })).toThrow();
  expect(() => changePiece(starter, "goblet", { main: "er" })).toThrow();
  expect(() => changePiece(starter, "circlet", { main: "Physical" })).toThrow();
});
it("counts flat and percent caps independently and handles three identical mains", () => {
  let b = starter;
  for (const slot of ["sands", "goblet", "circlet"] as const)
    b = changePiece(b, slot, { main: "hpPct" });
  const x = calculateArtifacts(b);
  expect(x.caps).toMatchObject({ hp: 8, atk: 8, hpPct: 4, critRate: 10 });
  expect(x.main.hpPct).toBeCloseTo(1.398);
});
it("returns invalidated rolls without mutating the old build", () => {
  const b = { ...starter, rolls: { critDamage: 10, critRate: 8, em: 2 } };
  const next = changePiece(b, "circlet", { main: "critDamage" });
  expect(next.rolls.critDamage).toBe(8);
  expect(calculateArtifacts(next).remaining).toBe(2);
  expect(b.rolls.critDamage).toBe(10);
});
it("weights all substats and reduces only the assignable budget for mixed rarity", () => {
  let b = starter;
  for (const slot of ["flower", "plume", "sands", "circlet"] as const)
    b = changePiece(b, slot, { rarity: 4 });
  const x = calculateArtifacts(b);
  expect(x.weight).toBeCloseTo(0.84);
  expect(x.budget).toBe(12);
  expect(x.assigned).toBe(12);
  expect(x.sub.hp).toBeCloseTo(0.84 * 507.88);
  expect(x.main).toMatchObject({
    hp: 3571,
    atk: 232,
    hpPct: 0.348,
    critRate: 0.232,
    Pyro: 0.466,
  });
});
it("supports all four-star pieces", () => {
  let b = starter;
  for (const slot of Object.keys(allowed) as (keyof typeof allowed)[])
    b = changePiece(b, slot, { rarity: 4 });
  expect(calculateArtifacts(b)).toMatchObject({ budget: 10, weight: 0.8 });
});
it.each([
  { critRate: 9 },
  { critRate: 8, critDamage: 10, em: 3 },
  { atk: -1 },
  { em: 0.5 },
  { def: NaN },
  { hp: Infinity },
  { unknown: 2 },
])("rejects invalid roll input %o", (rolls) => {
  expect(() =>
    calc({ rolls: rolls as Partial<Record<Substat, number>> }),
  ).toThrow();
});
it("permits custom allocation without KQMS fixed rolls", () => {
  const x = calc({ mode: "custom", rolls: { critRate: 14, em: 10 } });
  expect(x.fixed).toBe(0);
  expect(x.remaining).toBe(16);
  expect(x.sub.critRate).toBeCloseTo(14 * 0.0331);
  expect(x.sub.er).toBe(0);
});
it("supports actual substat entry and rejects main stat collisions and fifth substats", () => {
  const flower = {
    ...starter.pieces.flower,
    subs: { hpPct: 0.1, critRate: 0.05, em: 50, er: 0.1 },
  };
  const b = {
    ...starter,
    mode: "pieces" as const,
    pieces: { ...starter.pieces, flower },
  };
  expect(calculateArtifacts(b).sub).toMatchObject(flower.subs);
  for (const subs of [{ hp: 20 }, { ...flower.subs, atk: 20 }, { em: -5 }])
    expect(() =>
      calculateArtifacts({
        ...b,
        pieces: { ...b.pieces, flower: { ...flower, subs } },
      }),
    ).toThrow();
});
it("applies artifacts before HP conversion and uses only matching goblet bonuses", () => {
  const x = evaluate({ ...defaults, skill: 10, artifacts: starter });
  expect(x.stats.total.hp).toBeCloseTo(15552.3066196 * 1.6644 + 4780 + 507.88);
  expect(x.attack).toBeCloseTo(
    507.7279699 * 1.0992 + 311 + 33.08 + x.stats.total.hp * 0.06256,
  );
  expect(x.totalBonus).toBeCloseTo(0.48 + 0.466);
  expect(evaluate({ ...defaults, artifacts: starter }).totalBonus).toBe(0.48);
  expect(
    evaluate({
      ...defaults,
      artifacts: changePiece(starter, "goblet", { main: "Physical" }),
    }).totalBonus,
  ).toBeCloseTo(0.48 + 0.583);
});
it("checks ER against the whole build and keeps the original unconfigured hit", () => {
  const b = { ...defaults, artifacts: starter, erTarget: 120 };
  expect(evaluate(b).erMet).toBe(false);
  expect(evaluate({ ...b, er: 9 }).erMet).toBe(true);
  expect(evaluate(defaults).average).toBeCloseTo(344.869778096, 8);
});
it("revalidates substats on a main change", () => {
  const b = changePiece({ ...starter, mode: "pieces" }, "sands", {
    subs: { er: 0.1, atk: 20 },
  });
  const changed = changePiece(b, "sands", { main: "er" });
  expect(changed.pieces.sands.subs).toEqual({ atk: 20 });
  expect(b.pieces.sands.subs).toEqual({ er: 0.1, atk: 20 });
});
it("passes EM through to reactions without increasing Overloaded from goblet damage", () => {
  const s = { ...defaults, skill: 10, aura: 3, artifacts: starter };
  const x = evaluate(s);
  expect(x.packet?.em).toBeCloseTo(99.1);
  expect(x.packet?.average).toBe(
    evaluate({
      ...s,
      artifacts: changePiece(starter, "goblet", { main: "Cryo" }),
    }).packet?.average,
  );
  expect(evaluate({ ...s, skillAge: 9 }).goblet).toBe(0);
});
it("adds main and substat ER and checks exact target boundaries", () => {
  const b = changePiece(starter, "sands", { main: "er" });
  expect(evaluate({ ...defaults, artifacts: b, erTarget: 162.82 }).erMet).toBe(
    true,
  );
  expect(evaluate({ ...defaults, artifacts: b, erTarget: 162.83 }).erMet).toBe(
    false,
  );
});
