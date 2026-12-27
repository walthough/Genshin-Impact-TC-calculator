import { calculatePacket } from "./transformative";
import { resolveBuffs, type Buff, type EventContext } from "./buffs";
import { calculateStats, type StatSource } from "./stats";
import { calculateHit, type Modifiers } from "./damage";
export interface Build {
  context?: import("./singleAction").ActionContext;
  gobletBonuses?: Partial<Record<"Pyro" | "Physical", number>>;
  modifiers?: Modifiers & { baseMultiplier?: number };
  aura: "None" | "Hydro" | "Cryo" | "Electro";
  overloadedBonus: number;
  vaporizeBonus: number;
  meltBonus: number;
  skillRate: number;
  kind: string;
  element: "Pyro" | "Physical";
  blossomRatio: number;
  blossomHp: number;
  hp: number;
  skillAge: number;
  hydro: boolean;
  yelanAge?: number;
  buffs?: readonly Buff[];
  bonuses: readonly StatSource[];
  character: {
    ascension: number;
    base_hp: number;
    base_def: number;
    level: number;
    base_atk: number;
    ascension_bonus: number;
  };
  weaponConversion?: import("./stats").Conversion;
  weapon: { base_atk: number };
  proc?: boolean;
  baseRate: number;
  baseDamage: number;
  talent: number;
  normalBonus: number;
  enemyLevel: number;
  resistance: number;
}
export function huTaoHit(b: Build) {
  if (
    !Number.isFinite(b.skillAge) ||
    b.skillAge < 0 ||
    (b.yelanAge !== undefined &&
      (!Number.isFinite(b.yelanAge) || b.yelanAge < 0))
  )
    throw new RangeError("Invalid elapsed time");
  const infused = b.skillRate > 0;
  const element = b.proc ? "Physical" : b.element;
  const context: EventContext = {
    time: b.context?.time ?? b.skillAge,
    active: b.context?.active ?? "hutao",
    actorElement: "Pyro",
    actor: "hutao",
    hp: b.hp,
    kind: b.proc ? "proc" : b.kind,
    element,
  };
  const rules: Buff[] = [...(b.buffs ?? []), ...(b.context?.buffs ?? [])];
  if (b.hydro)
    rules.push({
      id: "hydro",
      source: "Hydro Resonance",
      owner: "team",
      target: "team",
      effect: () => ({ stats: { hpPct: 0.25 } }),
    });
  if (b.yelanAge !== undefined)
    rules.push({
      id: "yelan",
      source: "Adapt With Ease",
      owner: "yelan",
      target: "active",
      duration: 15,
      events: [{ time: context.time - b.yelanAge }],
      effect: ({ elapsed }) => ({
        modifiers: {
          extraBonus: Math.min(0.5, 0.01 + Math.floor(elapsed) * 0.035),
        },
      }),
    });
  const base = {
    characterAtk: b.character.base_atk,
    weaponAtk: b.weapon.base_atk,
    hp: b.character.base_hp,
    def: b.character.base_def,
    critRate: b.baseRate,
    critDamage: b.baseDamage,
  };
  const permanent = [
    { source: "Ascension", critDamage: b.character.ascension_bonus },

    ...b.bonuses,
  ];
  const cast = b.context?.cast && { ...context, ...b.context.cast };
  const buffs = resolveBuffs(rules, context, cast, b.modifiers);
  if (b.weaponConversion) buffs.conversions.push(b.weaponConversion);
  if (infused) {
    // The skill captures Max HP on entry. The normal hit itself reads current buffs.
    const entryTime = context.time - b.skillAge;
    const entry = resolveBuffs(rules, cast?.time === entryTime ? cast : { ...context, time: entryTime });
    const hp = calculateStats(base, [...permanent, ...entry.sources]).before.hp;
    buffs.conversions.push({
      source: "Guide to Afterlife",
      from: "hp",
      to: "atk",
      rate: b.skillRate,
      cap: { base: "atk", ratio: 4 },
      capturedValue: hp,
    });
  }
  const stats = calculateStats(
    base,
    [...permanent, ...buffs.sources],
    buffs.conversions,
  );
  const goblet = b.gobletBonuses?.[element] ?? 0;
  const blossomFlat = b.proc
    ? 0
    : b.blossomRatio * (b.blossomHp || stats.total.hp);
  const hit = {
    ...buffs.modifiers,
    flatBonus:
      (buffs.modifiers.flatBonus ?? 0) +
      blossomFlat +
      stats.total.atk *
        buffs.active.reduce((sum, b) => sum + (b.flatAtk ?? 0), 0),
    extraBonus: (buffs.modifiers.extraBonus ?? 0) + goblet,
    level: b.character.level,
    enemyLevel: b.enemyLevel,
    resistance: b.resistance,
    attack: stats.total.atk,
    talent: b.talent,
    bonus: b.normalBonus,
    critRate: stats.total.critRate,
    critDamage: stats.total.critDamage,
  };
  const packet =
    element === "Pyro" && b.aura === "Electro"
      ? calculatePacket(
          "Overloaded",
          {
            id: context.actor,
            level: hit.level,
            em: stats.total.em,
            bonuses: {
              Overloaded:
                b.overloadedBonus + (buffs.reactionBonuses.Overloaded ?? 0),
            },
          },
          { Pyro: hit.resistance - (hit.resReduction ?? 0) },
        )
      : undefined;
  return {
    goblet,
    blossomFlat,
    packet,
    stats,
    element: context.element,
    buffs,
    ...hit,
    ...calculateHit({
      ...hit,
      reaction: {
        trigger: element,
        aura: b.aura,
        em: stats.total.em,
        bonuses: {
          Vaporize: b.vaporizeBonus + (buffs.reactionBonuses.Vaporize ?? 0),
          Melt: b.meltBonus + (buffs.reactionBonuses.Melt ?? 0),
        },
      },
    }),
  };
}
