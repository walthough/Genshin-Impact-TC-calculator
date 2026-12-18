import { it, expect } from "vitest";
import {
  directDamage,
  contributorDamage,
  polestar,
  enumerateCrit,
  type Contributor,
} from "./advanced";
const actor = { em: 0, critRate: 0.25, critDamage: 1 };
const a: Contributor = { ...actor, id: "A", level: 90 };
const b = { ...a, id: "B", level: 80 };
const d = { talent: 1000, stats: actor, resistance: 0.1 };
const charged = { name: "Lunar-Charged" } as const;
const crystal = { name: "Lunar-Crystallize" } as const;
const group = { resistance: 0, contributors: [a, b] };
it.each([
  [charged, 3, "Electro"],
  [crystal, 1.6, "Geo"],
  [{ name: "Lunar-Bloom" }, 1, "Dendro"],
  [{ name: "Stellar-Conduct", element: "Cryo", applications: 1 }, 1.45, "Cryo"],
  [
    { name: "Stellar-Conduct", element: "Electro", applications: 6 },
    1.7,
    "Electro",
  ],
  [{ name: "Stellar Swirl", element: "Anemo" }, 1, "Anemo"],
  [{ name: "Stellar Swirl", element: "Cryo" }, 1, "Cryo"],
] as const)(
  "uses the direct coefficient and element for %o",
  (event, k, element) => {
    const x = directDamage({ ...d, event });
    expect(x.element).toBe(element);
    expect(x.normal).toBeCloseTo(900 * k);
    expect(x.critical).toBeCloseTo(1800 * k);
    expect(x.average).toBeCloseTo(1125 * k);
  },
);
it("matches the independent reference fixture for flat placement and elevation", () => {
  const x = directDamage({
    ...d,
    event: charged,
    stats: {
      ...actor,
      em: 2000,
      baseBonus: 0.1,
      reactionBonus: 0.2,
      flat: 100,
      elevation: 0.1,
    },
  });
  expect(x.critical).toBeCloseTo(27640.8, 7);
  expect(x.emBonus).toBe(3);
});
it.each([
  [0, 1, 0.2],
  [1, 1.45, 0.29],
  [6, 1.7, 0.34],
  [12, 2, 0.4],
  [20, 2, 0.4],
])(
  "resolves %i field applications without applying the ordinary bonus twice",
  (n, k, bonus) => {
    expect(polestar(n).coefficient).toBeCloseTo(k);
    expect(polestar(n).ordinaryBonus).toBeCloseTo(bonus);
    expect(
      directDamage({
        ...d,
        event: { name: "Stellar-Conduct", element: "Cryo", applications: n },
      }).normal,
    ).toBeCloseTo(900 * k);
  },
);
it.each([-1, 0.5, Infinity, NaN])("rejects invalid field count %s", (n) =>
  expect(() => polestar(n)).toThrow(),
);
it.each([
  [charged, 3, "Electro"],
  [crystal, 1.6, "Geo"],
  [{ name: "Stellar Swirl", phase: "initial" }, 0.75, "Anemo"],
  [{ name: "Stellar Swirl", phase: "vortex" }, 2, "Cryo"],
  [{ name: "Stellar Swirl", phase: "upgraded" }, 3, "Cryo"],
] as const)(
  "weights individual level multipliers for %o",
  (event, k, element) => {
    const x = contributorDamage({ ...group, event });
    expect(x.element).toBe(element);
    expect(x.normal).toBeCloseTo(
      k * (0.6 * 1446.853458 + 0.3 * 1077.443668),
      7,
    );
    expect(x.critical).toBeCloseTo(2 * x.normal, 7);
  },
);
it("ranks after the roll, not after averaging", () => {
  const x = enumerateCrit([
    { id: "A", normal: 100, critical: 200, rate: 0.5 },
    { id: "B", normal: 150, critical: 150, rate: 0 },
  ]);
  expect(x.average).toBe(142.5);
  expect(x.outcomes.map((o) => o.damage)).toEqual([120, 165]);
  expect(x.outcomes.map((o) => o.ranking[0].id)).toEqual(["B", "A"]);
  expect(x.outcomes.map((o) => o.ranking[0].crit)).toEqual([false, true]);
});
it("weights all 16 outcomes with unequal probabilities and retains attribution", () => {
  const rows = [0.2, 0.3, 0.4, 0.5].map((rate, i) => ({
    id: String(i),
    rate,
    normal: 100,
    critical: 200,
  }));
  const x = enumerateCrit(rows);
  expect(x.outcomes).toHaveLength(16);
  expect(x.outcomes.reduce((s, o) => s + o.probability, 0)).toBeCloseTo(1, 12);
  expect(x.outcomes[0].probability).toBeCloseTo(0.8 * 0.7 * 0.6 * 0.5);
  expect(x.outcomes[15].probability).toBeCloseTo(0.2 * 0.3 * 0.4 * 0.5);
  // Exactly 0,1,2,3,4 crits have probabilities .168,.394,.32,.106,.012.
  expect(x.average).toBeCloseTo(
    0.168 * 100 + 0.394 * 160 + 0.32 * 190 + 0.106 * 195 + 0.012 * 200,
  );
  expect(x.outcomes[0].ranking.map((v) => v.weight)).toEqual([
    0.6, 0.3, 0.05, 0.05,
  ]);
});
it("uses each player’s own stats, caps rates and applies resistance once", () => {
  const x = contributorDamage({
    event: charged,
    resistance: -0.4,
    contributors: [
      { ...a, critRate: -1 },
      {
        ...b,
        em: 2000,
        critRate: 1.5,
        baseBonus: 0.1,
        reactionBonus: 0.2,
        flat: 100,
        elevation: 0.1,
      },
    ],
  });
  const best = (3 * 1077.443668 * 1.1 * 4.2 + 100) * 1.1 * 2 * 1.2;
  expect(x.average).toBeCloseTo(0.6 * best + 0.3 * 3 * 1446.853458 * 1.2, 7);
  expect(x.outcomes).toHaveLength(1);
  expect(x.displayCritChance).toBe(1);
});
it("is invariant to roster order and does not normalize missing weights", () => {
  const one = contributorDamage({
    ...group,
    event: crystal,
    contributors: [a],
  });
  expect(one.normal).toBeCloseTo(0.96 * 1446.853458);
  expect(contributorDamage({ ...group, event: charged }).average).toBeCloseTo(
    contributorDamage({ ...group, event: charged, contributors: [b, a] })
      .average,
  );
});
it("rejects invalid rosters and unsupported levels", () => {
  for (const contributors of [
    [],
    [a, a],
    [{ ...a, id: "" }],
    [{ ...a, level: 91 }],
    ["a", "b", "c", "d", "e"].map((id) => ({ ...a, id })),
  ])
    expect(() =>
      contributorDamage({ ...group, event: charged, contributors }),
    ).toThrow();
});
it.each([
  "em",
  "critDamage",
  "flat",
  "elevation",
  "reactionBonus",
  "baseBonus",
])("validates %s", (key) => {
  for (const value of [-1, Infinity, NaN])
    expect(() =>
      directDamage({ ...d, event: charged, stats: { ...actor, [key]: value } }),
    ).toThrow();
});
it("rejects invalid talent, rate, resistance and unavailable reaction modes", () => {
  expect(() => directDamage({ ...d, event: charged, talent: -1 })).toThrow();
  expect(() =>
    directDamage({ ...d, event: charged, stats: { ...actor, critRate: NaN } }),
  ).toThrow();
  expect(() =>
    contributorDamage({ ...group, event: charged, resistance: NaN }),
  ).toThrow();
  expect(() =>
    // @ts-expect-error direct-only reaction
    contributorDamage({ ...group, event: { name: "Lunar-Bloom" } }),
  ).toThrow();
  expect(() =>
    // @ts-expect-error missing field state
    directDamage({ ...d, event: { name: "Stellar-Conduct", element: "Cryo" } }),
  ).toThrow();
});
it("uses the highest outcome-specific Lunar hit to determine displayed CRIT", () => {
  const x = contributorDamage({
    ...group,
    event: charged,
    contributors: [
      { ...a, critRate: 0.5 },
      { ...b, critRate: 0, flat: 1500 },
    ],
  });
  expect(x.displayCritChance).toBe(0.5);
  expect(x.outcomes.map((o) => o.ranking[0].id)).toEqual(["B", "A"]);
  expect(
    contributorDamage({
      ...group,
      event: { name: "Stellar Swirl", phase: "initial" },
    }).displayCritChance,
  ).toBeNull();
});
it("omits impossible roll combinations and resolves ties in roster order", () => {
  const result = enumerateCrit([
    { id: "first", normal: 100, critical: 200, rate: 1 },
    { id: "second", normal: 200, critical: 400, rate: 0 },
  ]);
  expect(result.outcomes).toHaveLength(1);
  expect(result.outcomes[0].ranking.map((x) => x.id)).toEqual([
    "first",
    "second",
  ]);
  expect(result.average).toBe(180);
});
it("uses high resistance without enemy DEF or conventional bonuses", () => {
  const event = {
    ...d,
    event: charged,
    resistance: 1,
    defReduction: 0.4,
    bonus: 1,
    level: 0,
  };
  expect(directDamage(event).normal).toBe(600);
});
