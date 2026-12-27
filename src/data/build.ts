import {
  damageSummary,
  type ActionContext,
  type DamageEvent,
} from "../engine/singleAction";
import { equipmentEffects, huTaoSets } from "../engine/sets";
import { calculateArtifacts, type ArtifactBuild } from "../engine/artifacts";
import type { Buff } from "../engine/buffs";
import c from "./generated/hutao.json";
import { huTaoKit, kitDefaults } from "../engine/huTaoKit";
import type { Kit } from "../engine/talents";
import { huTaoHit } from "../engine/hutao";
import { polearms, weaponEffect } from "../engine/weaponRules";
import type { Conditions } from "../engine/setEffects";
export { c };
const defaultPolearm = polearms.findIndex((x) => x.slug === "whitetassel");
export const defaults = {
  ...kitDefaults,
  character: c.levels.length - 1,
  weapon: polearms[defaultPolearm].levels.length - 1,
  rank: 5,
  polearm: defaultPolearm,
  talent: 10,
  mastery: 0,
  skill: 0,
  skillAge: 0,
  aura: 0,
  overloadedBonus: 0,
  aggravateBonus: 0,
  spreadBonus: 0,
  vaporizeBonus: 0,
  meltBonus: 0,
  hpPercent: 100,
  hydro: 0,
  yelan: 0,
  yelanAge: 0,
  flatHp: 0,
  hpPct: 0,
  flatAtk: 0,
  atkPct: 0,
  flatDef: 0,
  defPct: 0,
  em: 0,
  er: 0,
  critRate: 0,
  critDamage: 0,
  baseIncrease: 0,
  flatBonus: 0,
  extraBonus: 0,
  damageReduction: 0,
  elevation: 0,
  defReduction: 0,
  defIgnore: 0,
  resReduction: 0,
  enemy: 100,
  res: 10,
};
export function evaluate(
  s: typeof defaults & {
    skillEndAge?: number;
    c6Triggers?: readonly number[];
    healthEvents?: readonly import("../engine/huTaoKit").HealthEvent[];
    weaponInput?: Conditions;
    buffs?: readonly Buff[];
    artifacts?: ArtifactBuild;
    erTarget?: number;
  },
  context: ActionContext = {},
) {
  if (!Number.isInteger(s.skill) || s.skill < 0 || s.skill > 10)
    throw new RangeError("Invalid skill level");
  const character = huTaoKit(c.kit as Kit, c.levels[s.character].ascension, {
    ...s,
    tartaglia: context.tartaglia ?? !!s.mastery,
  });
  const aura = (["None", "Hydro", "Cryo", "Electro"] as const)[s.aura];
  if (!aura) throw new RangeError("Invalid aura");
  const artifacts = s.artifacts ? calculateArtifacts(s.artifacts) : undefined;

  const item = polearms[s.polearm];
  if (!item?.levels[s.weapon]) throw RangeError("Invalid weapon");
  const passive = weaponEffect(
    item.slug,
    s.rank,
    s.weapon,
    {
      kind: character.kind,
      element: character.element,
      baseAtk: c.levels[s.character].base_atk + item.levels[s.weapon].base_atk,
      hp: s.hpPercent / 100,
      aura,
      skillAge: s.skill ? s.skillAge : undefined,
    },
    s.weaponInput,
  );
  function calculate(proc: boolean, er = 1) {
    const effects = s.artifacts
      ? equipmentEffects(s.artifacts, {
          kind: proc ? "proc" : character.kind,
          element: proc ? "Physical" : character.element,
          er,
          weapon: "polearm",
          ownerElement: "Pyro",
          hp: s.hpPercent / 100,
          aura,
          skillAge: s.skill ? s.skillAge : undefined,
        })
      : [];
    const hit = huTaoHit({
      context,
      kind: character.kind,
      element: character.element,
      blossomRatio: character.blossomRatio,
      blossomHp: s.blossomHp,
      proc,
      aura,
      overloadedBonus: s.overloadedBonus / 100,
      vaporizeBonus: s.vaporizeBonus / 100,
      meltBonus: s.meltBonus / 100,
      hp: s.hpPercent / 100,
      skillAge: s.skillAge,
      hydro: !!s.hydro,
      yelanAge: s.yelan ? s.yelanAge : undefined,
      buffs: [...character.buffs, ...huTaoSets(effects), ...(s.buffs ?? [])],
      gobletBonuses: artifacts?.main,
      modifiers: {
        baseMultiplier: proc ? 1 : 1 + s.baseIncrease / 100,
        flatBonus: proc ? 0 : s.flatBonus,
        extraBonus: s.extraBonus / 100,
        damageReduction: s.damageReduction / 100,
        elevation: s.elevation / 100,
        defReduction: s.defReduction / 100,
        defIgnore: s.defIgnore / 100,
        resReduction: s.resReduction / 100,
      },
      skillRate: character.skillRate,
      bonuses: [
        { source: item.name, ...passive.stats },
        ...(artifacts ? [{ source: "Artifacts", ...artifacts.total }] : []),
        {
          source: "Manual",
          hp: s.flatHp,
          hpPct: s.hpPct / 100,
          atk: s.flatAtk,
          atkPct: s.atkPct / 100,
          def: s.flatDef,
          defPct: s.defPct / 100,
          em: s.em,
          er: s.er / 100,
          critRate: s.critRate / 100,
          critDamage: s.critDamage / 100,
        },
      ],
      character: c.levels[s.character],
      weapon: passive.level,
      weaponConversion: passive.conversion,
      baseRate: c.base_crit_rate,
      baseDamage: c.base_crit_damage,
      talent: proc ? passive.proc : character.rate,
      normalBonus: proc ? passive.physical : passive.bonus,
      enemyLevel: s.enemy,
      resistance: s.res / 100,
    });
    return {
      ...hit,
      passive,
      effects,
      artifacts,
      erMet: hit.stats.total.er * 100 + 1e-9 >= (s.erTarget ?? 100),
    };
  }
  let hit = calculate(false);
  if (
    character.kind === "burst" &&
    hit.effects.some((x) => x.name === "Emblem of Severed Fate" && x.tier === 4)
  )
    hit = calculate(false, hit.stats.total.er);
  const proc = passive.proc ? calculate(true) : undefined;
  const procAverage = (proc?.average ?? 0) * passive.chance;
  const owner = "hutao",
    target = context.target ?? "enemy";
  const events: DamageEvent[] = [
    { owner, target, type: "hit", expected: hit.average },
  ];
  if (proc) events.push({ owner, target, type: "proc", expected: procAverage });
  if (hit.packet)
    events.push({
      owner,
      target,
      type: "Overloaded",
      expected: hit.packet.average,
    });
  return {
    ...hit,
    character,
    healing:
      character.healing *
      hit.stats.total.hp *
      (1 + hit.effects.reduce((n, x) => n + (x.utility.healing ?? 0), 0)) *
      (1 +
        hit.effects.reduce((n, x) => n + (x.utility.incomingHealing ?? 0), 0)),
    proc,
    procAverage,
    ...damageSummary(events),
    grants: character.allyBuffs.map((rule) => ({
      ...rule,
      origin: context.time ?? s.skillAge,
      instance: context.instance,
    })),
  };
}
