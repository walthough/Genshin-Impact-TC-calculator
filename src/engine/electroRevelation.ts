import {
  countField,
  talentHit,
  type Inputs,
  type Packet,
} from "./characterCombatDefinition";
export const revelationFields = {
  revelation: countField("Witch’s Revelation unlocked (0 or 1)", 0, 1),
  field: countField("Polestar Field active (0 or 1)", 0, 1),
  applications: countField("Polestar applications"),
  stellar: { label: "Other Stellar-Conduct DMG bonus (%)", initial: 0, min: 0 },
};
export function stellarBolt(
  label: string,
  s: Inputs,
  coefficient: number,
  bonus: number,
  element: "Electro" | "Cryo" = "Electro",
): Packet {
  return {
    ...talentHit(label, "proc", element, coefficient),
    direct: {
      event: {
        name: "Stellar-Conduct",
        element,
        applications: s.field ? s.applications : 0,
      },
      baseBonus: 0,
      reactionBonus: s.stellar / 100 + bonus,
    },
  };
}
