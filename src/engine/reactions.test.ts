import { it, expect } from "vitest";
import { resolveReaction, type ReactionInput } from "./reactions";
import { calculateHit, calculateConventionalHit } from "./damage";
import { evaluate, defaults } from "../data/build";
const pyro: ReactionInput = { trigger: "Pyro", aura: "Hydro", em: 0 };
const electro: ReactionInput = { trigger: "Electro", aura: "Quicken", em: 0 };
const hit = {
  level: 90,
  enemyLevel: 90,
  attack: 1000,
  talent: 2,
  bonus: 0.5,
  resistance: 0.1,
  critRate: 0.5,
  critDamage: 1,
};
it.each([
  ["Hydro", "Pyro", "Vaporize", 2],
  ["Pyro", "Hydro", "Vaporize", 1.5],
  ["Pyro", "Cryo", "Melt", 2],
  ["Cryo", "Pyro", "Melt", 1.5],
] as const)("resolves %s on %s", (trigger, aura, name, k) => {
  expect(resolveReaction({ trigger, aura, em: 0 }, 90)).toMatchObject({
    name,
    coefficient: k,
    amplification: k,
    additiveReaction: 0,
  });
});
it.each([
  ["Physical", "Hydro"],
  ["Pyro", "None"],
  ["Cryo", "Cryo"],
  ["Electro", "None"],
  ["Pyro", "Quicken"],
] as const)("leaves %s on %s unmodified", (trigger, aura) => {
  expect(
    resolveReaction({ trigger, aura, em: 500, bonuses: { Melt: 0.5 } }, 90),
  ).toMatchObject({ name: "None", amplification: 1, additiveReaction: 0 });
});
it.each([
  ["Dendro", "Electro"],
  ["Electro", "Dendro"],
] as const)(
  "establishes Quicken on %s + %s without direct damage",
  (trigger, aura) => {
    expect(resolveReaction({ trigger, aura, em: 500 }, 90)).toMatchObject({
      name: "Quicken",
      amplification: 1,
      additiveReaction: 0,
    });
  },
);
it("uses trigger EM and only the applicable reaction bonus", () => {
  const r = resolveReaction(
    { ...pyro, em: 1400, bonuses: { Vaporize: 0.15, Melt: 0.5 } },
    90,
  );
  expect(r.emBonus).toBeCloseTo(1.39);
  expect(r.amplification).toBeCloseTo(3.81);
});
it.each([
  ["Electro", "Aggravate", 1.15],
  ["Dendro", "Spread", 1.25],
] as const)(
  "adds %s scaling before DMG, DEF, RES and CRIT",
  (trigger, name, k) => {
    const x = calculateHit({
      ...hit,
      baseMultiplier: 2,
      flatBonus: 100,
      reaction: { ...electro, trigger, em: 1200, bonuses: { [name]: 0.2 } },
    });
    expect(x.reaction?.name).toBe(name);
    const extra = 1446.853458 * k * 3.7;
    expect(x.base).toBeCloseTo(4100 + extra, 8);
    expect(x.normal).toBeCloseTo((4100 + extra) * 1.5 * 0.5 * 0.9, 8);
    expect(x.average).toBeCloseTo(x.normal * 1.5, 8);
    expect(x.critical).toBeCloseTo(x.normal * 2, 8);
  },
);
it.each([
  [1, 17.165605],
  [80, 1077.443668],
  [90, 1446.853458],
  [95, 1561.468],
  [100, 1674.8092],
])("uses the player curve at %i", (level, L) => {
  expect(resolveReaction(electro, level).additiveReaction).toBeCloseTo(
    1.15 * L,
    8,
  );
});
it("amplifies mixed scaling and flat bonuses exactly once", () => {
  const x = calculateConventionalHit({
    ...hit,
    terms: [
      { stat: "hp", value: 10000, coefficient: 0.1 },
      { stat: "em", value: 100, coefficient: 2 },
    ],
    flatBonus: 300,
    reaction: { ...pyro, aura: "Cryo" },
  });
  expect(x.normal).toBeCloseTo(1500 * 1.5 * 0.5 * 0.9 * 2);
});
it.each([0, 91, 99, 101, 1.5, NaN])(
  "rejects unsupported additive level %s",
  (level) => expect(() => resolveReaction(electro, level)).toThrow(RangeError),
);
it.each([
  { em: -1 },
  { em: NaN },
  { em: Infinity },
  { bonuses: { Vaporize: NaN } },
  { bonuses: { Vaporize: -1 } },
])("rejects invalid reaction input %o", (bad) =>
  expect(() => resolveReaction({ ...pyro, ...bad }, 90)).toThrow(RangeError),
);
it.each([{ amplification: 2 }, { additiveReaction: 300 }])(
  "prevents double counting raw modifiers",
  (raw) =>
    expect(() => calculateHit({ ...hit, ...raw, reaction: pyro })).toThrow(
      RangeError,
    ),
);
const build = { ...defaults, skill: 10, aura: 1 };
it("uses post-buff EM and manual and team reaction bonuses", () => {
  const x = evaluate({
    ...build,
    em: 1200,
    vaporizeBonus: 10,
    buffs: [
      {
        id: "support",
        source: "Share",
        target: "team",
        owner: "ally",
        effect: () => ({
          stats: { em: 200 },
          reactionBonuses: { Vaporize: 0.05, Melt: 0.2 },
        }),
      },
    ],
  });
  expect(x.average).toBeCloseTo(
    evaluate({ ...defaults, skill: 10 }).average * 3.81,
    8,
  );
});
it("switches to Melt and drops amplification on expiry", () => {
  expect(
    evaluate({ ...build, aura: 2, meltBonus: 15 }).amplificationMultiplier,
  ).toBeCloseTo(2.3);
  expect(evaluate({ ...build, skillAge: 9 }).average).toBe(
    evaluate(defaults).average,
  );
});
it("rejects invalid aura selections", () =>
  expect(() => evaluate({ ...defaults, aura: 4 })).toThrow(RangeError));
it("isolates Quicken preview bonuses from the equipped hit", () => {
  expect(
    evaluate({ ...build, spreadBonus: 60, aggravateBonus: 80 }).average,
  ).toBe(evaluate(build).average);
});
it("reads every exported level from the correct curve without gaps", () => {
  let last = 0;
  for (let i = 1; i <= 90; i++) {
    const value = resolveReaction(electro, i).additiveReaction;
    expect(value).toBeGreaterThan(last);
    last = value;
  }
});
it("rejects malformed reaction buff values", () => {
  expect(() =>
    evaluate({
      ...build,
      buffs: [
        {
          id: "bad",
          source: "bad",
          owner: "ally",
          target: "team",
          effect: () => ({ reactionBonuses: { Melt: Infinity } }),
        },
      ],
    }),
  ).toThrow(RangeError);
});
it("stacks distinct eligible effects and ignores expired ones", () => {
  const buffs = [0, 1, 2].map((i) => ({
    id: String(i),
    source: "Share",
    target: "team" as const,
    owner: "ally",
    duration: i + 1,
    effect: () => ({ reactionBonuses: { Vaporize: 0.1 } }),
  }));
  expect(
    evaluate({ ...build, buffs, skillAge: 1 }).amplificationMultiplier,
  ).toBeCloseTo(1.8);
});
