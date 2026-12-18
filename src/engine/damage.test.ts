import { it, expect } from "vitest";
import { evaluate, defaults } from "../data/build";
import { resistanceMultiplier, calculateHit } from "./damage";
it("matches a hand calculation for patch 7.2 Hu Tao N1 and White Tassel R5", () => {
  // (106.4343801 + 401.2935898) × .836496 × 1.48 × 190/390 × .9
  const h = evaluate(defaults);
  expect(h.normal).toBeCloseTo(275.6056877394, 8);
  expect(h.critical).toBeCloseTo(519.241115701, 8);
  expect(h.average).toBeCloseTo(344.869778096, 8);
});
it.each([
  [-0.2, 1.1],
  [0, 1],
  [0.1, 0.9],
  [0.75, 0.25],
  [1, 0.2],
])("handles resistance %s", (r, m) =>
  expect(resistanceMultiplier(r)).toBeCloseTo(m),
);
it("changes the normal attack bonus with refinement", () =>
  expect(evaluate({ ...defaults, rank: 1 }).bonus).toBeCloseTo(0.24));
it("caps crit chance", () => {
  const h = evaluate(defaults);
  expect(calculateHit({ ...h, resistance: 0.1, critRate: 2 }).average).toBe(
    h.critical,
  );
});
it("rejects invalid levels", () =>
  expect(() => evaluate({ ...defaults, enemy: 0 })).toThrow());
it.each([
  "attack",
  "bonus",
  "critRate",
  "critDamage",
  "resistance",
  "talent",
  "level",
  "enemyLevel",
] as const)("rejects non-finite %s even with accompanying breakdown", (key) => {
  const h = evaluate(defaults);
  expect(() => calculateHit({ ...h, [key]: NaN })).toThrow(RangeError);
});
