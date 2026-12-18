import type { ArtifactBuild, Slot } from "./artifacts";
import type { Buff } from "./buffs";
import type { StatSource } from "./stats";
import { setEffect, type SetHit } from "./setEffects";
export type SetEntry = {
  name: string;
  max: 3 | 4 | 5;
  theme: string;
  circletOnly?: boolean;
  two?: {
    stat:
      | Exclude<keyof StatSource, "source">
      | "normal"
      | "Pyro"
      | "Hydro"
      | "Anemo"
      | "Geo"
      | "Electro"
      | "Cryo"
      | "Dendro"
      | "Physical";
    amount: number;
  };
};
// Names cross-checked against https://library.keqingmains.com/equipment/artifacts
export const catalog: readonly SetEntry[] = [
  {
    name: "A Day Carved From Rising Winds",
    max: 5,
    two: { stat: "atkPct", amount: 0.18 },
    theme: "Hit-triggered bonuses",
  },
  {
    name: "Adventurer",
    max: 3,
    two: { stat: "hp", amount: 1000 },
    theme: "Healing from chests",
  },
  {
    name: "Archaic Petra",
    max: 5,
    two: { stat: "Geo", amount: 0.15 },
    theme: "Shard and Lunar-Crystallize effects",
  },
  {
    name: "Aubade of Morningstar and Moon",
    max: 5,
    two: { stat: "em", amount: 80 },
    theme: "Off-field Lunar damage",
  },
  {
    name: "Berserker",
    max: 4,
    two: { stat: "critRate", amount: 0.12 },
    theme: "CRIT below 70% HP",
  },
  {
    name: "Blizzard Strayer",
    max: 5,
    two: { stat: "Cryo", amount: 0.15 },
    theme: "CRIT against Cryo or Frozen",
  },
  {
    name: "Bloodstained Chivalry",
    max: 5,
    two: { stat: "Physical", amount: 0.25 },
    theme: "Charged attacks after defeating enemies",
  },
  {
    name: "Brave Heart",
    max: 4,
    two: { stat: "atkPct", amount: 0.18 },
    theme: "Damage above 50% enemy HP",
  },
  {
    name: "Celestial Gift",
    max: 5,
    two: { stat: "er", amount: 0.2 },
    theme: "Witch’s Homework effects",
  },
  {
    name: "Crimson Witch of Flames",
    max: 5,
    two: { stat: "Pyro", amount: 0.15 },
    theme: "Pyro stacks and reaction bonuses",
  },
  {
    name: "Deepwood Memories",
    max: 5,
    two: { stat: "Dendro", amount: 0.15 },
    theme: "Dendro resistance reduction",
  },
  {
    name: "Defender's Will",
    max: 4,
    two: { stat: "defPct", amount: 0.3 },
    theme: "Party element resistance",
  },
  {
    name: "Desert Pavilion Chronicle",
    max: 5,
    two: { stat: "Anemo", amount: 0.15 },
    theme: "Charged hit grants attack buffs",
  },
  {
    name: "Disenchantment in Deep Shadow",
    max: 5,
    two: { stat: "atkPct", amount: 0.18 },
    theme: "Superconduct and Stellar-Conduct bonuses",
  },
  {
    name: "Echoes of an Offering",
    max: 5,
    two: { stat: "atkPct", amount: 0.18 },
    theme: "Normal attack proc",
  },
  {
    name: "Emblem of Severed Fate",
    max: 5,
    two: { stat: "er", amount: 0.2 },
    theme: "ER scaling for Burst damage",
  },
  {
    name: "Finale of the Deep Galleries",
    max: 5,
    two: { stat: "Cryo", amount: 0.15 },
    theme: "Zero-energy attack buffs",
  },
  {
    name: "Flower of Paradise Lost",
    max: 5,
    two: { stat: "em", amount: 80 },
    theme: "Core reaction bonuses",
  },
  {
    name: "Fragment of Harmonic Whimsy",
    max: 5,
    two: { stat: "atkPct", amount: 0.18 },
    theme: "Bond of Life changes",
  },
  { name: "Gambler", max: 4, theme: "Skill reset on defeat" },
  {
    name: "Gilded Dreams",
    max: 5,
    two: { stat: "em", amount: 80 },
    theme: "Reaction-based ATK and EM",
  },
  {
    name: "Gladiator's Finale",
    max: 5,
    two: { stat: "atkPct", amount: 0.18 },
    theme: "Normal attacks with eligible weapons",
  },
  { name: "Golden Troupe", max: 5, theme: "Skill damage and off-field bonus" },
  {
    name: "Heart of Depth",
    max: 5,
    two: { stat: "Hydro", amount: 0.15 },
    theme: "Attack buffs after Skill",
  },
  {
    name: "Heart of the Furnace",
    max: 5,
    two: { stat: "atkPct", amount: 0.18 },
    theme: "Stellar Glimmer triggers",
  },
  {
    name: "Husk of Opulent Dreams",
    max: 5,
    two: { stat: "defPct", amount: 0.3 },
    theme: "Curiosity stacks",
  },
  {
    name: "Instructor",
    max: 4,
    two: { stat: "em", amount: 80 },
    theme: "Party EM after reaction",
  },
  { name: "Lavawalker", max: 5, theme: "Damage against Pyro aura" },
  { name: "Long Night's Oath", max: 5, theme: "Plunge damage stacks" },
  {
    name: "Lucky Dog",
    max: 3,
    two: { stat: "def", amount: 100 },
    theme: "Healing from Mora",
  },
  { name: "Maiden Beloved", max: 5, theme: "Incoming healing" },
  {
    name: "Marechaussee Hunter",
    max: 5,
    two: { stat: "normal", amount: 0.15 },
    theme: "HP changes grant CRIT stacks",
  },
  {
    name: "Martial Artist",
    max: 4,
    two: { stat: "normal", amount: 0.15 },
    theme: "Attack buffs after Skill",
  },
  {
    name: "Night of the Sky's Unveiling",
    max: 5,
    two: { stat: "em", amount: 80 },
    theme: "Lunar reaction triggers",
  },
  {
    name: "Nighttime Whispers in the Echoing Woods",
    max: 5,
    two: { stat: "atkPct", amount: 0.18 },
    theme: "Skill and shard shield bonuses",
  },
  { name: "Noblesse Oblige", max: 5, theme: "Party ATK after Burst" },
  {
    name: "Nymph's Dream",
    max: 5,
    two: { stat: "Hydro", amount: 0.15 },
    theme: "Attack and Hydro damage stacks",
  },
  {
    name: "Obsidian Codex",
    max: 5,
    theme: "Nightsoul consumption improves CRIT",
  },
  { name: "Ocean-Hued Clam", max: 5, theme: "Healing becomes damage" },
  {
    name: "Pale Flame",
    max: 5,
    two: { stat: "Physical", amount: 0.25 },
    theme: "Skill hit stacks",
  },
  {
    name: "Prayers for Destiny",
    max: 4,
    circletOnly: true,
    theme: "Hydro duration",
  },
  {
    name: "Prayers for Illumination",
    max: 4,
    circletOnly: true,
    theme: "Pyro duration",
  },
  {
    name: "Prayers for Wisdom",
    max: 4,
    circletOnly: true,
    theme: "Electro duration",
  },
  {
    name: "Prayers to Springtime",
    max: 4,
    circletOnly: true,
    theme: "Cryo duration",
  },
  {
    name: "Resolution of Sojourner",
    max: 4,
    two: { stat: "atkPct", amount: 0.18 },
    theme: "Charged attack CRIT",
  },
  {
    name: "Retracing Bolide",
    max: 5,
    theme: "Shielded normal and charged attacks",
  },
  {
    name: "Scarlet Proof",
    max: 5,
    two: { stat: "atkPct", amount: 0.18 },
    theme: "CRIT and Stellar Swirl",
  },
  {
    name: "Scholar",
    max: 4,
    two: { stat: "er", amount: 0.2 },
    theme: "Energy for Bow and Catalyst users",
  },
  {
    name: "Scroll of the Hero of Cinder City",
    max: 5,
    theme: "Reaction-based team bonuses",
  },
  {
    name: "Shimenawa's Reminiscence",
    max: 5,
    two: { stat: "atkPct", amount: 0.18 },
    theme: "Energy-consuming Skill buff",
  },
  {
    name: "Silken Moon's Serenade",
    max: 5,
    two: { stat: "er", amount: 0.2 },
    theme: "Lunar team effects",
  },
  { name: "Song of Days Past", max: 5, theme: "Healing-based hit bonuses" },
  {
    name: "Tenacity of the Millelith",
    max: 5,
    two: { stat: "hpPct", amount: 0.2 },
    theme: "Skill hits improve party ATK and shields",
  },
  {
    name: "The Exile",
    max: 4,
    two: { stat: "er", amount: 0.2 },
    theme: "Party energy after Burst",
  },
  {
    name: "Thundering Fury",
    max: 5,
    two: { stat: "Electro", amount: 0.15 },
    theme: "Electro reactions and Skill cooldown",
  },
  { name: "Thundersoother", max: 5, theme: "Damage against Electro aura" },
  { name: "Tiny Miracle", max: 4, theme: "Resistance after elemental hits" },
  { name: "Traveling Doctor", max: 3, theme: "Healing on Burst" },
  {
    name: "Unfinished Reverie",
    max: 5,
    two: { stat: "atkPct", amount: 0.18 },
    theme: "Burning-dependent damage",
  },
  {
    name: "Vermillion Hereafter",
    max: 5,
    two: { stat: "atkPct", amount: 0.18 },
    theme: "Burst and HP loss",
  },
  {
    name: "Viridescent Venerer",
    max: 5,
    two: { stat: "Anemo", amount: 0.15 },
    theme: "Swirl damage and resistance reduction",
  },
  {
    name: "Vourukasha's Glow",
    max: 5,
    two: { stat: "hpPct", amount: 0.2 },
    theme: "Skill and Burst buffs",
  },
  {
    name: "Wanderer's Troupe",
    max: 5,
    two: { stat: "em", amount: 80 },
    theme: "Bow and Catalyst charged attacks",
  },
];
export function setFor(name: string, slot: Slot) {
  const entry = catalog.find((s) => s.name === name);
  if (!entry || (entry.circletOnly && slot !== "circlet"))
    throw new RangeError("Invalid artifact set or slot");
  return entry;
}
export function equippedSets(build: ArtifactBuild) {
  const counts = new Map<string, number>();
  for (const p of Object.values(build.pieces))
    if (p.set) counts.set(p.set, (counts.get(p.set) ?? 0) + 1);
  return Array.from(counts, ([name, count]) => {
    const entry = catalog.find((x) => x.name === name)!;

    return { entry, count };
  });
}
export function equipmentEffects(build: ArtifactBuild, hit: SetHit) {
  return equippedSets(build).flatMap(({ entry, count }) => {
    const tiers: (1 | 2 | 4)[] = entry.circletOnly
      ? [1]
      : count >= 4
        ? [2, 4]
        : count >= 2
          ? [2]
          : [];
    return tiers.map((tier) => ({
      tier,
      name: entry.name,
      ...setEffect(entry, tier, hit, build.conditions?.[entry.name]),
    }));
  });
}
export function huTaoSets(
  effects: ReturnType<typeof equipmentEffects>,
): Buff[] {
  return effects.flatMap(
    ({ name, tier, stats, modifiers, reactionBonuses, flatAtk }) => {
      const id = name + " · " + tier + "pc";
      const hasStats = Object.values(stats).some(Boolean);
      const reactions = Object.keys(reactionBonuses).length > 0;
      if (
        !hasStats &&
        !reactions &&
        !flatAtk &&
        !Object.values(modifiers).some(Boolean)
      )
        return [];
      return [
        {
          owner: "hutao",
          target: "self",
          id,
          source: id,
          effect: () => ({
            stats: hasStats ? stats : undefined,
            modifiers,
            flatAtk,
            reactionBonuses: reactions ? reactionBonuses : undefined,
          }),
        },
      ];
    },
  );
}
