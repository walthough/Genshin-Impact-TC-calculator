import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
import { calculatePacket } from "./transformative";

const attacks = standardAttacks(4, 9);
export default {
  stats: ["atk", "em", "healingBonus"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged cycle" },
    finish: { label: "Charged finisher" },
    skill: { label: "Artistic Ingenuity" },
    burst: { label: "Painted Dome" },
    core: { label: "One rupturing party core" },
    damage: { label: "Core, Hyperbloom or Burgeon hits Kaveh" },
  },
  fields: {
    dome: ageField("Uninterrupted Painted Dome age"),
    skillAge: ageField("Since Artistic Ingenuity"),
    stacks: countField("Previous EM stacks", 0, 4),
    gain: ageField("Since last EM stack"),
    light: ageField("Since Pairidaeza’s Light"),
    heal: ageField("Since previous core heal"),
    ally: countField("Core created by teammate (1 yes)", 0, 1),
    allyLevel: {
      label: "Teammate level",
      initial: 90,
      min: 1,
      max: 100,
      step: 1,
    },
    allyEm: { label: "Teammate EM at creation", initial: 0, min: 0 },
    extra: { label: "Other core DMG bonus (%)", initial: 0, min: 0 },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const cast = action === "burst",
      skill = action === "skill";
    const active = cast || within(s.dome, q.param2),
      element = active ? "Dendro" : "Physical";
    const packets = attacks.packets(action, n, element),
      facts: Fact[] = [];
    if (action === "spin" || action === "finish") {
      packets.push(
        talentHit(
          "Charged slash",
          "charged",
          element,
          action === "spin" ? n.param5 : n.param6,
        ),
      );
      facts.push(
        { label: "Stamina per second", value: n.param7 },
        { label: "Maximum duration", value: n.param8, unit: "s" },
      );
    }
    const hit = active && packets.length > 0;
    const proc = hit && kit.has(6) && !within(s.light, 3);
    const stacks =
      active && !cast && kit.talent("passive2").unlocked ? s.stacks : 0;
    const next =
      hit && kit.talent("passive2").unlocked && !within(s.gain, 0.1)
        ? Math.min(4, stacks + 1)
        : stacks;
    if (proc)
      packets.push(talentHit("Pairidaeza’s Light", "proc", "Dendro", 0.618));
    if (skill || cast) {
      packets.push(
        talentHit(
          skill ? "Scan" : "Painted Dome",
          skill ? "skill" : "burst",
          "Dendro",
          skill ? e.param1 : q.param1,
        ),
      );
      facts.push({
        label: "Cooldown",
        value: skill ? e.param2 : q.param4,
        unit: "s",
      });
      if (cast)
        facts.push(
          { label: "Duration", value: q.param2, unit: "s" },
          { label: "Energy cost", value: q.param5 },
        );
    }
    const c1 = kit.has(1) && (skill || within(s.skillAge, 3));
    const em = s.em + 25 * stacks;
    const party = active ? q.param3 : 0,
      own = kit.has(4) ? 0.6 : 0;
    facts.push(
      {
        label: "Extended reach and interruption resistance",
        value: active ? "Yes" : "No",
      },
      {
        label: "Normal ATK speed bonus",
        value: active && kit.has(2) ? 15 : 0,
        unit: "%",
      },
      {
        label: "Force nearby cores to burst",
        value: proc || skill || cast ? "Yes" : "No",
      },
      { label: "EM after action", value: s.em + 25 * next },
      { label: "Dendro RES bonus", value: c1 ? 50 : 0, unit: "%" },
      { label: "Incoming healing bonus", value: c1 ? 25 : 0, unit: "%" },
      { label: "Party core bonus", value: 100 * party, unit: "%" },
      { label: "Additional Kaveh core bonus", value: 100 * own, unit: "%" },
    );
    if (action === "damage")
      facts.push({
        label: "Self healing",
        value:
          kit.talent("passive1").unlocked && !within(s.heal, 0.5)
            ? 3 * em * (1 + s.healingBonus / 100 + (c1 ? 0.25 : 0))
            : 0,
      });
    return {
      packets,
      facts,
      standaloneReactionFacts: (reactionBonus) => {
        if (action !== "core") return [];
        const owner = s.ally ? "recipient" : "self";
        const result = calculatePacket(
          "Bloom",
          {
            id: s.ally ? "ally" : "kaveh",
            level: s.ally ? s.allyLevel : s.level,
            em: s.ally ? s.allyEm : em,
            bonuses: { Bloom: party + (s.ally ? 0 : own) + s.extra / 100 + reactionBonus(owner, "Dendro", "Bloom") },
          },
          { Dendro: s.resistance / 100 },
        );
        return [{ label: "Core damage", value: result.average, damage: { type: "Bloom", owner } }];
      },
      buffs: [
        kit.buff("passive2", {
          id: "craft",
          target: "self",
          effect: () => ({ stats: { em: 25 * stacks } }),
        }),
        kit.buff("combat3", {
          id: "dome",
          target: "team",
          effect: () => ({ reactionBonuses: { Bloom: party } }),
        }),
        kit.buff(4, {
          id: "banquet",
          target: "self",
          effect: () => ({ reactionBonuses: { Bloom: own } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
