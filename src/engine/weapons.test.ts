import { it, expect } from "vitest";
import { weaponEffect, polearms, type WeaponContext } from "./weapons";
import { evaluate, defaults } from "../data/build";
import type { Conditions } from "./setEffects";
import { calculatePacket } from "./transformative";
import { directDamage } from "./advanced";
function passive(
  slug: string,
  input: Conditions = {},
  c: Partial<WeaponContext> = {},
  rank = 1,
) {
  return weaponEffect(
    slug,
    rank,
    0,
    { kind: "normal", element: "Pyro", baseAtk: 800, ...c },
    input,
  );
}
function hit(
  slug: string,
  options: Partial<typeof defaults> = {},
  weaponInput: Conditions = {},
) {
  return evaluate({
    ...defaults,
    polearm: polearms.findIndex((x) => x.slug === slug),
    rank: 1,
    ...options,
    weaponInput,
  });
}
it("loads all polearms and only legal refinement ranks", () => {
  expect(polearms).toHaveLength(43);
  expect(polearms.filter((x) => x.ranks.length === 5)).toHaveLength(41);
  for (const name of ["beginnersprotector", "ironpoint"])
    expect(() => passive(name, {}, {}, 2)).toThrow();
  for (const n of [0, 6, 1.5])
    expect(() => passive("whitetassel", {}, {}, n)).toThrow();
  expect(() => passive("blackcliffpole", { hits: [-1] })).toThrow();
});
for (const [polearm, w] of polearms.entries())
  it(w.name + " evaluates at every rank and both level extremes", () => {
    for (let rank = 1; rank <= Math.max(1, w.ranks.length); rank++) {
      for (const weapon of [0, w.levels.length - 1]) {
        const h = evaluate({ ...defaults, polearm, weapon, rank, skill: 10 });
        expect(h.combinedAverage).toBeGreaterThan(0);
        expect(h.passive.refinement?.rank).toEqual(
          w.ranks.length ? rank : undefined,
        );
        expect(h.passive.level).toEqual(w.levels[weapon]);
      }
    }
  });
const burst = { kind: "burst" } as const,
  skill = { kind: "skill" } as const;
const cases: [
  string,
  Conditions,
  Partial<WeaponContext>,
  string,
  number,
  number?,
][] = [
  ["balladofthefjords", { elements: [3] }, {}, "stats.em", 240, 5],
  ["balladofthefjords", { elements: [2] }, {}, "stats.em", 0],
  ["blackcliffpole", { hits: [0, 1, 30] }, {}, "stats.atkPct", 0.24],
  ["blackcliffpole", { hits: [1, 2, 3, 4] }, {}, "stats.atkPct", 0.36],
  ["blacktassel", { slime: [1] }, {}, "bonus", 0.4],
  ["bloodsoakedruins", { burst: [3] }, {}, "special.Lunar-Charged", 0.36],
  ["bloodsoakedruins", { hits: [0, 10, 14] }, {}, "utility.energy", 24],
  ["bloodsoakedruins", { hits: [5] }, {}, "stats.critDamage", 0.28],
  ["calamityqueller", { cast: [7] }, { offField: true }, "bonus", 0.12],
  ["crescentpike", { hits: [4] }, {}, "proc", 0.2],
  ["crescentpike", { hits: [5] }, {}, "proc", 0],
  ["crescentpike", { hits: [1], blocked: [1] }, {}, "proc", 0],
  ["crimsonmoonssemblance", { bond: [30] }, {}, "bonus", 0.36],
  ["crimsonmoonssemblance", { bond: [29] }, {}, "bonus", 0.12],
  [
    "crimsonmoonssemblance",
    { hits: [0, 1, 14] },
    {},
    "utility.bondGranted",
    0.5,
  ],
  ["deathmatch", { crowd: [1] }, {}, "stats.defPct", 0.16],
  ["deathmatch", {}, {}, "stats.atkPct", 0.24],
  ["dialoguesofthedesertsages", { hits: [10, 9, 0] }, {}, "utility.energy", 16],
  [
    "disasterandremorse",
    { cast: [4], hits: [3, 2], rite: [1] },
    {},
    "bonus",
    0.7,
  ],
  ["disasterandremorse", { cast: [4], hits: [1] }, {}, "bonus", 0],
  ["disasterandremorse", { cast: [18, 1] }, {}, "bonus", 0],
  ["dragonsbane", {}, { aura: "Hydro" }, "bonus", 0.36, 5],
  ["dragonsbane", {}, { aura: "Cryo" }, "bonus", 0],
  ["dragonspinespear", {}, { aura: "Cryo" }, "proc", 2],
  ["dragonspinespear", { hits: [9] }, {}, "proc", 0],
  ["engulfinglightning", {}, {}, "conversion.rate", 224],
  ["favoniuslance", { hits: [6, 0] }, {}, "utility.energy", 12, 5],
  ["favoniuslance", { hits: [6, 0] }, {}, "utility.energy", 6],
  [
    "fracturedhalo",
    { cast: [25], hits: [10] },
    {},
    "special.Lunar-Charged",
    0.4,
  ],
  ["fracturedhalo", { cast: [2], hits: [3] }, {}, "special.Lunar-Charged", 0],
  ["frostbreath", { hits: [16, 1] }, {}, "utility.allyEnergy", 6],
  ["halberd", { hits: [10] }, {}, "proc", 1.6],
  ["kitaincrossspear", { hits: [6] }, skill, "utility.energy", 6],
  ["kitaincrossspear", {}, skill, "bonus", 0.06],
  ["lithicspear", { liyue: [4] }, {}, "stats.critRate", 0.12],
  ["lumidouceelegy", { hits: [2, 3, 4] }, {}, "utility.energy", 12],
  ["lumidouceelegy", { hits: [2, 3, 4] }, {}, "bonus", 0.36],
  ["missivewindspear", { hits: [9] }, {}, "stats.em", 48],
  ["moonpiercer", { hits: [13], pickups: [5] }, {}, "stats.atkPct", 0.16],
  ["moonpiercer", { hits: [15], pickups: [5] }, {}, "stats.atkPct", 0],
  ["mountainbracingbolt", { hits: [7] }, skill, "bonus", 0.24],
  [
    "primordialjadewingedspear",
    { hits: [0, 0.3, 0.6, 0.9, 1.2, 1.5, 1.8] },
    {},
    "bonus",
    0.12,
  ],
  [
    "primordialjadewingedspear",
    { hits: [0, 0.2, 0.6, 0.9, 1.2, 1.5, 1.8] },
    {},
    "bonus",
    0,
  ],
  ["prospectorsdrill", { hits: [1, 2, 3, 4], cast: [0] }, {}, "bonus", 0.21],
  ["prospectorsdrill", { hits: [1, 2, 16], cast: [0, 12] }, {}, "bonus", 0],
  ["prospectorsshovel", { ascendant: [1] }, {}, "special.Lunar-Charged", 0.24],
  ["prototypestarglitter", { cast: [2] }, { skillAge: 0 }, "bonus", 0.16],
  ["rightfulreward", { hits: [1, 3] }, {}, "utility.energy", 8],
  ["royalspear", { hits: [0, 1, 2, 3], crit: [2] }, {}, "stats.critRate", 0.16],
  ["sacrificersstaff", { hits: [0, 1, 2, 3] }, {}, "stats.er", 0.18],
  ["skywardspine", {}, {}, "proc", 1, 5],
  ["skywardspine", { hits: [1] }, {}, "proc", 0],
  ["songofthevigil", { hits: [1], other: [10, 3] }, {}, "utility.energy", 8],
  ["songofthevigil", { hits: [1] }, {}, "stats.atkPct", 0.2],
  ["staffofhoma", {}, { hp: 0.5 }, "conversion.rate", 0.008],
  [
    "staffofthescarletsands",
    { hits: [0, 1, 2, 3] },
    {},
    "conversion.rate",
    1.36,
  ],
  [
    "symphonistofscents",
    { hits: [1] },
    { offField: true },
    "stats.atkPct",
    0.56,
  ],
  ["tamayurateinoohanashi", { cast: [9] }, {}, "utility.movementSpeed", 0.1],
  ["thecatch", {}, burst, "stats.critRate", 0.12, 5],
  ["thecatch", {}, {}, "bonus", 0],
  [
    "vortexvanquisher",
    { hits: [0, 1, 2, 3, 4, 5], shield: [1] },
    {},
    "stats.atkPct",
    0.108 + 0.4,
  ],
  ["wavebreakersfin", { cost: [400] }, burst, "bonus", 0.4],
  ["whitetassel", {}, skill, "bonus", 0],
];
for (const [slug, input, context, path, expected, rank] of cases)
  it(slug + " " + path + " = " + expected, () => {
    const x = passive(slug, input, context, rank);
    const y = path
      .split(".")
      .reduce<unknown>((a, b) => (a as Record<string, unknown>)[b], x);
    expect(y ?? 0).toBeCloseTo(expected);
  });
it("adds to existing weapon stats without overwriting", () => {
  for (const [name, input, key, extra] of [
    ["calamityqueller", { cast: [7] }, "atkPct", 0.192],
    ["footprintoftherainbow", { cast: [14] }, "defPct", 0.16],
    ["lithicspear", { liyue: [4] }, "atkPct", 0.28],
  ] as [string, Conditions, "atkPct" | "defPct", number][]) {
    const h = passive(name, input);
    expect(h.stats[key]).toBeCloseTo(h.level.substat_value! + extra);
  }
});
it("applies Homa to HP before Guide and handles the strict threshold", () => {
  const a = hit("staffofhoma", { hpPercent: 50, skill: 10 }),
    b = hit("staffofhoma", { hpPercent: 49, skill: 10 });
  expect(a.stats.total.hp).toBeCloseTo(a.stats.base.hp * 1.2);
  expect(b.attack - a.attack).toBeCloseTo(a.stats.total.hp * 0.01);
  expect(a.stats.conversions[1].input).toBeCloseTo(a.stats.total.hp);
});
it("converts burst ER and caps Engulfing at a fraction of base ATK", () => {
  const a = hit("engulfinglightning", {}, { burst: [10] }),
    b = hit("engulfinglightning", {}, { burst: [12] });
  expect(a.attack - b.attack).toBeCloseTo(0.3 * 0.28 * b.stats.base.atk);
  const high = hit("engulfinglightning", { er: 500 });
  expect(high.attack).toBeCloseTo(1.8 * high.stats.base.atk);
});
it("keeps physical procs separate from Pyro and Overloaded", () => {
  const h = hit("dragonspinespear", { skill: 10, aura: 3 });
  expect(h.proc?.element).toBe("Physical");
  expect(h.proc?.packet).toBeUndefined();
  expect(h.procAverage).toBeCloseTo(h.proc!.average * 0.6);
  expect(h.proc?.bonus).toBeCloseTo(h.passive.level.substat_value!);
  expect(h.combinedAverage).toBeCloseTo(
    h.average + h.packet!.average + h.procAverage,
  );
});
it("uses the wielder's reaction bonuses only on matching events", () => {
  const weaponEffect = passive("prospectorsshovel");
  expect(
    calculatePacket("Electro-Charged", {
      id: "a",
      level: 90,
      em: 0,
      weaponEffect,
    }).bonus,
  ).toBe(0.48);
  const stats = { em: 0, critRate: 0, critDamage: 0, weaponEffect };
  expect(
    directDamage({
      event: { name: "Lunar-Charged" },
      stats,
      talent: 100,
      resistance: 0,
    }).normal,
  ).toBeCloseTo(336);
  expect(
    directDamage({
      event: { name: "Lunar-Bloom" },
      stats,
      talent: 100,
      resistance: 0,
    }).normal,
  ).toBeCloseTo(100);
});
