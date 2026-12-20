import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(5, 10);

const beidouCombat: CombatAdapter = {
  stats: ["atk", "hp"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged flurry hit" },
    finisher: { label: "Charged flurry finisher" },
    counter: { label: "Release Tidecaller" },
    burst: { label: "Stormbreaker cast" },
    wave: { label: "Stormbreaker lightning discharge" },
    shield: { label: "Stormbreaker mitigation" },
  },
  fields: {
    counterHits: countField("Hits received while holding Tidecaller", 0, 2),
    perfect: countField(
      "Tidecaller times incoming hit precisely (0 or 1)",
      0,
      1,
    ),
    fullCounterAge: ageField("Age of last full-power Tidecaller release"),
    attackedAge: ageField("Age of last incoming attack hit for C4"),
    burstAge: ageField("Age of Stormbreaker"),
    previousWaveAge: ageField("Age of last successful discharge trigger"),
    targets: countField("Enemies eligible for lightning jumps", 1),
    targetHits: countField("Maximum discharge hits on selected enemy", 3, 3),
    nearTarget: countField(
      "Enemy is near active character for C6 (0 or 1)",
      1,
      1,
    ),
    shieldBroken: countField(
      "Stormbreaker C1 shield has broken (0 or 1)",
      0,
      1,
    ),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const stacks =
      s.perfect && kit.talent("passive1").unlocked ? 2 : s.counterHits;
    const burstAge = action === "burst" ? 0 : s.burstAge;
    const burst = burstAge >= 0 && burstAge < q.param4;
    const retaliation = kit.has(4) && s.attackedAge >= 0 && s.attackedAge < 10;
    const stormShield =
      burst && kit.has(1) && !s.shieldBroken ? 0.16 * s.hp : 0;
    const buffs = [
      kit.buff("passive2", {
        id: "beidou-lightning-storm",
        target: "self",
        duration: 10,
        events: s.fullCounterAge >= 0 ? [{ time: -s.fullCounterAge }] : [],
        when: ({ kind }) => kind === "normal" || kind === "charged",
        effect: () => ({ modifiers: { extraBonus: 0.15 } }),
      }),
      kit.buff(6, {
        id: "beidou-bane-of-evil",
        target: "team",
        element: "Electro",
        duration: q.param4,
        events: burstAge >= 0 && s.nearTarget ? [{ time: -burstAge }] : [],
        effect: () => ({ modifiers: { resReduction: 0.15 } }),
      }),
    ];
    const packets = attacks.packets(action, n, "Physical");
    const fast =
      kit.talent("passive2").unlocked &&
      s.fullCounterAge >= 0 &&
      s.fullCounterAge < 10;
    const facts: Fact[] = [
      { label: "Party swimming stamina reduction", value: 20, unit: "%" },
      {
        label: "Normal and Charged Attack Speed bonus",
        value: fast ? 15 : 0,
        unit: "%",
      },
      { label: "Reduced Charged Attack windup", value: fast ? "Yes" : "No" },
    ];
    if (retaliation && packets[0]?.kind === "normal") {
      packets.push(talentHit("Stunning Revenge", "proc", "Electro", 0.2));
    }
    if (action === "spin" || action === "finisher") {
      packets.push(
        talentHit(
          "Charged flurry",
          "charged",
          "Physical",
          action === "spin" ? n.param6 : n.param7,
        ),
      );
      facts.push({ label: "Stamina consumption per second", value: n.param8 });
    }
    if (action === "counter") {
      packets.push(
        talentHit(
          "Tidecaller release",
          "skill",
          "Electro",
          e.param3 + stacks * e.param4,
        ),
      );
      const capacity = e.param1 * s.hp + e.param2;
      facts.push(
        { label: "Tidecaller charge stacks", value: stacks },
        {
          label: "Tidecaller shield capacity against other damage",
          value: capacity,
        },
        {
          label: "Tidecaller shield capacity against Electro",
          value: 2.5 * capacity,
        },
        { label: "Skill cooldown", value: e.param5, unit: "s" },
      );
    }
    if (
      action === "wave" &&
      burst &&
      (s.previousWaveAge < 0 || s.previousWaveAge >= 1)
    ) {
      const total = s.targets > 1 ? (kit.has(2) ? 5 : 3) : s.targets;
      for (let i = 1; i <= Math.min(s.targetHits, Math.ceil(total / 2)); i++) {
        packets.push(
          talentHit(
            "Stormbreaker discharge " + i,
            "burst",
            "Electro",
            q.param2,
          ),
        );
      }
      facts.push({ label: "Potential hits across all targets", value: total });
    }
    if (action === "burst") {
      packets.push(
        talentHit("Stormbreaker cast", "burst", "Electro", q.param1),
      );
      facts.push(
        { label: "Burst cooldown", value: q.param5, unit: "s" },
        { label: "Burst energy cost", value: q.param6 },
      );
    }
    if (action === "burst" || action === "shield") {
      facts.push(
        {
          label: "Active character damage reduction",
          value: burst ? q.param3 * 100 : 0,
          unit: "%",
        },
        {
          label: "Interruption resistance available",
          value: burst ? "Yes" : "No",
        },
        {
          label: "Stormbreaker shield capacity against other damage",
          value: stormShield,
        },
        {
          label: "Stormbreaker shield capacity against Electro",
          value: 2.5 * stormShield,
        },
      );
    }
    return {
      packets,
      buffs,
      facts,
      castAge: action === "wave" && burst ? burstAge : undefined,
    };
  },
};

export default beidouCombat;
