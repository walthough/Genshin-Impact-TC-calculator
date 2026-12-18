import { it, expect } from "vitest";
import {
  weaponEffect,
  weaponHit,
  weapons,
  type WeaponContext,
} from "./weapons";
import { directDamage, contributorDamage } from "./advanced";
import { calculatePacket } from "./transformative";
import type { Conditions } from "./setEffects";
const base = {
  characterAtk: 100,
  hp: 10000,
  def: 800,
  critRate: 0.2,
  critDamage: 1,
};
const hit = { level: 90, enemyLevel: 90, resistance: 0, talent: 1 };
const ctx: WeaponContext = { baseAtk: 800, element: "Pyro", kind: "normal" };
const testWeapon = (
  name: string,
  input: Conditions = {},
  context: Partial<WeaponContext> = {},
  rank = 1,
) => weaponEffect(name, rank, 0, { ...ctx, ...context }, input);
it("limits the catalog to records with usable weapon classes", () => {
  expect(weapons).toHaveLength(256);
  expect(new Set(weapons.map((w) => w.slug)).size).toBe(256);
  expect(() => testWeapon("weapon-15504")).toThrow();
});
for (const w of weapons.filter((w) => w.weapon_type !== "Polearm")) {
  it(w.name + " validates every rank and level range", () => {
    expect(() =>
      testWeapon(w.slug, {}, {}, Math.max(1, w.ranks.length) + 1),
    ).toThrow();
    for (let rank = 1; rank <= Math.max(1, w.ranks.length); rank++) {
      for (const index of [0, w.levels.length - 1]) {
        const effect = weaponEffect(w.slug, rank, index, ctx);
        const result = weaponHit(effect, base, hit);
        expect(result.average).toBeGreaterThan(0);
        expect(effect.refinement?.rank).toEqual(
          w.ranks.length ? rank : undefined,
        );
        for (const x of [
          effect.stats,
          effect.special,
          effect.specialCrit,
          effect.utility,
          effect.team,
        ])
          expect(Object.values(x).every(Number.isFinite)).toBe(true);
      }
    }
  });
}
const C = { kind: "charged" } as const,
  E = { kind: "skill" } as const,
  Q = { kind: "burst" } as const,
  P = { kind: "plunge" } as const;
const h = { hits: [1] },
  cast = { cast: [1] },
  burst = { burst: [1] },
  shield = { shield: [1] },
  hydro = { aura: "Hydro" };
const cases: [
  string,
  Conditions,
  Partial<WeaponContext>,
  string,
  number,
  number?,
][] = [
  ["alleyhunter", { away: [12], active: [6] }, {}, "bonus", 0.12],
  ["amosbow", { flight: [0.9] }, {}, "bonus", 0.52],
  ["aquasimulacra", { near: [1] }, {}, "bonus", 0.2],
  ["astralvulturescrimsonplumage", { different: [3] }, C, "bonus", 0.96, 5],
  [
    "breezebornerefrain",
    { hits: [0.1, 0.2, 0.3] },
    {},
    "team.Stellar Glimmer",
    0.24,
  ],
  ["chainbreaker", { members: [3] }, {}, "stats.em", 24],
  ["cloudforged", { hits: [1, 2] }, {}, "stats.em", 80],
  ["compoundbow", { hits: [1, 1.1, 2] }, {}, "utility.normalSpeed", 0.024],
  ["covenantoffrostandsnow", cast, {}, "stats.em", 120],
  ["elegyfortheend", { hits: [1, 2, 3, 4] }, {}, "team.em", 100],
  ["endoftheline", { cast: [10], proc: [2, 4, 6] }, {}, "proc", 0],
  ["endoftheline", { cast: [10], proc: [2, 4] }, {}, "proc", 0.8],
  ["fadingtwilight", { hits: [1, 8] }, {}, "bonus", 0.14],
  ["flowerwreathedfeathers", { aim: [4] }, C, "bonus", 0.36],
  [
    "goldenfrostboundoath",
    { ...h, drift: [1] },
    {},
    "team.Lunar-Crystallize",
    0.2,
  ],
  ["hamayumi", { full: [1] }, C, "bonus", 0.24],
  ["hunterspath", h, C, "flat.rate", 1.6],
  ["ibispiercer", { hits: [1, 1.2] }, {}, "stats.em", 40],
  ["jadevista", { same: [2], different: [1] }, {}, "stats.em", 128],
  ["kingssquire", { cast: [12] }, {}, "proc", 1],
  ["messenger", { weak: [1] }, C, "proc", 1],
  ["mitternachtswaltz", h, E, "bonus", 0.2],
  [
    "polarstar",
    { normal: [1, 2], charged: [2], skill: [3], burst: [4] },
    {},
    "stats.atkPct",
    0.48,
  ],
  ["predator", { ps: [1], aloy: [1] }, {}, "stats.atk", 66],
  ["prototypecrescent", h, {}, "utility.movementSpeed", 0.1],
  ["rainbowserpentsrainbow", h, {}, "stats.atkPct", 0.28],
  ["rangegauge", { hits: [2, 3], cast: [1] }, {}, "bonus", 0.14],
  ["ravenbow", {}, hydro, "bonus", 0.12],
  ["recurvebow", h, {}, "utility.healFraction", 0.08],
  ["rust", {}, C, "bonus", -0.1],
  ["scionoftheblazingsun", { proc: [2] }, C, "bonus", 0.28],
  ["sequenceofsolitude", {}, {}, "proc", 0.4],
  ["sharpshootersoath", { weak: [1] }, {}, "bonus", 0.24],
  [
    "silvershowerheartstrings",
    { ...cast, bond: [2], heal: [1] },
    Q,
    "stats.hpPct",
    0.4,
  ],
  ["skywardharp", {}, {}, "chance", 0.6],
  ["slingshot", { flight: [0.31] }, {}, "bonus", -0.1],
  ["snarehook", { ...h, ascendant: [1] }, {}, "stats.em", 120],
  ["songofstillness", h, {}, "bonus", 0.16],
  [
    "thedaybreakchronicles",
    { time: [4], rested: [1], normal: [0.2] },
    {},
    "bonus",
    0.3,
  ],
  [
    "thefirstgreatmagic",
    { same: [1], different: [2] },
    {},
    "utility.movementSpeed",
    0.07,
  ],
  ["thestringless", {}, E, "bonus", 0.24],
  ["theviridescenthunt", {}, {}, "procHits", 8],
  ["thunderingpulse", { ...h, ...cast, partial: [1] }, {}, "bonus", 0.4],
  ["windblumeode", cast, {}, "stats.atkPct", 0.16],
  ["angelosheptades", h, {}, "utility.energy", 14],
  ["ashgravendrinkinghorn", {}, {}, "proc", 0.4],
  ["athousandfloatingdreams", { same: [1], different: [2] }, {}, "bonus", 0.2],
  ["balladoftheboundlessblue", { hits: [1, 2, 3, 4] }, C, "bonus", 0.18],
  ["blackmarrowlantern", { ascendant: [1] }, {}, "special.Lunar-Bloom", 0.24],
  ["cashflowsupervision", { hits: [1, 2, 3] }, {}, "utility.attackSpeed", 0.08],
  ["clashofkings", { cast: [11], hits: [6] }, {}, "stats.em", 100],
  ["cranesechoingcall", h, P, "bonus", 0.28],
  ["dawningfrost", { ...h, skill: [2] }, {}, "stats.em", 120],
  ["dodocotales", h, C, "bonus", 0.16],
  ["echoesoftheheart", { stellar: [1] }, {}, "special.Stellar Glimmer", 0.16],
  ["emeraldorb", h, {}, "stats.atkPct", 0.2],
  ["etherlightspindlelute", cast, {}, "stats.em", 100],
  [
    "everlastingmoonglow",
    { burst: [5], hits: [1, 1.05, 3, 6] },
    {},
    "utility.energy",
    1.2,
  ],
  ["eyeofperception", {}, {}, "proc", 2.4],
  [
    "flowingpurity",
    { cast: [5], hits: [1], amount: [10000] },
    {},
    "bonus",
    0.2,
  ],
  ["frostbearer", {}, { aura: "Cryo" }, "proc", 2],
  ["fruitoffulfillment", { hits: [6, 7, 8] }, {}, "stats.em", 48],
  ["hakushinring", h, {}, "bonus", 0.1],
  [
    "hymnofthemaelstrom",
    { hits: [1, 2], freeze: [1] },
    {},
    "scaledTeam.rate",
    0.000014,
  ],
  ["jadefallssplendor", { burst: [2.5] }, {}, "utility.energy", 4.5],
  ["kagurasverity", { cast: [1, 5, 20] }, E, "bonus", 0.48],
  ["lostprayertothesacredwinds", { combat: [20] }, {}, "bonus", 0.32],
  ["magicguide", {}, hydro, "bonus", 0.12],
  ["mappamare", { hits: [1, 2] }, {}, "bonus", 0.16],
  [
    "nightweaverslookingglass",
    { ...h, lunar: [1] },
    {},
    "special.Hyperbloom",
    0.8,
  ],
  ["nocturnescurtaincall", h, {}, "specialCrit.Lunar", 0.6],
  ["oathsworneye", cast, {}, "stats.er", 0.24],
  ["otherworldlystory", h, {}, "utility.healFraction", 0.01],
  ["prototypeamber", { burst: [6] }, {}, "team.healFraction", 0.12],
  ["reliquaryoftruth", { ...cast, ...h }, {}, "stats.em", 120],
  ["ringofyaxche", cast, {}, "scaledBonus.cap", 0.16],
  ["sacrificialjade", { away: [6], active: [9] }, {}, "stats.em", 40],
  ["skywardatlas", {}, {}, "proc", 1.6],
  ["solarpearl", h, E, "bonus", 0.2],
  ["starcallerswatch", h, {}, "bonus", 0.28],
  [
    "starsealededict",
    { cast: [5], hits: [6, 4, 3], radiance: [1] },
    {},
    "specialCrit.Stellar-Conduct",
    0.24,
  ],
  [
    "sunnymorningsleepin",
    { ...h, skill: [3], burstHits: [4] },
    {},
    "stats.em",
    248,
  ],
  ["surfsup", { cast: [10], hits: [2, 4, 6], vape: [1] }, {}, "bonus", 0.24],
  ["thewidsith", { ...h, song: [3] }, {}, "stats.em", 480, 5],
  ["thrillingtalesofdragonslayers", h, {}, "team.nextAtkPct", 0.48, 5],
  ["tomeoftheeternalflow", { hits: [1, 2, 3, 4] }, C, "utility.energy", 8],
  ["tulaytullahsremembrance", { cast: [12] }, {}, "bonus", 0.48],
  ["twinnephrite", h, {}, "utility.movementSpeed", 0.12],
  ["vividnotions", { ...h, ...cast }, P, "stats.critDamage", 0.68],
  ["wanderingevenstar", {}, {}, "conversion.rate", 0.24],
  ["waveridingwhirl", { ...cast, hydro: [3] }, {}, "stats.hpPct", 0.44],
  ["wineandsong", h, {}, "utility.sprintStamina", -0.14],
  [
    "wintersheavyheart",
    { cryo: [2], electro: [2], radiance: [1] },
    {},
    "special.Stellar Glimmer",
    0.24,
  ],
  [
    "ateaspoonoftranscendence",
    { hits: [1, 1.1, 2] },
    {},
    "special.Stellar Swirl",
    0.32,
  ],
  [
    "athousandblazingsuns",
    { cast: [9], hits: [5, 4], blessing: [1] },
    {},
    "stats.critDamage",
    0.35,
  ],
  ["beaconofthereedsea", { hits: [1], damage: [1] }, {}, "stats.atkPct", 0.4],
  ["bladeofatonement", { stellar: [1] }, {}, "stats.atkPct", 0.16],
  ["bloodtaintedgreatsword", {}, { aura: "Pyro" }, "bonus", 0.12],
  ["debateclub", cast, {}, "proc", 0.6],
  ["earthshaker", h, E, "bonus", 0.16],
  ["fangofthemountainking", { hits: [1, 1.1, 6], burn: [1] }, E, "bonus", 0.4],
  ["ferrousshadow", {}, { ...C, hp: 0.69 }, "bonus", 0.3],
  ["flameforgedinsight", { hits: [1, 14] }, {}, "utility.energy", 12],
  ["forestregalia", { hits: [8], pickups: [1] }, {}, "stats.em", 60],
  ["forgedbythegoldenmelody", { time: [15], hits: [1] }, {}, "stats.em", 240],
  ["fruitfulhook", h, P, "bonus", 0.16],
  [
    "gestofthemightywolf",
    { ...cast, charged: [2], rite: [1] },
    {},
    "bonus",
    0.3,
  ],
  ["katsuragikirinagamasa", { hits: [6] }, {}, "utility.energy", 6],
  ["lithicblade", { liyue: [3] }, {}, "stats.critRate", 0.09],
  ["luxurioussealord", {}, Q, "proc", 1],
  ["mailedflower", h, {}, "stats.em", 48],
  ["makhairaaquamarine", {}, {}, "scaledTeam.rate", 0.072],
  ["masterkey", h, {}, "stats.em", 60],
  ["portablepowersaw", { hits: [9, 7], cast: [3] }, {}, "utility.energy", 4],
  ["prototypearchaic", {}, {}, "proc", 2.4],
  ["rainslasher", {}, hydro, "bonus", 0.2],
  ["redhornstonethresher", {}, {}, "flat.rate", 0.4],
  [
    "serpentspine",
    { initial: [4], ticks: [6, 2], hits: [1] },
    {},
    "bonus",
    0.24,
  ],
  ["skyridergreatsword", { hits: [1, 1.1] }, {}, "stats.atkPct", 0.06],
  ["skywardpride", burst, {}, "proc", 0.8],
  ["snowtombedstarsilver", {}, {}, "proc", 0.8],
  ["songofbrokenpines", { hits: [1, 2, 3, 4] }, {}, "team.normalSpeed", 0.12],
  ["talkingstick", { ...h, other: [1] }, {}, "bonus", 0.12],
  ["thebell", h, {}, "bonus", 0.12],
  ["tidalshadow", h, {}, "stats.atkPct", 0.24],
  [
    "ultimateoverlordsmegamagicsword",
    { progress: [1] },
    {},
    "stats.atkPct",
    0.24,
  ],
  ["verdict", { hits: [1], lunar: [2, 2.1] }, E, "bonus", 0.36],
  ["whiteblind", { hits: [1, 2] }, {}, "stats.atkPct", 0.12],
  ["whiteirongreatsword", h, {}, "utility.healFraction", 0.08],
  ["wolfsgravestone", h, {}, "team.atkPct", 0.4],
  ["absolution", { hits: [1, 2, 3] }, {}, "bonus", 0.48],
  [
    "amenomakageuchi",
    { cast: [15, 10, 5], burst: [3] },
    {},
    "utility.energy",
    18,
  ],
  ["aquilafavonia", { taken: [1] }, {}, "proc", 2],
  ["athameartis", { ...h, rite: [1] }, Q, "team.activeAllyAtkPct", 0.28],
  ["azurelight", { ...cast, zero: [1] }, {}, "stats.critDamage", 0.4],
  ["beyondthechrysalis", { cast: [1, 4], burst: [3] }, {}, "utility.energy", 5],
  ["calamityofeshu", shield, {}, "bonus", 0.2],
  ["cinnabarspindle", {}, E, "flat.rate", 0.4],
  ["coolsteel", {}, hydro, "bonus", 0.12],
  ["darkironsword", h, {}, "stats.atkPct", 0.2],
  ["emberwell", { stellar: [1] }, {}, "special.Stellar Glimmer", 0.16],
  ["exaiphanesblade", { ...h, traveler: [1] }, {}, "utility.energy", 3],
  ["festeringdesire", {}, E, "stats.critRate", 0.06],
  ["filletblade", {}, {}, "proc", 2.4],
  [
    "finaleofthedeep",
    { cast: [5], ...h, amount: [10000] },
    {},
    "stats.atk",
    150,
  ],
  ["fleuvecendreferryman", cast, E, "stats.critRate", 0.08],
  ["fluteofezpitzal", cast, {}, "stats.defPct", 0.16],
  ["freedomsworn", { hits: [1, 2] }, {}, "bonus", 0.26],
  ["harangeppakufutsu", { hits: [3, 2], ...cast }, {}, "bonus", 0.52],
  ["harbingerofdawn", {}, { hp: 0.91 }, "stats.critRate", 0.14],
  [
    "hereticsmoltenblade",
    { cast: [2], distance: [1] },
    {},
    "stats.atkPct",
    0.36,
  ],
  ["ironsting", { hits: [1, 2] }, {}, "bonus", 0.12],
  ["kagotsurubeisshin", {}, {}, "proc", 1.8],
  ["keyofkhajnisut", { hits: [1, 2, 3] }, {}, "conversion.rate", 0.0056],
  ["lightbearingmoonshard", cast, {}, "special.Lunar-Crystallize", 0.64],
  ["lightoffoliarincision", h, {}, "flat.rate", 1.2],
  ["lionsroar", {}, { aura: "Electro" }, "bonus", 0.2],
  ["mistsplitterreforged", { ...h, ...burst, partial: [1] }, {}, "bonus", 0.4],
  ["moonweaversdawn", { cost: [40] }, Q, "bonus", 0.48],
  ["newbough", { cast: [6], hits: [1, 2, 3] }, {}, "stats.em", 60],
  ["peakpatrolsong", { hits: [1, 2] }, {}, "scaledBonus.cap", 0.256],
  ["primordialjadecutter", {}, {}, "conversion.rate", 0.012],
  ["prizedisshinblade", {}, {}, "utility.healAtk", 1],
  ["prizedisshinblade-01", {}, {}, "bonus", -0.5],
  ["prizedisshinblade-02", {}, {}, "proc", 1.8],
  ["prototyperancour", { hits: [1, 2] }, {}, "stats.defPct", 0.08],
  ["sapwoodblade", { hits: [8], pickups: [2] }, {}, "stats.em", 60],
  ["serenityscall", h, {}, "stats.hpPct", 0.16],
  ["silverlight", { cast: [12, 1] }, {}, "stats.em", 52],
  ["skyridersword", burst, {}, "utility.movementSpeed", 0.12],
  ["skywardblade", burst, {}, "proc", 0.2],
  ["splendoroftranquilwaters", { hits: [1, 2], other: [1] }, E, "bonus", 0.16],
  ["sturdybone", h, {}, "flat.rate", 0.16],
  ["swordofdescension", { ps: [1], traveler: [1] }, {}, "stats.atk", 66],
  ["swordofnarzissenkreuz", {}, {}, "proc", 1.6],
  ["thealleyflash", { hits: [5] }, {}, "bonus", 0.12],
  ["theblacksword", { crit: [1] }, {}, "utility.healAtk", 0.6],
  ["thedockhandsassistant", { cast: [3], hits: [7] }, {}, "stats.em", 40],
  ["theflute", { hits: [1, 2, 3, 4] }, {}, "proc", 1],
  ["toukaboushigure", { hits: [1, 12], defeats: [7] }, {}, "bonus", 0.16],
  ["travelershandysword", h, {}, "utility.healFraction", 0.01],
  ["urakumisugiri", h, E, "bonus", 0.48],
  [
    "whitelakefrostfeather",
    { hits: [1, 2, 3] },
    {},
    "specialCrit.Stellar Glimmer",
    0.5,
  ],
  ["wolffang", { skill: [1, 2, 3, 4] }, E, "stats.critRate", 0.08],
  ["xiphosmoonlight", {}, {}, "conversion.rate", 0.00036],
  ["blackcliffwarbow", { hits: [1, 2, 30] }, {}, "stats.atkPct", 0.24],
  ["blackcliffagate", { hits: [1, 2, 30] }, {}, "stats.atkPct", 0.24],
  ["blackcliffslasher", { hits: [1, 2, 30] }, {}, "stats.atkPct", 0.24],
  ["blackclifflongsword", { hits: [1, 2, 30] }, {}, "stats.atkPct", 0.24],
  ["favoniuswarbow", h, {}, "utility.energy", 6],
  ["favoniuscodex", h, {}, "utility.energy", 6],
  ["favoniusgreatsword", h, {}, "utility.energy", 6],
  ["favoniussword", h, {}, "utility.energy", 6],
  ["mouunsmoon", { cost: [400] }, Q, "bonus", 0.4],
  ["akuoumaru", { cost: [400] }, Q, "bonus", 0.4],
  ["royalbow", h, {}, "stats.critRate", 0.08],
  ["royalgrimoire", h, {}, "stats.critRate", 0.08],
  ["royalgreatsword", h, {}, "stats.critRate", 0.08],
  ["royallongsword", h, {}, "stats.critRate", 0.08],
  ["memoryofdust", { ...h, ...shield }, {}, "stats.atkPct", 0.08],
  ["theunforged", { ...h, ...shield }, {}, "stats.atkPct", 0.08],
  ["summitshaper", { ...h, ...shield }, {}, "stats.atkPct", 0.08],
  ["sacrificialbow", h, E, "utility.skillResets", 1],
  ["sacrificialfragments", h, E, "utility.skillResets", 1],
  ["sacrificialgreatsword", h, E, "utility.skillResets", 1],
  ["sacrificialsword", h, E, "utility.skillResets", 1],
];
const sub: Record<string, string> = {
  CRITICAL: "critRate",
  CRITICAL_HURT: "critDamage",
  ATTACK_PERCENT: "atkPct",
  DEFENSE_PERCENT: "defPct",
  HP_PERCENT: "hpPct",
  CHARGE_EFFICIENCY: "er",
  ELEMENT_MASTERY: "em",
};
for (const [name, input, c, path, n, rank] of cases) {
  it(name + " applies " + path, () => {
    const result = testWeapon(name, input, c, rank);
    for (const refinement of result.weapon.ranks) {
      const active = testWeapon(name, input, c, refinement.rank);
      const damage = weaponHit(active, base, hit);
      expect(Number.isFinite(damage.average)).toBe(true);
      for (const values of [
        active.utility,
        active.team,
        active.special,
        active.specialCrit,
      ])
        expect(Object.values(values).every(Number.isFinite)).toBe(true);
    }
    const substat = sub[result.weapon.substat_type?.slice(11) ?? ""];
    const x = path
      .split(".")
      .reduce<unknown>((x, k) => (x as Record<string, unknown>)[k], result);
    const initial =
      path === "stats." + substat ? (result.level.substat_value ?? 0) : 0;
    expect(Number(x) - initial).toBeCloseTo(n, 8);
  });
}
it("covers every new passive with a named example", () => {
  expect(
    weapons.filter(
      (w) =>
        w.weapon_type !== "Polearm" &&
        w.ranks.length &&
        !cases.some(([slug]) => slug === w.slug),
    ),
  ).toEqual([]);
});
it("adds DEF scaling before hit multipliers and leaves skill damage alone", () => {
  const h = weaponHit(testWeapon("redhornstonethresher"), base, hit);
  expect(h.primary.base).toBeCloseTo(
    h.stats.total.atk + 0.4 * h.stats.total.def,
  );
  expect(testWeapon("redhornstonethresher", {}, E).flat).toBeUndefined();
});
it("uses HP and separate resistance for extra damage", () => {
  const h = weaponHit(testWeapon("ashgravendrinkinghorn"), base, {
    ...hit,
    physicalResistance: 0.5,
  });
  expect(h.proc?.base).toBeCloseTo(0.4 * h.stats.total.hp);
  expect(h.proc?.normal).toBeCloseTo(0.1 * h.stats.total.hp);
});
it("keeps proc probability and crit independent", () => {
  const h = weaponHit(testWeapon("theviridescenthunt"), base, hit);
  expect(h.procAverage).toBeCloseTo(4 * h.proc!.average);
  const guaranteed = weaponHit(
    testWeapon("messenger", { weak: [1] }, C),
    base,
    hit,
  );
  expect(guaranteed.proc!.rate).toEqual(1);
});
it("uses Key's HP conversion once and reports party share", () => {
  const h = weaponHit(
    testWeapon("keyofkhajnisut", { hits: [1, 2, 3] }),
    base,
    hit,
  );
  expect(h.stats.total.em).toBeCloseTo(0.0056 * h.stats.total.hp);
  expect(h.scaledTeam).toBeCloseTo(0.002 * h.stats.total.hp);
});
it("filters reaction bonuses and applies Stellar crit only to Stellar", () => {
  const stats = {
    em: 0,
    critRate: 1,
    critDamage: 1,
    weaponEffect: testWeapon("whitelakefrostfeather", { hits: [1, 2, 3] }),
  };
  const stellar = directDamage({
    event: { name: "Stellar Swirl", element: "Cryo" },
    stats,
    talent: 100,
    resistance: 0,
  });
  const lunar = directDamage({
    event: { name: "Lunar-Bloom" },
    stats,
    talent: 100,
    resistance: 0,
  });
  expect(
    stellar.critical / stellar.normal - lunar.critical / lunar.normal,
  ).toBeCloseTo(0.5);
  const owner = {
    level: 90,
    id: "a",
    em: 0,
    weaponEffect: testWeapon("blackmarrowlantern"),
  };
  expect(calculatePacket("Bloom", owner).bonus).toBe(0.48);
  expect(calculatePacket("Burgeon", owner).bonus).toBe(0);
  const group = contributorDamage({
    event: { name: "Stellar Swirl", phase: "initial" },
    contributors: [{ ...stats, id: "a", level: 90 }],
    resistance: 0,
  });
  expect(
    group.individuals[0].critical / group.individuals[0].normal,
  ).toBeCloseTo(stellar.critical / stellar.normal);
});
it("takes the strongest Movement ATK while preserving different bonuses", () => {
  const w = testWeapon("elegyfortheend", { hits: [1, 2, 3, 4] });
  const ally = testWeapon("freedomsworn", { hits: [1, 2] }, {}, 5);
  const result = weaponHit(w, base, {
    ...hit,
    allies: [{ effect: ally }, { effect: ally }],
  });
  expect(result.party.stats.atkPct).toBeCloseTo(0.2);
  expect(result.party.bonus).toBeCloseTo(0.32);
  expect(result.stats.total.atk).toBeCloseTo(result.stats.base.atk * 1.4);
});
it("adds stackable EM but gates switch transfers", () => {
  const w = testWeapon("huntersbow");
  const one = { effect: testWeapon("athousandfloatingdreams") },
    switcher = { effect: testWeapon("thrillingtalesofdragonslayers", h) };
  const result = weaponHit(w, base, { ...hit, allies: [one, one, switcher] });
  expect(result.stats.total.em).toBe(80);
  expect(result.party.stats.atkPct).toBe(0);
  expect(
    weaponHit(w, base, {
      ...hit,
      allies: [{ ...switcher, switchedToRecipient: true }],
    }).party.stats.atkPct,
  ).toBe(0.24);
});
it("shares only the converted portion of Evenstar", () => {
  const effect = testWeapon("wanderingevenstar");
  const amount = weaponHit(effect, base, hit, [
    { source: "EM", em: 200 },
  ]).scaledTeam;
  const test = weaponHit(testWeapon("huntersbow"), base, {
    ...hit,
    allies: [{ effect, scaledTeam: amount }],
  });
  expect(test.party.stats.atk).toBeCloseTo(0.072 * (200 + effect.stats.em!));
});
it("applies the four second grace only after actual overlap", () => {
  const rate = (t: number, heal = 5) =>
    testWeapon(
      "silvershowerheartstrings",
      { cast: [t], bond: [6], heal: [heal] },
      Q,
    ).stats.critRate ?? 0;
  expect(rate(28.99)).toBeCloseTo(0.28);
  expect(rate(29)).toBe(0);
  expect(rate(28, 1)).toBe(0);
});
it("locks out additional sigils while Movement is on cooldown", () => {
  const at = (t: number) =>
    testWeapon("freedomsworn", { hits: [t + 1, t, 1, 0] }).team.atkPct;
  expect(at(20)).toBeUndefined();
  expect(at(21)).toBe(0.2);
});
it("expires independent stacks, clears consumed seals and stops counting blades", () => {
  expect(
    testWeapon("whitelakefrostfeather", { hits: [8, 2, 1] }).specialCrit,
  ).toEqual({});
  expect(testWeapon("verdict", { hits: [1], skill: [0.2] }, E).bonus).toBe(0);
  expect(testWeapon("verdict", { hits: [1], skill: [0.19] }, E).bonus).toBe(
    0.18,
  );
  expect(testWeapon("skywardpride", { ...burst, used: [8] }).proc).toBe(0);
  expect(
    testWeapon("lightoffoliarincision", { ...h, used: [28] }).flat,
  ).toBeUndefined();
});
it("respects reset cooldown and on-field requirements", () => {
  expect(
    testWeapon("sacrificialsword", { hits: [29] }, E).utility.resetChance,
  ).toBe(0);
  expect(
    testWeapon("sacrificialsword", { hits: [30] }, E).utility.resetChance,
  ).toBe(0.4);
  expect(
    testWeapon("sacrificialsword", {}, { ...E, offField: true }).utility
      .resetChance,
  ).toBe(0);
  expect(
    testWeapon("favoniussword", {}, { offField: true }).utility.procChance,
  ).toBe(0);
});
it("resolves HP-to-EM and nonstacking ally Bloom without copying wielder EM", () => {
  const weaponEffect = testWeapon("keyofkhajnisut", { hits: [1, 2, 3] });
  const ally = {
    effect: testWeapon("nightweaverslookingglass", { ...h, lunar: [1] }),
  };
  const partyWeapons = weaponHit(weaponEffect, base, {
    ...hit,
    allies: [ally, ally],
  }).party;
  const owner = {
    id: "a",
    level: 90,
    em: 0,
    weaponEffect,
    partyWeapons,
    maxHp: 20000,
  };
  const packet = calculatePacket("Bloom", owner);
  expect(packet.bonus).toBe(1.2);
  expect(packet.emBonus).toBeCloseTo((16 * 112) / 2112);
  expect(() =>
    calculatePacket("Bloom", { ...owner, maxHp: undefined }),
  ).toThrow();
});
it("distinguishes attack scope and element on every Mistsplitter tier", () => {
  for (const [i, input] of [
    {},
    h,
    { ...h, ...burst },
    { ...h, ...burst, partial: [1] },
  ].entries()) {
    expect(testWeapon("mistsplitterreforged", input, {}, 5).bonus).toBeCloseTo(
      0.24 + [0, 0.16, 0.32, 0.56][i],
    );
    expect(
      testWeapon("mistsplitterreforged", input, { ownerElement: "Cryo" }, 5)
        .bonus,
    ).toBe(0.24);
  }
});
it("rejects fractional team counts and invalid event ages", () => {
  expect(() =>
    testWeapon("athousandfloatingdreams", { same: [1.2] }),
  ).toThrow();
  expect(() => testWeapon("clashofkings", {}, { skillAge: -1 })).toThrow();
  expect(() => testWeapon("cloudforged", { hits: [NaN] })).toThrow();
});
it.each([
  [1, 0.16, 3],
  [2, 0.2, 3],
  [3, 0.24, 5],
  [4, 0.32, 5],
  [5, 0.4, 5],
])(
  "Exaiphanes Blade R%i uses Traveler-only resonance and cooldown",
  (rank, atk, energy) => {
    const w = testWeapon(
      "exaiphanesblade",
      { traveler: [1], hits: [6, 5, 1], elements: [4] },
      {},
      rank,
    );
    const inactive = testWeapon("exaiphanesblade", {}, {}, rank);
    expect((w.stats.atkPct ?? 0) - (inactive.stats.atkPct ?? 0)).toBeCloseTo(
      atk,
    );
    expect(
      (w.stats.critDamage ?? 0) - (inactive.stats.critDamage ?? 0),
    ).toBeCloseTo(rank > 1 ? 0.24 : 0);
    expect(w.utility.energy).toBe(2 * energy);
  },
);
