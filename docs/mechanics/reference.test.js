import { expect, it } from "vitest";

// Specification checks only. These deliberately do not call production formulas.
// Published table values are rounded, so allow propagation of ±0.005 in L.
it.each([
  [90, 1446.85, 3978.85, 2170.28, 4340.56],
  [95, 1561.47, 4294.04, 2342.2, 4684.4],
  [100, 1674.81, 4605.73, 2512.21, 5024.43],
])(
  "reconciles KQM level %i with three reaction tables",
  (level, L, overload, superconduct, hyperbloom) => {
    for (const [k, published] of [
      [2.75, overload],
      [1.5, superconduct],
      [3, hyperbloom],
    ]) {
      expect(Math.abs(k * L - published)).toBeLessThanOrEqual(
        (k + 1) * 0.005 + 1e-9,
      );
    }
  },
);
it("distinguishes DEF reduction from ignore", () => {
  expect(190 / (190 + 200 * 0.7 * 0.8)).toBeCloseTo(190 / 302, 10);
});
it("uses separate EM curves for amplification, addition, transformative and shields", () => {
  expect(1.5 * (1 + (2.78 * 1400) / 2800)).toBeCloseTo(3.585, 10);
  expect(1.15 * 1000 * (1 + (5 * 1200) / 2400)).toBeCloseTo(4025, 10);
  expect(3 * 1000 * (1 + (16 * 2000) / 4000) * 0.9).toBeCloseTo(24300, 10);
  expect(1851.0603 * (1 + (4.44 * 1400) / 2800) * 2.5).toBeCloseTo(
    14901.035415,
    6,
  );
});
const rank = (values) =>
  [...values]
    .sort((a, b) => b - a)
    .reduce((s, v, i) => s + v * [0.6, 0.3, 0.05, 0.05][i], 0);
it.each([
  [3, 1.8],
  [1.6, 0.96],
])(
  "reconciles contributor coefficient %f with the alternative normalization",
  (k, other) => {
    for (const n of [2, 3, 4]) {
      const x = [900, 500, 200, 100].slice(0, n);
      expect(rank(x.map((v) => k * v))).toBeCloseTo(
        x.reduce((s, v, i) => s + other * v * [1, 0.5, 1 / 12, 1 / 12][i], 0),
        9,
      );
    }
  },
);
it("ranks after the crit roll when contributors can swap places", () => {
  expect((rank([100, 150]) + rank([200, 150])) / 2).toBe(142.5);
  expect(rank([150, 150])).toBe(135);
});
it("keeps a direct Lunar flat addition outside both bonus factors", () => {
  expect(
    (3 * 1000 * 1.1 * (1 + (6 * 2000) / 4000 + 0.2) + 100) * 2 * 0.9 * 1.1,
  ).toBeCloseTo(27640.8, 7);
});
it("checks Stellar field and vortex tiers", () => {
  const conduct = (n) => (n === 0 ? 1 : 1.4 + 0.05 * Math.min(12, n));
  expect([0, 1, 6, 12, 15].map(conduct)).toEqual([1, 1.45, 1.7, 2, 2]);
  expect([0.75, 2, 3].map((k) => rank([k * 1000, k * 500]))).toEqual([
    562.5, 1500, 2250,
  ]);
});
