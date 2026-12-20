import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2], [3, 4], [5], [6, 7]], 11);

const xingqiuCombat: CombatAdapter = {
  stats: ["atk", "hp", "healingBonus"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Fatal Rainscreen" },
    burst: { label: "Cast Raincutter" },
    wave: { label: "Sword Rain wave" },
    protection: { label: "Rain Sword protection" },
    shatter: { label: "Rain Sword breaks or expires" },
  },
  fields: {
    burstAge: ageField("Age of Raincutter activation"),
    screenAge: ageField("Age of Fatal Rainscreen cast"),
    targetSwordAge: ageField("Age of last Sword Rain hit on target"),
    previousWaveAge: ageField("Age of previous wave trigger"),
    waveNumber: countField("Completed Sword Rain waves this Burst"),
    swordsHit: countField("Maximum swords connecting on this wave", 5, 5),
    swordsBroken: countField("Rain Swords broken since Skill cast", 0, 4),
    expires: countField(
      "Rain Sword duration ends on this event (0 or 1)",
      0,
      1,
    ),
    protectedHit: countField(
      "A protected character takes a sword-breaking hit (0 or 1)",
      1,
      1,
    ),
    hydroAtCast: {
      label:
        "Other snapshot-eligible Hydro DMG Bonus at Rain Sword creation (%)",
      initial: 0,
      min: 0,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const a4 = kit.talent("passive2").unlocked ? 0.2 : 0;
    const duration = q.param2 + (kit.has(2) ? 3 : 0);
    const burst =
      action === "burst" || (s.burstAge >= 0 && s.burstAge < duration);
    const maxSwords = kit.has(1) ? 4 : 3;
    const screen =
      action === "skill" || (s.screenAge >= 0 && s.screenAge < e.param4);
    const remaining = Math.max(0, maxSwords - s.swordsBroken);
    const swords =
      burst || action === "skill" ? maxSwords : screen ? remaining : 0;
    const buffs = [
      kit.buff("passive2", {
        id: "xingqiu-blades-amidst",
        target: "self",
        element: "Hydro",
        effect: () => ({ modifiers: { extraBonus: a4 } }),
      }),
      kit.buff(2, {
        id: "xingqiu-rain-res",
        target: "team",
        element: "Hydro",
        duration: 4,
        events: s.targetSwordAge >= 0 ? [{ time: -s.targetSwordAge }] : [],
        effect: () => ({ modifiers: { resReduction: 0.15 } }),
      }),
    ];
    const packets = attacks.packets(action, n, "Physical");
    const facts: Fact[] = [];
    if (action === "charged") {
      packets.push(
        talentHit("First charged slash", "charged", "Physical", n.param8),
        talentHit("Second charged slash", "charged", "Physical", n.param9),
      );
      facts.push({ label: "Stamina cost", value: n.param10 });
    }
    if (action === "skill") {
      const multiplier = kit.has(4) && burst ? 1.5 : 1;
      packets.push(
        talentHit(
          "First Rainscreen strike",
          "skill",
          "Hydro",
          e.param1 * multiplier,
        ),
        talentHit(
          "Second Rainscreen strike",
          "skill",
          "Hydro",
          e.param2 * multiplier,
        ),
      );
      facts.push(
        { label: "Skill cooldown", value: e.param5, unit: "s" },
        { label: "Skill Rain Sword duration", value: e.param4, unit: "s" },
        { label: "Hydro particles on hit", value: 5 },
      );
    }
    if (action === "burst") {
      facts.push(
        { label: "Burst duration", value: duration, unit: "s" },
        { label: "Burst cooldown", value: q.param3, unit: "s" },
        { label: "Burst energy cost", value: q.param4 },
      );
    }
    if (
      action === "wave" &&
      burst &&
      (s.previousWaveAge < 0 || s.previousWaveAge >= 1)
    ) {
      const cycle = kit.has(6) ? [2, 3, 5] : [2, 3];
      const waveSize = cycle[s.waveNumber % cycle.length];
      for (let i = 1; i <= Math.min(waveSize, s.swordsHit); i++) {
        packets.push(
          talentHit("Sword Rain strike " + i, "burst", "Hydro", q.param1),
        );
      }
      facts.push(
        { label: "Swords in this wave", value: waveSize },
        {
          label: "C6 energy gained",
          value: waveSize === 5 && packets.length ? 3 : 0,
        },
        {
          label: "Hydro RES reduction applied by this wave",
          value: kit.has(2) && packets.length ? 15 : 0,
          unit: "%",
        },
      );
    }
    if (action === "shatter") {
      let broken = burst
        ? 0
        : screen && s.protectedHit
          ? Math.min(1, remaining)
          : 0;
      if (s.expires) {
        broken =
          s.burstAge === duration
            ? maxSwords
            : !burst && s.screenAge === e.param4
              ? remaining
              : 0;
      }
      facts.push(
        { label: "Swords triggering recovery", value: broken },
        {
          label: "Active character gross recovery",
          value: kit.talent("passive1").unlocked
            ? broken * 0.06 * s.hp * (1 + s.healingBonus / 100)
            : 0,
        },
      );
    }
    if (["skill", "burst", "protection"].includes(action)) {
      const reduction =
        e.param3 + Math.min(0.24, 0.2 * (s.hydroAtCast / 100 + a4));
      facts.push(
        { label: "Orbiting Rain Swords", value: swords },
        {
          label: "Active character damage reduction",
          value: swords ? 100 * reduction : 0,
          unit: "%",
        },
        {
          label: "Interruption resistance available",
          value: swords ? "Yes" : "No",
        },
      );
    }
    return { packets, buffs, facts };
  },
};

export default xingqiuCombat;
