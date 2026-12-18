import { it, expect } from "vitest";
import { catalog } from "./sets";
import { setEffect, type Conditions, type SetHit } from "./setEffects";
import { starter, slots, changePiece } from "./artifacts";
import { defaults, evaluate } from "../data/build";
function effect(
  name: string,
  input: Conditions = {},
  context: Partial<SetHit> = {},
  tier: 1 | 2 | 4 = 4,
) {
  return setEffect(
    catalog.find((x) => x.name === name)!,
    tier,
    { kind: "normal", element: "Pyro", weapon: "polearm", ...context },
    input,
  );
}
const ally = { ally: true },
  geo = { element: "Geo" },
  physical = { element: "Physical" },
  charged = { kind: "charged" },
  skill = { kind: "skill" },
  burst = { kind: "burst" };
type Case = [string, Conditions, Partial<SetHit>, string, number, (1 | 2 | 4)?];
const cases: Case[] = [
  ["Noblesse Oblige", {}, burst, "modifiers.extraBonus", 0.2, 2],
  ["Noblesse Oblige", { trigger: [1, 3] }, ally, "stats.atkPct", 0.2],
  [
    "Viridescent Venerer",
    { trigger: [2], stellar: [1] },
    { element: "Cryo", ...ally },
    "modifiers.resReduction",
    0.4,
  ],
  ["Viridescent Venerer", {}, {}, "reactionBonuses.Swirl", 0.6],
  ["Viridescent Venerer", {}, {}, "special.Stellar Swirl", 0.2],
  [
    "Emblem of Severed Fate",
    {},
    { ...burst, er: 3.2 },
    "modifiers.extraBonus",
    0.75,
  ],
  [
    "Emblem of Severed Fate",
    {},
    { ...burst, er: 1.6 },
    "modifiers.extraBonus",
    0.4,
  ],
  [
    "Scroll of the Hero of Cinder City",
    { nightsoulBurst: [1, 2] },
    {},
    "utility.energy",
    12,
    2,
  ],
  [
    "Scroll of the Hero of Cinder City",
    { blessing: [15] },
    ally,
    "modifiers.extraBonus",
    0.28,
  ],
  [
    "Scroll of the Hero of Cinder City",
    { blessing: [14], trigger: [2] },
    {},
    "modifiers.extraBonus",
    0.4,
  ],
  [
    "Tenacity of the Millelith",
    { trigger: [3.1, 2.7] },
    ally,
    "utility.shield",
    0,
  ],
  [
    "Tenacity of the Millelith",
    { trigger: [3.1, 2.6] },
    ally,
    "stats.atkPct",
    0.2,
  ],
  [
    "Deepwood Memories",
    { trigger: [7] },
    { element: "Dendro" },
    "modifiers.resReduction",
    0.3,
  ],
  [
    "A Day Carved From Rising Winds",
    { trigger: [5], witch: [1] },
    {},
    "stats.critRate",
    0.2,
  ],
  [
    "A Day Carved From Rising Winds",
    { trigger: [5] },
    { offField: true },
    "stats.atkPct",
    0.25,
  ],
  [
    "Husk of Opulent Dreams",
    { trigger: [6, 6.1, 6.3, 7, 8, 9] },
    geo,
    "stats.defPct",
    0.18,
  ],
  [
    "Husk of Opulent Dreams",
    { ticks: [1, 4, 7] },
    geo,
    "modifiers.extraBonus",
    0.18,
  ],
  ["Golden Troupe", { trigger: [1] }, skill, "modifiers.extraBonus", 0.5],
  ["Golden Troupe", { trigger: [2] }, skill, "modifiers.extraBonus", 0.25],
  ["Golden Troupe", {}, skill, "modifiers.extraBonus", 0.2, 2],
  ["Blizzard Strayer", { frozen: [1] }, {}, "stats.critRate", 0.4],
  ["Blizzard Strayer", {}, { aura: "Cryo" }, "stats.critRate", 0.2],
  [
    "Flower of Paradise Lost",
    { trigger: [0, 0.9, 1, 2, 3, 4] },
    {},
    "reactionBonuses.Bloom",
    0.8,
  ],
  [
    "Flower of Paradise Lost",
    { trigger: [10, 1, 1.2] },
    {},
    "special.Lunar-Bloom",
    0.125,
  ],
  [
    "Disenchantment in Deep Shadow",
    { conduct: [1] },
    {},
    "stats.critRate",
    0.16,
  ],
  [
    "Disenchantment in Deep Shadow",
    {},
    {},
    "reactionBonuses.Superconduct",
    0.8,
  ],
  ["Disenchantment in Deep Shadow", {}, {}, "special.Stellar-Conduct", 0.4],
  ["Obsidian Codex", { blessing: [1] }, {}, "modifiers.extraBonus", 0.15, 2],
  [
    "Obsidian Codex",
    { blessing: [1] },
    { offField: true },
    "modifiers.extraBonus",
    0,
    2,
  ],
  ["Obsidian Codex", { trigger: [5, 6] }, {}, "stats.critRate", 0.4],
  ["Marechaussee Hunter", { trigger: [5, 4, 1] }, {}, "stats.critRate", 0.24],
  [
    "Marechaussee Hunter",
    { trigger: [1, 2, 3, 4] },
    {},
    "stats.critRate",
    0.36,
  ],
  ["Marechaussee Hunter", {}, charged, "modifiers.extraBonus", 0.15, 2],
  [
    "Crimson Witch of Flames",
    { cast: [0, 1, 2, 3] },
    {},
    "modifiers.extraBonus",
    0.225,
  ],
  [
    "Silken Moon's Serenade",
    { trigger: [7], ascendant: [1] },
    ally,
    "stats.em",
    120,
  ],
  [
    "Silken Moon's Serenade",
    { trigger: [7], other: [1] },
    ally,
    "special.Lunar",
    0.2,
  ],
  [
    "Night of the Sky's Unveiling",
    { trigger: [3] },
    {},
    "stats.critRate",
    0.15,
  ],
  [
    "Night of the Sky's Unveiling",
    { trigger: [3], ascendant: [1] },
    ally,
    "stats.critRate",
    0,
  ],
  [
    "Nighttime Whispers in the Echoing Woods",
    { loss: [0.99], cast: [9] },
    geo,
    "modifiers.extraBonus",
    0.5,
  ],
  [
    "Nighttime Whispers in the Echoing Woods",
    { loss: [1], cast: [9] },
    geo,
    "modifiers.extraBonus",
    0.2,
  ],
  ["Gilded Dreams", { trigger: [3], same: [2] }, {}, "stats.atkPct", 0.28],
  ["Gilded Dreams", { trigger: [3], same: [2] }, {}, "stats.em", 50],
  [
    "Wanderer's Troupe",
    {},
    { ...charged, weapon: "bow" },
    "modifiers.extraBonus",
    0.35,
  ],
  [
    "Aubade of Morningstar and Moon",
    { trigger: [2], ascendant: [1] },
    {},
    "special.Lunar",
    0.6,
  ],
  ["Aubade of Morningstar and Moon", { trigger: [3] }, {}, "special.Lunar", 0],
  [
    "Heart of the Furnace",
    { trigger: [2] },
    ally,
    "special.Stellar Glimmer",
    0.5,
  ],
  ["Heart of the Furnace", { trigger: [2] }, {}, "stats.atkPct", 0.12],
  ["Pale Flame", { trigger: [0.2, 0] }, physical, "stats.atkPct", 0.09],
  ["Pale Flame", { trigger: [0.3, 0] }, physical, "modifiers.extraBonus", 0.25],
  [
    "Fragment of Harmonic Whimsy",
    { trigger: [6, 1, 2] },
    {},
    "modifiers.extraBonus",
    0.36,
  ],
  [
    "Shimenawa's Reminiscence",
    { trigger: [11, 2] },
    {},
    "modifiers.extraBonus",
    0,
  ],
  [
    "Shimenawa's Reminiscence",
    { energy: [15] },
    { skillAge: 0 },
    "utility.energy",
    -15,
  ],
  [
    "Ocean-Hued Clam",
    { trigger: [3], healing: [40000] },
    {},
    "utility.foamDamage",
    24300,
  ],
  [
    "Ocean-Hued Clam",
    { trigger: [2.99], healing: [30000] },
    {},
    "utility.foamDamage",
    0,
  ],
  [
    "Song of Days Past",
    { trigger: [6], healing: [18000], used: [4] },
    ally,
    "modifiers.flatBonus",
    1200,
  ],
  [
    "Song of Days Past",
    { trigger: [6], healing: [100], used: [5] },
    ally,
    "modifiers.flatBonus",
    0,
  ],
  [
    "Thundering Fury",
    { trigger: [0, 0.2, 1] },
    {},
    "utility.cooldownReduction",
    2,
  ],
  ["Thundering Fury", {}, {}, "reactionBonuses.Aggravate", 0.2],
  ["Thundering Fury", {}, {}, "special.Lunar-Charged", 0.2],
  [
    "Desert Pavilion Chronicle",
    { trigger: [14] },
    { kind: "plunge" },
    "modifiers.extraBonus",
    0.4,
  ],
  [
    "Desert Pavilion Chronicle",
    { trigger: [14] },
    {},
    "utility.normalSpeed",
    0.1,
  ],
  ["Echoes of an Offering", { trigger: [0.05], proc: [1] }, {}, "flatAtk", 0],
  ["Echoes of an Offering", { trigger: [0.2], proc: [1] }, {}, "flatAtk", 0.7],
  ["Echoes of an Offering", { trigger: [0.04] }, {}, "flatAtk", 0.7],
  ["Echoes of an Offering", { misses: [4] }, {}, "utility.chance", 1],
  [
    "Long Night's Oath",
    { charged: [1, 1.1], skill: [1], plunge: [6] },
    { kind: "plunge" },
    "modifiers.extraBonus",
    0.6,
  ],
  [
    "Long Night's Oath",
    { charged: [1, 2], skill: [1] },
    { kind: "plunge" },
    "modifiers.extraBonus",
    0.75,
  ],
  [
    "Long Night's Oath",
    {},
    { kind: "plunge" },
    "modifiers.extraBonus",
    0.25,
    2,
  ],
  [
    "Nymph's Dream",
    { normal: [1, 2], burst: [8], skill: [1] },
    {},
    "stats.atkPct",
    0.16,
  ],
  [
    "Nymph's Dream",
    { normal: [1], burst: [2], skill: [1] },
    { element: "Hydro" },
    "modifiers.extraBonus",
    0.15,
  ],
  [
    "Vermillion Hereafter",
    { trigger: [9, 4], loss: [5, 3, 2.9, 1] },
    {},
    "stats.atkPct",
    0.28,
  ],
  [
    "Celestial Gift",
    { witch: [1], cast: [19] },
    { ownerElement: "Pyro", ...ally },
    "modifiers.extraBonus",
    0.2,
  ],
  ["Scarlet Proof", { trigger: [9] }, {}, "special.Stellar Swirl", 0.4],
  [
    "Unfinished Reverie",
    { initial: [50], seconds: [8] },
    {},
    "modifiers.extraBonus",
    0.3,
  ],
  [
    "Unfinished Reverie",
    { burn: [1], seconds: [7] },
    {},
    "modifiers.extraBonus",
    0.5,
  ],
  [
    "Finale of the Deep Galleries",
    { zero: [1], trigger: [6] },
    {},
    "modifiers.extraBonus",
    0.6,
  ],
  [
    "Finale of the Deep Galleries",
    { zero: [1], trigger: [5] },
    burst,
    "modifiers.extraBonus",
    0,
  ],
  ["Gladiator's Finale", {}, { weapon: "bow" }, "modifiers.extraBonus", 0],
  ["Instructor", { trigger: [1] }, ally, "stats.em", 120],
  ["The Exile", { trigger: [6] }, ally, "utility.energy", 6],
  ["The Exile", { trigger: [6] }, {}, "utility.energy", 0],
  ["Martial Artist", { cast: [1] }, charged, "modifiers.extraBonus", 0.25],
  ["Heart of Depth", { cast: [14] }, charged, "modifiers.extraBonus", 0.3],
  [
    "Vourukasha's Glow",
    { trigger: [5, 4, 3, 2, 1, 0] },
    skill,
    "modifiers.extraBonus",
    0.5,
  ],
  [
    "Archaic Petra",
    { trigger: [9], matches: [1] },
    ally,
    "modifiers.extraBonus",
    0.35,
  ],
  ["Gambler", { trigger: [0, 1, 15] }, {}, "utility.skillResets", 2],
  ["Gambler", {}, skill, "modifiers.extraBonus", 0.2, 2],
  ["Retracing Bolide", { shield: [1] }, charged, "modifiers.extraBonus", 0.4],
  ["Retracing Bolide", {}, {}, "utility.shield", 0.35, 2],
  ["Defender's Will", { matches: [1] }, geo, "utility.Geo RES", 0.3],
  [
    "Bloodstained Chivalry",
    { trigger: [1] },
    charged,
    "utility.staminaCost",
    -1,
  ],
  ["Maiden Beloved", { cast: [9] }, ally, "utility.incomingHealing", 0.2],
  ["Lavawalker", {}, { aura: "Pyro" }, "modifiers.extraBonus", 0.35],
  ["Lavawalker", {}, {}, "utility.Pyro RES", 0.4, 2],
  ["Thundersoother", {}, { aura: "Electro" }, "modifiers.extraBonus", 0.35],
  ["Thundersoother", {}, {}, "utility.Electro RES", 0.4, 2],
  ["Berserker", {}, { hp: 0.69 }, "stats.critRate", 0.24],
  ["Brave Heart", { hp: [50] }, {}, "modifiers.extraBonus", 0],
  ["Brave Heart", { hp: [51] }, {}, "modifiers.extraBonus", 0.3],
  ["Prayers for Destiny", {}, {}, "utility.Hydro aura duration", -0.4, 1],
  ["Prayers for Illumination", {}, {}, "utility.Pyro aura duration", -0.4, 1],
  ["Prayers for Wisdom", {}, {}, "utility.Electro aura duration", -0.4, 1],
  ["Prayers to Springtime", {}, {}, "utility.Cryo aura duration", -0.4, 1],
  ["Resolution of Sojourner", {}, charged, "stats.critRate", 0.3],
  [
    "Scholar",
    { trigger: [3, 2, 0] },
    { weapon: "bow", ...ally },
    "utility.energy",
    6,
  ],
  ["Tiny Miracle", { trigger: [1] }, geo, "utility.Geo RES", 0.3],
  ["Tiny Miracle", {}, {}, "utility.All elemental RES", 0.2, 2],
  ["Adventurer", { trigger: [6] }, {}, "utility.healFraction", 0.3],
  ["Lucky Dog", { trigger: [1, 2] }, {}, "utility.healingPoints", 600],
  ["Traveling Doctor", { trigger: [1] }, {}, "utility.healFraction", 0.2],
  ["Traveling Doctor", {}, {}, "utility.incomingHealing", 0.2, 2],
  ...["Ocean-Hued Clam", "Song of Days Past", "Maiden Beloved"].map(
    (n): Case => [n, {}, {}, "utility.healing", 0.15, 2],
  ),
];
for (const [name, input, c, path, expected, tier] of cases) {
  it(name + " " + path + " = " + expected, () => {
    const result = effect(name, input, c, tier);
    const actual = path
      .split(".")
      .reduce<unknown>((x, k) => (x as Record<string, unknown>)[k], result);
    expect(actual ?? 0).toBeCloseTo(expected);
  });
}
it("rejects malformed histories", () => {
  for (const t of [-1, Infinity, NaN])
    expect(() => effect("Marechaussee Hunter", { trigger: [t] })).toThrow();
});
function preview(name: string, input: Conditions, skillAge = 0) {
  const build = slots
    .slice(0, 4)
    .reduce((b, k) => changePiece(b, k, { set: name }), starter);
  return evaluate({
    ...defaults,
    skill: 10,
    skillAge,
    aura: 3,
    artifacts: { ...build, conditions: { [name]: input } },
  });
}
it("applies Echoes after conversion, before damage multipliers, excluding Overloaded", () => {
  const a = preview("Echoes of an Offering", {}),
    b = preview("Echoes of an Offering", { proc: [1] });
  expect(b.base - a.base).toBeCloseTo(0.7 * a.attack);
  expect(b.average).toBeGreaterThan(a.average);
  expect(b.packet).toEqual(a.packet);
});
it("checks energy and expiry even beyond infusion", () => {
  expect(
    preview("Shimenawa's Reminiscence", { energy: [15] }, 9).totalBonus -
      preview("Shimenawa's Reminiscence", { energy: [14] }, 9).totalBonus,
  ).toBeCloseTo(0.5);
  expect(
    preview("Shimenawa's Reminiscence", { energy: [15] }, 10).totalBonus,
  ).toBeCloseTo(0.48);
});
it("applies Fury to the separate packet only", () => {
  const h = preview("Thundering Fury", {});
  expect(h.packet?.bonus).toBe(0.4);
  expect(h.totalBonus).toBeCloseTo(0.48 + 0.466);
});
import { directDamage, contributorDamage } from "./advanced";
function four(name: string, input: Conditions, hit: Partial<SetHit> = {}) {
  return { name, tier: 4 as const, ...effect(name, input, hit) };
}
it("refreshes earlier stacks only inside the window", () => {
  expect(
    effect("Crimson Witch of Flames", { cast: [18, 9, 1] }).modifiers
      .extraBonus,
  ).toBeCloseTo(0.225);
  expect(
    effect("Crimson Witch of Flames", { cast: [11, 1] }).modifiers.extraBonus,
  ).toBeCloseTo(0.075);
  expect(
    effect("Pale Flame", { trigger: [10, 5] }, physical).stats.atkPct,
  ).toBe(0.18);
});
it("supports overlapping healing records and negative physical resistance", () => {
  expect(
    effect("Song of Days Past", { trigger: [7, 1], healing: [1000] }).modifiers
      .flatBonus,
  ).toBe(80);
  expect(
    effect("Ocean-Hued Clam", { trigger: [3], healing: [1000], shred: [30] })
      .utility.foamDamage,
  ).toBeCloseTo(990);
});
it("starts rested and guarantees Valley Rite after four misses", () => {
  expect(
    effect("Unfinished Reverie", { rested: [1] }).modifiers.extraBonus,
  ).toBe(0.5);
  expect(effect("Echoes of an Offering", { misses: [4] }).flatAtk).toBe(0.7);
});
const base = { em: 0, critRate: 0, critDamage: 1 };
it("applies Stellar set bonuses and Cryo shred once, excluding ordinary DMG", () => {
  const furnace = four("Heart of the Furnace", { trigger: [1] }, ally);
  const hit = directDamage({
    event: { name: "Stellar Swirl", element: "Cryo" },
    talent: 100,
    resistance: 0.4,
    stats: {
      ...base,
      setEffects: [
        furnace,
        furnace,
        four("Viridescent Venerer", { stellar: [2] }, { element: "Cryo" }),
        four("Gladiator's Finale", {}),
      ],
    },
  });
  expect(hit.normal).toBeCloseTo(170);
});
it("counts distinct Gleaming Moon effects once and stacks with Lunar-Bloom", () => {
  const hit = directDamage({
    event: { name: "Lunar-Bloom" },
    talent: 100,
    resistance: 0,
    stats: {
      ...base,
      setEffects: [
        four("Silken Moon's Serenade", { trigger: [1], other: [1] }, ally),
        four("Night of the Sky's Unveiling", { trigger: [1], other: [1] }),
        four("Flower of Paradise Lost", {}),
      ],
    },
  });
  expect(hit.normal).toBeCloseTo(100 * (1.3 + 360 / 2060));
  expect(hit.rate).toBe(0.15);
});
it("keeps Lunar-Charged bonuses on the correct contributor", () => {
  const { individuals } = contributorDamage({
    event: { name: "Lunar-Charged" },
    resistance: 0,
    contributors: [
      {
        ...base,
        id: "a",
        level: 90,
        setEffects: [four("Thundering Fury", {})],
      },
      { ...base, id: "b", level: 90 },
    ],
  });
  expect(individuals[0].normal).toBeCloseTo(individuals[1].normal * 1.2);
});
