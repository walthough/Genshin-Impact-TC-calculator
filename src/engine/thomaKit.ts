import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = physicalAttacks([[1], [2], [3, 3], [4]], 7, [5]);
export default {
  stats: ["atk", "hp"],
  actions: {
    ...attacks.actions,
    skill: { label: "Blazing Blessing" },
    burst: { label: "Crimson Ooyoroi" },
    collapse: { label: "Active Normal Attack triggers Fiery Collapse" },
    attacked: { label: "Shielded character attacked" },
  },
  fields: {
    burstAge: ageField("Active Ooyoroi age"),
    last: ageField("Last Fiery Collapse"),
    refresh: ageField("Last Barrier grant or refresh"),
    remaining: {
      label: "Remaining raw absorption before event",
      initial: 0,
      min: 0,
    },
    stacks: countField("Active A1 stacks on recipient", 0, 5),
    lastStack: ageField("Last A1 stack on recipient"),
    ally: countField("Other character attacked (0 or 1)", 1, 1),
    lastCd: ageField("Last C1 trigger"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];
    const packets = attacks.packets(action, n, facts);

    const duration = q.param7 + (kit.has(2) ? 3 : 0);
    const collapse =
      action === "collapse" &&
      within(s.burstAge, duration) &&
      !within(s.last, 1);
    const cast = action === "skill";
    const grant = cast || collapse;
    const age = grant ? 0 : s.refresh;
    const shield = within(s.refresh, e.param4) ? s.remaining : 0;
    const stacks = kit.talent("passive1").unlocked
      ? Math.min(
          5,
          (within(s.lastStack, 6) ? s.stacks : 0) +
            Number(grant && !within(s.lastStack, 0.3)),
        )
      : 0;
    const cap = e.param5 * s.hp + e.param6;
    const absorption = Math.min(
      cap,
      shield +
        (cast
          ? e.param2 * s.hp + e.param3
          : collapse
            ? q.param3 * s.hp + q.param4
            : 0),
    );
    facts.push(
      { label: "Barrier after action", value: absorption },
      { label: "Shield Strength", value: 5 * stacks, unit: "%" },
      {
        label: "Effective Pyro absorption",
        value: 2.5 * absorption * (1 + 0.05 * stacks),
      },
    );
    if (grant)
      facts.push({
        label: "New duration",
        value: cast ? e.param4 : q.param5,
        unit: "s",
      });
    if (cast) {
      packets.push(talentHit("Blazing Blessing", "skill", "Pyro", e.param1));
      facts.push({ label: "Skill cooldown", value: e.param7, unit: "s" });
    }
    if (collapse)
      packets.push({
        ...talentHit("Fiery Collapse", "burst", "Pyro", q.param2),
        additionalScaling: kit.talent("passive2").unlocked
          ? [{ stat: "hp", coefficient: 0.022 }]
          : [],
      });
    if (action === "burst") {
      packets.push(talentHit("Crimson Ooyoroi", "burst", "Pyro", q.param1));
      facts.push(
        { label: "Ooyoroi duration", value: duration, unit: "s" },
        { label: "Burst cooldown", value: q.param8, unit: "s" },
        { label: "Energy cost", value: q.param9 },
        { label: "Energy restored", value: kit.has(4) ? 15 : 0 },
      );
    }
    if (action === "attacked")
      facts.push({
        label: "Reduction to both cooldowns",
        value: shield && s.ally && kit.has(1) && !within(s.lastCd, 20) ? 3 : 0,
        unit: "s",
      });
    return {
      packets,
      facts,
      buffs: [
        kit.buff(6, {
          id: "burning-heart",
          target: "team",
          duration: 6,
          events: age >= 0 ? [{ time: -age }] : [],
          when: ({ kind }) => ["normal", "charged", "plunge"].includes(kind),
          effect: () => ({ modifiers: { extraBonus: 0.15 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
