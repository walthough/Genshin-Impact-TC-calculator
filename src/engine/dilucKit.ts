import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(4, 9);

const dilucCombat: CombatAdapter = {
  stats: ["baseAtk", "atk"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged attack repeated strike" },
    finisher: { label: "Charged attack finisher" },
    skill1: { label: "Searing Onslaught first cast" },
    skill2: { label: "Searing Onslaught second cast" },
    skill3: { label: "Searing Onslaught third cast" },
    burst: { label: "Dawn initial slash" },
    phoenix: { label: "Dawn traveling Phoenix hit" },
    explosion: { label: "Dawn final explosion" },
  },
  fields: {
    targetHp: {
      label: "Target HP before hit (%)",
      initial: 100,
      min: 0,
      max: 100,
    },
    dawnAge: ageField("Age of Dawn infusion"),
    skillAge: ageField("Time since previous Searing Onslaught cast"),
    normalsUsed: countField(
      "Normal attacks used since the previous Skill cast",
    ),
    hitStacks: countField("Eligible C2 stacks after prior incoming hits", 0, 3),
    dawnStacks: {
      label: "C2 stacks at Phoenix cast (−1 to infer from last gain)",
      initial: -1,
      min: -1,
      max: 3,
      step: 1,
    },
    lastHitAge: ageField("Age of last successful C2 stack gain"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const a1 = kit.talent("passive1").unlocked;
    const a4 = kit.talent("passive2").unlocked;
    const infusionDuration = q.param5 + (a4 ? 4 : 0);
    const infusion = s.dawnAge >= 0 && s.dawnAge < infusionDuration;
    const rhythm =
      (action === "skill2" || action === "skill3") &&
      s.skillAge >= 2 &&
      s.skillAge < 4;
    const c6 =
      kit.has(6) && s.skillAge >= 0 && s.skillAge < 6 && s.normalsUsed < 2;
    const stacks = s.lastHitAge >= 0 && s.lastHitAge < 10 ? s.hitStacks : 0;
    const delayed = action === "phoenix" || action === "explosion";
    const captured = delayed && s.dawnStacks >= 0;
    const castAge = Math.max(0, s.dawnAge);
    const attackStacks = captured ? s.dawnStacks : s.hitStacks;
    const gainAge = captured ? castAge : s.lastHitAge;
    const buffs = [
      kit.buff("passive2", {
        id: "diluc-blessing",
        target: "self",
        element: "Pyro",
        timing: "snapshot",
        duration: infusionDuration,
        events: s.dawnAge >= 0 ? [{ time: -s.dawnAge }] : [],
        effect: () => ({ modifiers: { extraBonus: 0.2 } }),
      }),
      kit.buff(1, {
        id: "diluc-conviction",
        target: "self",
        when: () => s.targetHp > 50,
        effect: () => ({ modifiers: { extraBonus: 0.15 } }),
      }),
      kit.buff(2, {
        id: "diluc-searing-ember",
        target: "self",
        timing: "snapshot",
        duration: 10,
        events: attackStacks && gainAge >= 0 ? [{ time: -gainAge }] : [],
        effect: () => ({ stats: { atkPct: 0.1 * attackStacks } }),
      }),
      kit.buff(4, {
        id: "diluc-flowing-flame",
        target: "self",
        kind: "skill",
        when: () => rhythm,
        effect: () => ({ modifiers: { extraBonus: 0.4 } }),
      }),
      kit.buff(6, {
        id: "diluc-flaming-sword",
        target: "self",
        kind: "normal",
        when: () => c6,
        effect: () => ({ modifiers: { extraBonus: 0.3 } }),
      }),
    ];
    const element = infusion ? "Pyro" : "Physical";
    const packets = attacks.packets(action, n, element);
    const facts: Fact[] = [
      {
        label: "C2 Attack Speed bonus",
        value: kit.has(2) ? stacks * 5 : 0,
        unit: "%",
      },
      { label: "C6 Normal Attack Speed bonus", value: c6 ? 30 : 0, unit: "%" },
    ];
    if (action === "spin" || action === "finisher") {
      packets.push(
        talentHit(
          "Charged slash",
          "charged",
          element,
          action === "spin" ? n.param5 : n.param6,
        ),
      );
      facts.push(
        {
          label: "Stamina consumption per second",
          value: n.param7 * (a1 ? 0.5 : 1),
        },
        {
          label: "Charged attack maximum duration",
          value: n.param8 + (a1 ? 3 : 0),
          unit: "s",
        },
      );
    }
    if (action.startsWith("skill")) {
      packets.push(
        talentHit(
          "Searing Onslaught " + action[5],
          "skill",
          "Pyro",
          e["param" + action[5]],
        ),
      );
      facts.push(
        { label: "Skill cooldown from first cast", value: e.param4, unit: "s" },
        {
          label: "Skill preserves Normal Attack combo",
          value: kit.has(6) ? "Yes" : "No",
        },
      );
    }
    if (action === "burst") {
      packets.push(talentHit("Dawn initial slash", "burst", "Pyro", q.param1));
      facts.push(
        { label: "Pyro infusion duration", value: infusionDuration, unit: "s" },
        { label: "Burst cooldown", value: q.param4, unit: "s" },
        { label: "Burst energy cost", value: q.param6 },
      );
    }
    if (action === "phoenix" || action === "explosion") {
      packets.push(
        talentHit(
          action === "phoenix" ? "Phoenix contact" : "Phoenix explosion",
          "burst",
          "Pyro",
          action === "phoenix" ? q.param2 : q.param3,
        ),
      );
    }
    return {
      packets,
      buffs,
      facts,
      castAge: delayed ? castAge : undefined,
    };
  },
};

export default dilucCombat;
