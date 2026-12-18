import archive from "../data/generated/weapons.json";
import {
  weaponEffect as resolve,
  type WeaponContext,
  type WeaponRecord,
} from "./weaponRules";
import type { Conditions } from "./setEffects";
import { calculateStats, type StatSource, type BaseStats } from "./stats";
import { calculateHit, type Modifiers } from "./damage";
import type { ReactionInput } from "./reactions";
export { polearms, type WeaponContext, type WeaponRecord } from "./weaponRules";
export const weapons: readonly WeaponRecord[] = archive.filter(
  (w) => w.source_status !== "unobtainable_archive_entry",
);
export function weaponEffect(
  slug: string,
  rank: number,
  index: number,
  c: WeaponContext,
  input: Conditions = {},
) {
  return resolve(slug, rank, index, c, input, weapons);
}
export type WeaponEffect = ReturnType<typeof weaponEffect>;
export interface PartyWeapon {
  effect: WeaponEffect;
  // Supply weaponHit(...).scaledTeam for buffs scaled from the ally's stats.
  scaledTeam?: number;
  switchedToRecipient?: boolean;
}
const movement = new Set([
  "elegyfortheend",
  "songofbrokenpines",
  "freedomsworn",
]);
const cumulative = new Set([
  "athousandfloatingdreams",
  "wanderingevenstar",
  "makhairaaquamarine",
  "xiphosmoonlight",
]);
// Keep the strongest instance for each non-stacking attribute. The wielder
// has already applied its own effect, so return only the additional amount.
export function partyWeaponEffects(
  recipient: WeaponEffect,
  allies: readonly PartyWeapon[],
) {
  const out: Record<string, number> = {};
  const groups = new Map<string, Record<string, number>>();
  const group = (slug: string) => (movement.has(slug) ? "movement" : slug);
  const own = group(recipient.weapon.slug);
  for (const { effect, scaledTeam, switchedToRecipient } of allies) {
    const slug = effect.weapon.slug;
    const values = { ...effect.team };
    if (effect.teamTarget) {
      if (
        scaledTeam === undefined ||
        !Number.isFinite(scaledTeam) ||
        scaledTeam < 0
      )
        throw RangeError("Missing or invalid scaled team amount");
      values[effect.teamTarget] = scaledTeam;
    }
    if (!switchedToRecipient) delete values.nextAtkPct;
    for (const [key, x] of Object.entries(values)) {
      if (cumulative.has(slug)) {
        out[key] = (out[key] ?? 0) + x;
        continue;
      }
      const id = group(slug),
        bucket = groups.get(id) ?? {};
      const existing = id === own ? (recipient.team[key] ?? 0) : 0;
      bucket[key] = Math.max(bucket[key] ?? 0, x - existing);
      groups.set(id, bucket);
    }
  }
  for (const values of groups.values())
    for (const [key, x] of Object.entries(values))
      out[key] = (out[key] ?? 0) + x;
  const { kind, element, offField } = recipient.context;
  const active = !offField;
  const stats: StatSource = {
    source: "Party weapons",
    atk: out.atk ?? 0,
    atkPct:
      (out.atkPct ?? 0) +
      (out.nextAtkPct ?? 0) +
      (active ? (out.activeAtkPct ?? 0) + (out.activeAllyAtkPct ?? 0) : 0),
    em: out.em ?? 0,
    er: out.er ?? 0,
  };
  const bonus =
    (active ? (out.activeBonus ?? 0) : 0) +
    (element !== "Physical" ? (out.elemental ?? 0) : 0) +
    (out[element] ?? 0) +
    (["normal", "charged", "plunge"].includes(kind)
      ? (out.attackBonus ?? 0)
      : 0) +
    (kind === "plunge" ? (out.plunge ?? 0) : 0);
  return { stats, bonus, values: out };
}
// Inputs exclude weapon stats. Use the attack's actual pre-bonus talent coefficient.
export function weaponHit(
  effect: WeaponEffect,
  base: Omit<BaseStats, "weaponAtk">,
  hit: {
    level: number;
    enemyLevel: number;
    resistance: number;
    physicalResistance?: number;
    talent: number;
    bonus?: number;
    physicalBonus?: number;
    allies?: readonly PartyWeapon[];
    modifiers?: Modifiers;
    reaction?: Pick<ReactionInput, "trigger" | "aura" | "bonuses">;
  },
  sources: readonly StatSource[] = [],
) {
  const party = partyWeaponEffects(effect, hit.allies ?? []);
  const stats = calculateStats(
    { ...base, weaponAtk: effect.level.base_atk },
    [...sources, party.stats, { source: effect.weapon.name, ...effect.stats }],
    effect.conversion ? [effect.conversion] : [],
  );
  const total = stats.total;
  function amount(scale: WeaponEffect["flat"]) {
    return scale
      ? Math.min(
          scale.cap ?? Infinity,
          scale.rate * Math.max(0, total[scale.from] - (scale.threshold ?? 0)),
        )
      : 0;
  }
  const shared = {
    level: hit.level,
    enemyLevel: hit.enemyLevel,
    critRate: total.critRate,
    critDamage: total.critDamage,
    attack: total.atk,
  };
  const primary = calculateHit({
    ...shared,
    ...hit.modifiers,
    talent: hit.talent,
    resistance: hit.resistance,
    bonus:
      (hit.bonus ?? 0) +
      party.bonus +
      effect.bonus +
      amount(effect.scaledBonus),
    flatBonus: (hit.modifiers?.flatBonus ?? 0) + amount(effect.flat),
    reaction: hit.reaction ? { ...hit.reaction, em: total.em } : undefined,
  });
  const proc = effect.proc
    ? calculateHit({
        ...shared,
        attack: total[effect.procStat],
        critRate: effect.guaranteedCrit ? 1 : total.critRate,
        talent: effect.proc,
        resistance: hit.physicalResistance ?? hit.resistance,
        bonus:
          effect.physical +
          (hit.physicalBonus ?? 0) +
          (effect.weapon.slug === "skywardpride"
            ? effect.refinement.values[0]
            : effect.weapon.slug.startsWith("prizedisshinblade")
              ? -0.5
              : 0),
        defReduction: hit.modifiers?.defReduction,
        defIgnore: hit.modifiers?.defIgnore,
        damageReduction: hit.modifiers?.damageReduction,
      })
    : undefined;
  const procAverage = (proc?.average ?? 0) * effect.chance * effect.procHits;
  return {
    stats,
    primary,
    proc,
    procAverage,
    average: primary.average + procAverage,
    scaledTeam: amount(effect.scaledTeam),
    party,
  };
}
