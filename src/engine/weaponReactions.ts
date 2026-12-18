import type { WeaponEffect, partyWeaponEffects } from "./weapons";
export interface ReactionWeapon {
  weaponEffect?: WeaponEffect;
  partyWeapons?: ReturnType<typeof partyWeaponEffects>;
  /** Final maximum HP, including equipment, for HP-to-EM conversions. */
  maxHp?: number;
}
export function reactionWeapon(input: ReactionWeapon, name: string) {
  const w = input.weaponEffect,
    party = input.partyWeapons?.values;
  const family = name.startsWith("Lunar")
    ? "Lunar"
    : name.startsWith("Stellar")
      ? "Stellar Glimmer"
      : "";
  let em = (w?.stats.em ?? 0) + (party?.em ?? 0);
  if (w?.conversion?.to === "em" && w.conversion.rate) {
    if (!Number.isFinite(input.maxHp) || !(input.maxHp! > 0))
      throw RangeError("Final Max HP required for weapon EM conversion");
    em += input.maxHp! * w.conversion.rate;
  }
  return {
    em,
    bonus:
      (w?.special[name] ?? 0) +
      (w?.special[family] ?? 0) +
      (party?.[name] ?? 0) +
      (party?.[family] ?? 0),
    critRate: w?.stats.critRate ?? 0,
    critDamage:
      (w?.stats.critDamage ?? 0) +
      (w?.specialCrit[name] ?? 0) +
      (w?.specialCrit[family] ?? 0),
  };
}
