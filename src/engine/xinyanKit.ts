import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(4, 9);

const xinyanCombat: CombatAdapter = {
  stats: ["atk", "def"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged spin hit" },
    finisher: { label: "Charged spin finisher" },
    skill: { label: "Sweeping Fervor cast" },
    shieldTick: { label: "Rave shield Pyro pulse" },
    burst: { label: "Riff Revolution Physical hit" },
    burstTick: { label: "Riff Revolution Pyro pulse" },
  },
  fields: {
    skillTargets: countField("Enemies hit on Sweeping Fervor cast", 1),
    shieldAge: ageField("Age of current shield"),
    shieldSource: countField("Shield came from C2 Burst (0 or 1)", 0, 1),
    shieldBroken: countField("Shield has broken (0 or 1)", 0, 1),
    priorSwingAge: ageField(
      "Age of last Sweeping Fervor swing hit on this target",
    ),
    critAge: ageField("Age of last successful C1 CRIT trigger"),
    channeling: countField(
      "Xinyan is channeling a Charged Attack during this pulse (0 or 1)",
      0,
      1,
    ),
    burstTicks: countField(
      "Riff Revolution Pyro pulses hitting this target",
      1,
      7,
    ),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const rank =
      (action !== "skill" && s.shieldSource && kit.has(2)) ||
      (action === "burst" && kit.has(2))
        ? 3
        : Math.min(
            3,
            Math.max(
              1,
              s.skillTargets + Number(kit.talent("passive1").unlocked),
            ),
          );
    const newShield = action === "skill" || (action === "burst" && kit.has(2));
    const shield =
      !s.shieldBroken && s.shieldAge >= 0 && s.shieldAge < e.param9;
    const charged = action === "spin" || action === "finisher";
    const buffs = [
      kit.buff("passive2", {
        id: "xinyan-rock-n-roll",
        target: "active",
        element: "Physical",
        when: () => shield,
        effect: () => ({ modifiers: { extraBonus: 0.15 } }),
      }),
      kit.buff(4, {
        id: "xinyan-wildfire-rhythm",
        target: "team",
        element: "Physical",
        duration: 12,
        events: s.priorSwingAge >= 0 ? [{ time: -s.priorSwingAge }] : [],
        effect: () => ({ modifiers: { resReduction: 0.15 } }),
      }),
      kit.buff(6, {
        id: "xinyan-rockin-world",
        target: "self",
        when: ({ kind }) =>
          kind === "charged" ||
          (!!s.channeling &&
            (action === "shieldTick" || action === "burstTick")),
        effect: () => ({ conversion: { from: "def", to: "atk", rate: 0.5 } }),
      }),
    ];
    const packets = attacks.packets(action, n, "Physical");
    const facts: Fact[] = [
      {
        label: "C1 Normal and Charged Attack Speed bonus",
        value: kit.has(1) && s.critAge >= 0 && s.critAge < 5 ? 12 : 0,
        unit: "%",
      },
    ];
    if (charged) {
      packets.push(
        talentHit(
          "Charged attack",
          "charged",
          "Physical",
          action === "spin" ? n.param5 : n.param6,
        ),
      );
      facts.push({
        label: "Stamina consumption per second",
        value: n.param7 * (kit.has(6) ? 0.7 : 1),
      });
    }
    if (action === "skill") {
      if (s.skillTargets)
        packets.push(
          talentHit("Sweeping Fervor swing", "skill", "Pyro", e.param1),
        );
      facts.push({ label: "Skill cooldown", value: e.param10, unit: "s" });
    }
    if (action === "shieldTick" && shield && rank === 3) {
      packets.push(talentHit("Rave shield pulse", "skill", "Pyro", e.param8));
    }
    if (action === "burst") {
      packets.push({
        ...talentHit("Riff Revolution impact", "burst", "Physical", q.param1),
        guaranteedCrit: kit.has(2),
      });
      facts.push(
        { label: "Burst cooldown", value: q.param3, unit: "s" },
        { label: "Burst energy cost", value: q.param4 },
      );
    }
    if (action === "burstTick") {
      for (let i = 1; i <= s.burstTicks; i++)
        packets.push(
          talentHit(
            "Riff Revolution Pyro pulse " + i,
            "burst",
            "Pyro",
            q.param2,
          ),
        );
    }
    if (newShield) {
      const capacity =
        e["param" + 2 * rank] * s.def + e["param" + (2 * rank + 1)];
      facts.push(
        { label: "Shield level", value: rank },
        {
          label: "Shield capacity against other damage at cast",
          value: capacity,
        },
        {
          label: "Shield capacity against Pyro at cast",
          value: 2.5 * capacity,
        },
        { label: "Shield duration", value: e.param9, unit: "s" },
      );
    }
    return { packets, facts, buffs };
  },
};

export default xinyanCombat;
