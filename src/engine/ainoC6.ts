import { within } from "./characterCombatDefinition";

export function inventionBonus(gleam: boolean) {
  return gleam ? 0.35 : 0.15;
}

// The selected contributor uses a separate input, never a manual total
// that might already include C6.
export function lunarRecipientBonus(
  name: string,
  row: { id: string; reactionBonus: number; otherBonus: number },
  recipient: string,
  age: number,
  gleam: boolean,
) {
  if (
    row.id !== recipient ||
    (name !== "Lunar-Charged" &&
      name !== "Lunar-Bloom" &&
      name !== "Lunar-Crystallize")
  )
    return row.reactionBonus / 100;
  return row.otherBonus / 100 + (within(age, 15) ? inventionBonus(gleam) : 0);
}
