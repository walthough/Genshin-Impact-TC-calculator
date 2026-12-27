import { directDamage } from "./advanced";
import { calculatePacket } from "./transformative";
import {
  combatStats,
  type StandaloneReactionFacts,
  type Inputs,
} from "./characterCombatDefinition";

export const recipientFields = {
  ownerEm: { label: "Reaction owner’s final EM", initial: 0, min: 0 },
  ownerBonus: {
    label: "Other bonus for selected reaction (%)",
    initial: 0,
    min: 0,
  },
  lunarTalent: {
    label: "Lunar-Bloom talent damage before bonuses",
    initial: 1000,
    min: 0,
  },
  ownerRate: {
    ...combatStats.critRate,
    label: "Lunar-Bloom owner CRIT Rate (%)",
  },
  ownerDamage: {
    ...combatStats.critDamage,
    label: "Lunar-Bloom owner CRIT DMG (%)",
  },
};

export function recipientDamage(
  s: Inputs,
  action: string,
  nahidaC2: boolean,
  favorUnits: number,
): StandaloneReactionFacts {
  return (reactionBonus) => {
    const name = (["Burning", "Bloom", "Hyperbloom", "Burgeon"] as const).find(
      (reaction) => reaction === action,
    );
    const bonus = s.ownerBonus / 100;
    const resistance = s.resistance / 100;
    if (!name && action !== "lunar") return [];
    const hit = name
      ? calculatePacket(
          name,
          {
            id: "recipient",
            level: s.ownerLevel,
            em: s.ownerEm,
            bonuses: { [name]: bonus + reactionBonus("recipient", name === "Burning" ? "Pyro" : "Dendro", name) },
            crit: {
              [name]: {
                rate: Math.min(1, s.otherRate / 100 + (nahidaC2 ? 0.2 : 0)),
                damage: 1,
              },
            },
          },
          { Pyro: resistance, Dendro: resistance },
        )
      : directDamage({
          event: { name: "Lunar-Bloom" },
          talent: s.lunarTalent,
          resistance,
          stats: {
            em: s.ownerEm,
            reactionBonus: bonus + 0.007 * favorUnits + reactionBonus("recipient", "Dendro", "Lunar-Bloom"),
            critRate: s.ownerRate / 100 + (nahidaC2 ? 0.1 : 0),
            critDamage: s.ownerDamage / 100 + (nahidaC2 ? 0.2 : 0),
          },
        });
    return [
      { label: "Reaction damage before CRIT", value: hit.normal },
      { label: "Average reaction damage", value: hit.average, damage: { type: name ?? "Lunar-Bloom", owner: "recipient" } },
    ];
  };
}
