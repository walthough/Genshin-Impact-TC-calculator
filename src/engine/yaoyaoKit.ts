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
  stats: ["atk", "hp", "healingBonus"],
  actions: {
    ...attacks.actions,
    skill: { label: "Summon Throwing Mode" },
    burst: { label: "Moonjade Descent" },
    throw: { label: "Throwing Mode radish" },
    jump: { label: "Jumping Mode radish" },
    move: { label: "Sprint, jump or run (A1)" },
    tick: { label: "Starscatter heal" },
  },
  fields: {
    off: countField("Yaoyao swapped out before generation (0 or 1)", 0, 1),
    burstAge: ageField("Uninterrupted Legacy at generation"),
    skillAge: ageField("Latest Skill"),
    lastMove: ageField("Last A1 throw"),
    lastStamina: ageField("Last C1 restoration"),
    lastEnergy: ageField("Last C2 refund"),
    prior: ageField("Prior radish on active recipient"),
    inside: countField("Active character in explosion (0 or 1)", 1, 1),
    enemy: countField("Enemy hit (0 or 1)", 1, 1),
    ready: countField(
      "Two regular throws since last Mega or summon (0 or 1)",
      0,
      1,
    ),
    mega: countField("Mega Radishes already thrown by this summon", 0, 2),
    lowest: { label: "Lowest nearby HP (%)", initial: 100, min: 0, max: 100 },
    nearby: countField("Opponent nearby (0 or 1)", 1, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets = attacks.packets(action, n, facts);
    const cast = action === "burst",
      summon = action === "skill";
    const off = !!s.off && ["throw", "jump", "move", "tick"].includes(action);
    const legacy = cast || (!off && within(s.burstAge, q.param6));
    const healing = 1 + s.healingBonus / 100;
    if (summon)
      facts.push(
        { label: "Throwing Mode duration", value: e.param4, unit: "s" },
        { label: "Maximum summons", value: 2 },
        { label: "Radish lifetime", value: e.param5, unit: "s" },
        { label: "Cooldown", value: e.param6, unit: "s" },
      );
    if (cast) {
      packets.push(talentHit("Moonjade Descent", "burst", "Dendro", q.param4));
      facts.push(
        { label: "Legacy duration", value: q.param6, unit: "s" },
        { label: "Maximum Jumping summons", value: 3 },
        { label: "Cooldown", value: q.param7, unit: "s" },
        { label: "Energy cost", value: q.param8 },
      );
    }
    if (legacy)
      facts.push(
        { label: "Movement speed bonus", value: 15, unit: "%" },
        { label: "Dendro RES bonus", value: q.param5 * 100, unit: "%" },
      );
    const moving =
      action === "move" &&
      kit.talent("passive1").unlocked &&
      !within(s.lastMove, 0.6);
    const throwing = action === "throw";
    if (throwing || (legacy && (moving || action === "jump"))) {
      const t = legacy ? q : e;
      if (!moving)
        facts.push({
          label: "Target",
          value:
            s.lowest <= 70
              ? "Lowest HP"
              : s.nearby
                ? "Opponent"
                : s.lowest < 100
                  ? "Character"
                  : "Random",
        });
      if (s.enemy)
        packets.push(
          talentHit(
            "White Jade Radish",
            legacy ? "burst" : "skill",
            "Dendro",
            t.param1,
          ),
        );
      facts.push(
        {
          label: legacy
            ? "Party healing per member"
            : "Healing per nearby character",
          value: (s.hp * t.param2 + t.param3) * healing,
        },
        {
          label: "Stamina restored",
          value: kit.has(1) && s.inside && !within(s.lastStamina, 5) ? 15 : 0,
        },
        {
          label: "Energy restored",
          value:
            kit.has(2) && legacy && s.enemy && !within(s.lastEnergy, 0.8)
              ? 3
              : 0,
        },
      );
      if (throwing && kit.has(6) && s.ready && s.mega < 2) {
        if (s.enemy)
          packets.push(talentHit("Mega Radish", "skill", "Dendro", 0.75));
        facts.push({
          label: "Mega active healing",
          value: s.inside ? s.hp * 0.075 * healing : 0,
        });
      }
    }
    if (action === "tick")
      facts.push({
        label: "Starscatter healing",
        value:
          kit.talent("passive2").unlocked && s.prior >= 1 && s.prior <= 5
            ? s.hp * 0.008 * healing
            : 0,
      });
    const em =
      cast || summon || within(s.skillAge, 8) || within(s.burstAge, 8)
        ? Math.min(120, s.hp * 0.003)
        : 0;
    facts.push({ label: "EM bonus", value: kit.has(4) ? em : 0 });
    return {
      packets,
      facts,
      onField: !off,
      buffs: [
        kit.buff(1, {
          id: "tutelage",
          target: "active",
          element: "Dendro",
          when: () => within(s.prior, 8),
          effect: () => ({ modifiers: { extraBonus: 0.15 } }),
        }),
        kit.buff(4, {
          id: "winsome",
          target: "self",
          effect: () => ({ stats: { em } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
