import { resolveBuffs } from "./buffs";
import { directDamage } from "./advanced";
import { calculateConventionalHit } from "./damage";
import { resolveKit, type Kit, type Progression } from "./talents";
import { calculateStats } from "./stats";
import { calculatePacket } from "./transformative";
import {
  combatStats,
  type CombatAdapter,
  type Field,
  type Inputs,
} from "./characterCombatDefinition";

export function evaluateCombatAdapter(
  adapter: CombatAdapter,
  data: Kit,
  progression: Progression,
  action: string,
  inputs: Inputs = {},
) {
  if (!Object.hasOwn(adapter.actions, action))
    throw new RangeError("Unsupported character combat action");
  const fields: Record<string, Field> = { ...combatStats, ...adapter.fields };
  for (const key of Object.keys(inputs)) {
    if (!Object.hasOwn(fields, key))
      throw new RangeError("Unknown input " + key);
  }
  const s = Object.fromEntries(
    Object.entries(fields).map(([key, field]) => {
      const value = inputs[key] ?? field.initial;
      if (
        !Number.isFinite(value) ||
        value < (field.min ?? -Infinity) ||
        value > (field.max ?? Infinity) ||
        (field.step === 1 && !Number.isInteger(value))
      )
        throw new RangeError("Invalid input " + field.label);
      return [key, value];
    }),
  );
  const kit = resolveKit(data, progression);
  const {
    packets,
    buffs = [],
    facts = [],
    swirl,
    swirlFlat,
    swirlCrit,
    onField = true,
    castAge,
  } = adapter.evaluate(kit, action, s);
  const kindCounts = new Map<string, number>();
  const context = {
    actor: data.slug,
    actorElement: data.element,
    hexerei: s.hexerei === 1,
    active: onField ? data.slug : "",
    time: 0,
    hp: s.hpPercent / 100,
  };
  const swirlResult =
    swirl &&
    (() => {
      const active = resolveBuffs(buffs, {
        ...context,
        kind: "reaction",
        element: swirl,
      });
      const em =
        s.em +
        active.sources.reduce((total, source) => total + (source.em ?? 0), 0);
      return calculatePacket(
        "Swirl",
        {
          id: data.slug, level: s.level, em, bonuses: active.reactionBonuses,
          swirlFlat, crit: swirlCrit ? { Swirl: swirlCrit } : undefined,
        },
        { [swirl]: s.resistance / 100 - (active.modifiers.resReduction ?? 0) },
        swirl,
      );
    })();
  return {
    facts: swirlResult
      ? [
          ...facts,
          {
            label: swirlResult.element + " Swirl damage",
            value: swirlResult.normal,
          },
          ...(swirlCrit ? [
            { label: "Critical Swirl damage", value: swirlResult.critical },
            { label: "Average Swirl damage", value: swirlResult.average },
          ] : []),
        ]
      : facts,
    swirl: swirlResult,
    buffs,
    packets: packets.map(
      ({
        label,
        kind,
        element,
        coefficient,
        stat = "atk",
        guaranteedCrit,
        castAge: packetCastAge = castAge,
        additionalScaling = [],
        resistanceOffset = 0,
        aura,
        direct,
      }) => {
        const kindIndex = kindCounts.get(kind) ?? 0;
        kindCounts.set(kind, kindIndex + 1);
        const event = {
          ...context,
          kind,
          kindIndex,
          element,
        };
        const active = resolveBuffs(
          buffs,
          event,
          packetCastAge === undefined
            ? undefined
            : { ...event, time: -packetCastAge },
        );
        const { total: stats } = calculateStats(
          {
            characterAtk: s.baseAtk,
            weaponAtk: 0,
            hp: s.baseHp,
            def: s.baseDef,
            critRate: s.critRate / 100,
            critDamage: s.critDamage / 100,
          },
          [
            {
              source: "Build before kit effects",
              atk: s.atk - s.baseAtk,
              hp: s.hp - s.baseHp,
              def: s.def - s.baseDef,
              em: s.em,
            },
            ...active.sources,
          ],
          active.conversions,
        );
        const terms = [{ stat, coefficient }, ...additionalScaling].map(
          ({ stat = "atk", coefficient }) => ({
            stat,
            coefficient,
            value: stat === "fixed" ? 1 : stats[stat],
          }),
        );
        if (direct) {
          const contributions = terms.map((term) => ({
            ...term,
            multiplier: 1,
            amount: term.coefficient * term.value,
          }));
          const scaled = contributions.reduce(
            (sum, term) => sum + term.amount,
            0,
          );
          const effectiveResistance =
            s.resistance / 100 + resistanceOffset - (active.modifiers.resReduction ?? 0);
          const hit = directDamage({
            event: direct.event,
            talent: scaled,
            resistance: effectiveResistance,
            stats: {
              em: stats.em,
              critRate: guaranteedCrit ? 1 : stats.critRate,
              critDamage: stats.critDamage,
              baseBonus: direct.baseBonus,
              reactionBonus: direct.reactionBonus,
              flat: direct.flat,
              elevation: direct.elevation,
            },
          });
          const totalBonus = hit.emBonus + direct.reactionBonus;
          return {
            label,
            kind,
            ...hit,
            element,
            contributions,
            scaled,
            effectiveResistance,
            totalBonus,
            bonusMultiplier: 1 + totalBonus,
            defense: 1,
            effectiveDefReduction: 0,
            elevationMultiplier: 1 + (direct.elevation ?? 0),
            amplificationMultiplier: 1,
            reaction: undefined,
          };
        }
        const hit = calculateConventionalHit({
          ...active.modifiers,
          reaction: aura
            ? { trigger: element, aura, em: stats.em, bonuses: active.reactionBonuses }
            : undefined,
          terms,
          level: s.level,
          enemyLevel: s.enemyLevel,
          resistance: s.resistance / 100 + resistanceOffset,
          bonus: s.bonus / 100,
          critRate: guaranteedCrit ? 1 : stats.critRate,
          critDamage: stats.critDamage,
        });
        return { label, kind, element, ...hit };
      },
    ),
  };
}
