import {
  damageSummary,
  type ActionContext,
  type DamageEvent,
} from "./singleAction";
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
  row: ActionContext = {},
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
  const kit = resolveKit(data, {
    ...progression,
    tartaglia: row.tartaglia ?? progression.tartaglia,
  });
  const {
    packets,
    buffs: local = [],
    facts: adapterFacts = [],
    standaloneReactionFacts,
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
    active: row.active ?? (onField ? data.slug : ""),
    time: row.time ?? 0,
    hp: s.hpPercent / 100,
  };
  const buffs = local.map((rule) => ({
    ...rule,
    instance: row.instance ?? rule.instance,
    origin: context.time,
    recipient:
      rule.recipient === undefined
        ? undefined
        : (row.recipient ?? rule.recipient),
  }));
  const rules = [...buffs, ...(row.buffs ?? [])];
  const target = row.target ?? "enemy";
  const events: DamageEvent[] = [];
  const facts = [...adapterFacts, ...(standaloneReactionFacts?.(
    (owner, element, reaction) => {
      if (!row.buffs?.length) return 0;
      const actor = owner === "self" ? data.slug : (row.recipient ?? "recipient");
      const event = {
        ...context,
        actor,
        actorElement: actor === data.slug ? data.element : undefined,
        hexerei: actor === data.slug ? context.hexerei : undefined,
        element,
        kind: "reaction",
      };
      const resolved = resolveBuffs(
        row.buffs,
        event,
        row.cast ? { ...event, ...row.cast } : undefined,
      );
      return ({ ...resolved.reactionBonuses, ...resolved.directBonuses })[reaction] ?? 0;
    },
  ) ?? [])];
  for (const fact of facts) {
    if (!fact.damage) continue;
    const { owner, type } = fact.damage;
    events.push({
      owner:
        owner === "self"
          ? data.slug
          : owner === "team"
            ? owner
            : (row.recipient ?? owner),
      target,
      type,
      expected: fact.value,
    });
  }
  const swirlResult =
    swirl &&
    (() => {
      const active = resolveBuffs(rules, {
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
          id: data.slug,
          level: s.level,
          em,
          bonuses: active.reactionBonuses,
          swirlFlat,
          crit: swirlCrit ? { Swirl: swirlCrit } : undefined,
        },
        { [swirl]: s.resistance / 100 - (active.modifiers.resReduction ?? 0) },
        swirl,
      );
    })();
  if (swirlResult)
    events.push({
      owner: data.slug,
      target,
      type: "Swirl",
      expected: swirlResult.average,
    });
  const result = {
    facts: swirlResult
      ? [
          ...facts,
          {
            label: swirlResult.element + " Swirl damage",
            value: swirlResult.normal,
          },
          ...(swirlCrit
            ? [
                { label: "Critical Swirl damage", value: swirlResult.critical },
                { label: "Average Swirl damage", value: swirlResult.average },
              ]
            : []),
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
          rules,
          event,
          row.cast
            ? { ...event, ...row.cast }
            : packetCastAge === undefined
              ? undefined
              : { ...event, time: event.time - packetCastAge },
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
            s.resistance / 100 +
            resistanceOffset -
            (active.modifiers.resReduction ?? 0);
          const reactionBonus =
            direct.reactionBonus +
            (active.directBonuses[direct.event.name] ?? 0);
          const hit = directDamage({
            event: direct.event,
            talent: scaled,
            resistance: effectiveResistance,
            stats: {
              em: stats.em,
              critRate: guaranteedCrit ? 1 : stats.critRate,
              critDamage: stats.critDamage,
              baseBonus: direct.baseBonus,
              reactionBonus,
              flat: direct.flat,
              elevation: direct.elevation,
            },
          });
          const totalBonus = hit.emBonus + reactionBonus;
          events.push({
            owner: data.slug,
            target,
            type: direct.event.name,
            expected: hit.average,
          });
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
            ? {
                trigger: element,
                aura,
                em: stats.em,
                bonuses: active.reactionBonuses,
              }
            : undefined,
          terms,
          level: s.level,
          enemyLevel: s.enemyLevel,
          resistance: s.resistance / 100 + resistanceOffset,
          bonus: s.bonus / 100,
          critRate: guaranteedCrit ? 1 : stats.critRate,
          critDamage: stats.critDamage,
        });
        events.push({
          owner: data.slug,
          target,
          type: kind === "proc" ? "proc" : "hit",
          expected: hit.average,
        });
        return { label, kind, element, ...hit };
      },
    ),
  };
  return { ...result, grants: buffs, ...damageSummary(events) };
}
