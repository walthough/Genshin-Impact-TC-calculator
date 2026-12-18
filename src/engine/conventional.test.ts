import { it, expect } from "vitest";
import { calculateHit, calculateConventionalHit, type Hit } from "./damage";
import { defaults, evaluate } from "../data/build";

const hit: Hit = {
  level: 90,
  enemyLevel: 90,
  attack: 1000,
  talent: 1,
  bonus: 0,
  resistance: 0,
  critRate: 0.5,
  critDamage: 1,
};
const mixed = [
  { stat: "atk", value: 1000, coefficient: 1.5, multiplier: 2 },
  { stat: "hp", value: 20000, coefficient: 0.05 },
  { stat: "def", value: 500, coefficient: 0.6 },
  { stat: "em", value: 200, coefficient: 2 },
  { stat: "fixed", value: 100, coefficient: 1 },
] as const;
it("sums independently scaled terms before flat additions", () => {
  const x = calculateConventionalHit({ ...hit, terms: mixed, flatBonus: 200 });
  expect(x.contributions.map((t) => t.amount)).toEqual([
    3000, 1000, 300, 400, 100,
  ]);
  expect(x.scaled).toBe(4800);
  expect(x.base).toBe(5000);
  expect(x.normal).toBe(2500);
});
it("can calculate a pure HP hit without ATK", () => {
  const { attack, talent, ...common } = hit;
  expect(
    calculateConventionalHit({ ...common, terms: [mixed[1]] }).normal,
  ).toBe(500);
});
it("applies base modifiers before additions, then additive DMG bonuses and reduction, then elevation", () => {
  const x = calculateHit({
    ...hit,
    baseMultiplier: 1.5,
    flatBonus: 500,
    bonus: 0.3,
    extraBonus: 0.2,
    damageReduction: 0.25,
    elevation: 0.2,
  });
  expect(x.base).toBe(2000);
  expect(x.bonusMultiplier).toBeCloseTo(1.25);
  expect(x.normal).toBeCloseTo(1500);
  expect(x.critical).toBeCloseTo(3000);
  expect(x.average).toBeCloseTo(2250);
});
it("accepts precomputed reaction values at distinct stages", () => {
  const x = calculateHit({
    ...hit,
    baseMultiplier: 2,
    additiveReaction: 100,
    bonus: 0.5,
    amplification: 1.5,
  });
  expect(x.normal).toBeCloseTo(2362.5);
});
it.each([
  [0, 0, 390],
  [0.3, 0, 330],
  [0, 0.2, 350],
  [0.3, 0.2, 302],
  [0.9, 0, 210],
  [1.2, 0, 210],
  [0, 1, 190],
])(
  "uses DEF reduction %f separately from ignore %f",
  (defReduction, defIgnore, denominator) => {
    expect(
      calculateHit({ ...hit, enemyLevel: 100, defReduction, defIgnore })
        .defense,
    ).toBeCloseTo(190 / denominator, 12);
  },
);
it("subtracts RES shred before evaluating the negative branch", () => {
  const x = calculateHit({ ...hit, resistance: 0.1, resReduction: 0.4 });
  expect(x.effectiveResistance).toBeCloseTo(-0.3);
  expect(x.normal).toBeCloseTo(575);
});
it("supports non-critting packets", () => {
  const x = calculateHit({ ...hit, canCrit: false });
  expect([x.rate, x.normal, x.critical, x.average]).toEqual([0, 500, 500, 500]);
});
it("floors damage at zero when reductions exhaust the bonus bucket", () => {
  expect(
    calculateHit({ ...hit, bonus: -0.5, damageReduction: 0.8 }).average,
  ).toBe(0);
});
it("does not replace explicit zero base multipliers with one", () => {
  expect(
    calculateHit({ ...hit, baseMultiplier: 0, flatBonus: 80 }).normal,
  ).toBe(40);
});
it.each([
  "baseMultiplier",
  "flatBonus",
  "extraBonus",
  "damageReduction",
  "defReduction",
  "defIgnore",
  "resReduction",
  "elevation",
  "additiveReaction",
  "amplification",
])("rejects invalid %s", (key) => {
  expect(() => calculateHit({ ...hit, [key]: Infinity })).toThrow(RangeError);
});
it.each([
  { defIgnore: 1.1 },
  { defReduction: -0.1 },
  { damageReduction: -0.1 },
  { flatBonus: -20 },
  { baseMultiplier: -1 },
  { amplification: -1 },
  { attack: Number.MAX_VALUE, talent: 10 },
])("rejects out-of-domain inputs %o", (bad) =>
  expect(() => calculateHit({ ...hit, ...bad })).toThrow(RangeError),
);
it("rejects missing or malformed scaling terms", () => {
  expect(() => calculateConventionalHit({ ...hit, terms: [] })).toThrow(
    RangeError,
  );
  expect(() =>
    calculateConventionalHit({
      ...hit,
      terms: [{ ...mixed[1], coefficient: NaN }],
    }),
  ).toThrow(RangeError);
});
it("maps manual percent fields once and retains White Tassel", () => {
  const x = evaluate({
    ...defaults,
    baseIncrease: 50,
    extraBonus: 20,
    flatBonus: 123,
    damageReduction: 10,
    elevation: 15,
    defReduction: 30,
    defIgnore: 20,
    resReduction: 40,
  });
  const base = 507.7279699 * 0.836496 * 1.5 + 123;
  expect(x.normal).toBeCloseTo(base * 1.58 * 1.15 * (190 / 302) * 1.15, 8);
  expect(x.bonus).toBe(0.48);
});
it("preserves the level 10 infused reference", () =>
  expect(evaluate({ ...defaults, skill: 10 }).average).toBeCloseTo(1005.74, 2));
