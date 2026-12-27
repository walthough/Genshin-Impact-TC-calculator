import {
  ageField,
  countField,
  within,
  talentHit,
  type Inputs,
  type Packet,
} from "./characterCombatDefinition";
import { revelationFields } from "./electroRevelation";
export const swirlFields = {
  swirlAge: ageField("Last party Stellar Swirl"),
  songEntry: countField("Entered Swirl Radiance during Vodyanitsa’s A1 Song", 0, 1),
};

export function swirlRadiance(s: Inputs, age = s.swirlAge) {
  return within(age, s.songEntry ? 12 : 8);
}

export const radianceFields = {
  field: revelationFields.field,
  applications: revelationFields.applications,
  ...swirlFields,
  stellar: { label: "Other Stellar Glimmer DMG bonus (%)", initial: 0, min: 0 },
};
export function radiance(
  s: Inputs,
  atk: number,
  bonus: number,
  elevation: number,
) {
  const swirl = !s.field && swirlRadiance(s);
  const active = !!s.field || swirl;
  const baseBonus = Math.min(0.14, 0.00007 * atk);
  function hit(label: string, conduct: number, wind: number): Packet {
    return {
      ...talentHit(label, "proc", "Cryo", swirl ? wind : conduct),
      direct: {
        event: swirl
          ? { name: "Stellar Swirl", element: "Cryo" }
          : {
              name: "Stellar-Conduct",
              element: "Cryo",
              applications: s.field ? s.applications : 0,
            },
        baseBonus,
        reactionBonus: bonus + s.stellar / 100,
        elevation,
      },
    };
  }
  return {
    active,
    swirl,
    hit,
    facts: [
      {
        label: "Radiance",
        value: s.field ? "Stellar-Conduct" : swirl ? "Stellar Swirl" : "None",
      },
      { label: "Stellar base bonus", value: 100 * baseBonus, unit: "%" },
    ],
  };
}
