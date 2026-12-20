import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = physicalAttacks([[1], [2], [3], [4, 5], [6]], 9, [7]);
export default {
  stats: ["atk", "hp", "healingBonus"],
  actions: {
    ...attacks.actions,
    tap: { label: "Flowfrost Arrow" },
    hold: { label: "Rimestar Flare and shards" },
    burst: { label: "Skyfeather Song" },
    eagle: { label: "Active Normal Attack hit" },
    crit: { label: "Active character scores a CRIT" },
  },
  fields: {
    skillAge: ageField("Soulwind age"),
    burstAge: ageField("Eagleplume age"),
    targets: countField(
      "Distinct targets struck by Skill (including first)",
      1,
    ),
    stacks: countField("Existing Detector stacks", 0, 5),
    used: countField("A4 stack already granted (0 or 1)", 0, 1),
    lastHeal: ageField("Last Eagleplume heal on recipient"),
    refunds: countField("Previous C4 refunds this Burst", 0, 5),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];
    const packets = attacks.packets(action, n, facts);

    const cast = action === "tap" || action === "hold";
    const wind = cast || within(s.skillAge, e.param5);
    const eagle = within(s.burstAge, q.param6);
    const a1 = kit.talent("passive1").unlocked;
    const a4 = kit.talent("passive2").unlocked;
    const cap = a1 ? 3 + Number(a4) + Number(kit.has(6)) : 0;
    let stacks = wind ? s.stacks : 0;
    if (cast) {
      const hold = action === "hold";
      const additional = Math.max(0, s.targets - 1);
      const shards = Math.min(3, additional);
      stacks =
        (hold ? shards : additional) + Number(kit.has(2) && s.targets > 0);
      if (s.targets)
        packets.push(
          talentHit(
            hold ? "Rimestar Flare" : "Flowfrost Arrow",
            "skill",
            "Cryo",
            hold ? e.param2 : e.param1,
          ),
        );
      if (hold)
        for (let i = 1; i <= shards; i++)
          packets.push(
            talentHit("Other target " + i, "skill", "Cryo", e.param3),
          );
      facts.push(
        { label: "Skill cooldown", value: e.param6, unit: "s" },
        { label: "Soulwind duration", value: e.param5, unit: "s" },
      );
    }
    if (action === "crit" && a4 && wind && eagle && !s.used) stacks++;
    stacks = Math.min(cap, stacks);
    const factor = 1 + s.healingBonus / 100;
    const interval = q.param5 * (wind && kit.has(1) ? 1 - e.param4 : 1);
    if (action === "burst")
      facts.push(
        {
          label: "Party healing per member",
          value: (q.param1 + q.param2 * s.hp) * factor,
        },
        { label: "Duration", value: q.param6, unit: "s" },
        { label: "Burst cooldown", value: q.param7, unit: "s" },
        { label: "Energy cost", value: q.param8 },
      );
    if (action === "eagle") {
      const heals = eagle && !within(s.lastHeal, interval);
      facts.push(
        { label: "Healing interval", value: interval, unit: "s" },
        {
          label: "Eagleplume healing",
          value: heals ? (q.param3 + q.param4 * s.hp) * factor : 0,
        },
        {
          label: "Mika Energy",
          value: heals && kit.has(4) && s.refunds < 5 ? 3 : 0,
        },
      );
    }
    facts.push(
      { label: "Detector stacks", value: stacks },
      {
        label: "Normal attack speed bonus",
        value: wind ? 100 * e.param4 : 0,
        unit: "%",
      },
      { label: "Active Physical DMG bonus", value: 10 * stacks, unit: "%" },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "detector",
          target: "active",
          element: "Physical",
          effect: () => ({ modifiers: { extraBonus: 0.1 * stacks } }),
        }),
        kit.buff(6, {
          id: "escort",
          target: "active",
          element: "Physical",
          when: () => wind,
          effect: () => ({ stats: { critDamage: 0.6 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
