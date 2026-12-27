import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = physicalAttacks([[1], [2], [3, 4], [5]], 8, [6]);
export default {
  stats: ["atk", "baseAtk", "healingBonus"],
  actions: {
    ...attacks.actions,
    press: { label: "Thunderbolt Strike · tap" },
    hold: { label: "Thunderbolt Strike · hold" },
    burst: { label: "Hunter’s Advance" },
    field: { label: "Hunting Field tick" },
    maul: { label: "Tugarin attack" },
    reaction: { label: "Nearby party Electro reaction" },
  },
  fields: {
    er: { label: "Energy Recharge (%)", initial: 100, min: 100 },
    burst: ageField("Hunter’s Advance"),
    fieldHit: ageField("Previous field tick this Burst"),
    maulHit: ageField("Previous maul this Burst"),
    mark: ageField("Target’s Hunter’s Mark"),
    precision: ageField("Hunter’s Precision"),
    second: ageField("Second Precision stack"),
    polar: countField("Inside Polestar Field", 0, 1),
    active: countField("Alyosha active during persistent effects", 0, 1),
    energy: ageField("Previous C1 restoration"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [],
      packets = attacks.packets(action, n, facts);
    const skill = action === "press" || action === "hold",
      duration = q.param3 + (kit.has(2) ? 6 : 0);
    const live = within(s.burst, duration),
      field = action === "field" && live && !within(s.fieldHit, 2),
      maul = action === "maul" && live && !within(s.maulHit, 2);
    const onField =
      !!s.active || !["reaction", "maul", "field"].includes(action);
    const marked = within(s.mark, e.param4),
      trigger = maul && marked,
      apply = skill || action === "n4" || (field && kit.has(2));
    const prior =
      Number(within(s.precision, e.param6)) +
      Number(kit.has(6) && within(s.second, e.param6));
    const stacks = Math.min(kit.has(6) ? 2 : 1, prior + Number(trigger));
    const heal = s.atk + (onField ? s.baseAtk * prior * e.param5 : 0);
    if (skill) {
      packets.push(
        talentHit(
          "Thunderbolt Strike",
          "skill",
          "Electro",
          action === "press" ? e.param1 : e.param2,
        ),
      );
      facts.push(
        { label: "Electro particles", value: 5 },
        { label: "Skill cooldown", value: e.param3, unit: "s" },
        {
          label: "Enhanced interruption RES while aiming",
          value: Number(action === "hold"),
        },
      );
    }
    if (action === "burst")
      facts.push(
        { label: "Taunt and Tugarin duration", value: duration, unit: "s" },
        { label: "Burst cooldown", value: q.param4, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      );
    if (field || maul)
      packets.push(
        talentHit(
          field ? "Hunting Field" : "Tugarin",
          "burst",
          "Electro",
          field ? q.param1 : q.param2,
        ),
      );
    if (maul) {
      const healing = heal * (1 + s.healingBonus / 100);
      facts.push(
        {
          label: "Active healing",
          value: kit.talent("passive1").unlocked ? 1.2 * healing : 0,
        },
        {
          label: "Lowest HP ratio healing",
          value: kit.has(4) ? 0.6 * healing : 0,
        },
      );
    }
    facts.push(
      {
        label: "Mark remaining",
        value: apply ? e.param4 : marked && !trigger ? e.param4 - s.mark : 0,
        unit: "s",
      },
      { label: "Precision stacks after action", value: stacks },
      {
        label: "Active ATK after action",
        value: 100 * stacks * e.param5,
        unit: "%",
      },
      {
        label: "Active Stellar-Conduct bonus after action",
        value: s.polar ? 20 * stacks : 0,
        unit: "%",
      },
      { label: "Active EM after action", value: stacks === 2 ? 100 : 0 },
      {
        label: "Energy restored",
        value:
          action === "reaction" && kit.has(1) && !within(s.energy, 18) ? 15 : 0,
      },
    );
    return {
      packets,
      facts,
      onField,
      buffs: [
        kit.buff("combat2", {
          id: "precision",
          target: "active",
          when: () => prior > 0,
          effect: () => ({ stats: { atkPct: prior * e.param5 } }),
        }),
        kit.buff(6, {
          id: "mastery",
          target: "active",
          when: () => prior === 2,
          effect: () => ({ stats: { em: 100 } }),
        }),
        kit.buff("passive2", {
          id: "winter",
          target: "self",
          when: ({ kind }) => kind === "skill" || kind === "burst",
          effect: () => ({
            modifiers: { extraBonus: Math.min(0.7, (s.er / 100) * 0.35) },
          }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
