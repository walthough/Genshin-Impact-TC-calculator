import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(4, 9);

const chongyunCombat: CombatAdapter = {
  stats: ["atk", "hpPercent"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged spin hit" },
    finisher: { label: "Charged spin finisher" },
    skill: { label: "Cast Layered Frost" },
    rimechaser: { label: "Rimechaser Blade at field expiry (A4)" },
    burst: { label: "Cloud-Parting Star" },
  },
  fields: {
    fieldAge: ageField("Age of a pre-existing Frost Field"),
    inField: countField("Character is in the Frost Field (0 or 1)", 1, 1),
    infusionAge: ageField("Age of last Cryo infusion update"),
    rimeAge: ageField("Age of last Rimechaser hit on this enemy"),
    iceBlades: countField("C1 blades hitting this enemy", 0, 3),
    burstBlades: countField("Burst blades hitting this enemy", 4, 4),
    targetHp: {
      label: "Enemy HP when hit (%)",
      initial: 100,
      min: 0,
      max: 100,
    },
    cryoAura: countField("Target is affected by Cryo when hit (0 or 1)", 0, 1),
    energyAge: ageField("Age of the last C4 energy gain"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const inField = !!s.inField && s.fieldAge >= 0 && s.fieldAge < e.param4;
    const infused = inField || (s.infusionAge >= 0 && s.infusionAge < e.param2);
    const element = infused ? "Cryo" : "Physical";
    const cooldownMultiplier = kit.has(2) && inField ? 0.85 : 1;
    const buffs = [
      kit.buff("passive2", {
        id: "chongyun-rimechaser",
        target: "team",
        element: "Cryo",
        duration: 8,
        events: s.rimeAge >= 0 ? [{ time: -s.rimeAge }] : [],
        effect: () => ({ modifiers: { resReduction: 0.1 } }),
      }),
      kit.buff(6, {
        id: "chongyun-four-blades",
        target: "self",
        kind: "burst",
        when: ({ hp }) => s.targetHp / 100 < hp,
        effect: () => ({ modifiers: { extraBonus: 0.15 } }),
      }),
    ];
    const packets = attacks.packets(action, n, element);
    const facts: Fact[] = [
      {
        label: "Normal Attack speed for eligible weapons inside the field",
        value: kit.talent("passive1").unlocked && inField ? 8 : 0,
        unit: "%",
      },
      {
        label: "Skill and Burst cooldown reduction inside the field",
        value: kit.has(2) && inField ? 15 : 0,
        unit: "%",
      },
    ];
    if (action === "spin" || action === "finisher") {
      packets.push(
        talentHit(
          "Charged spin",
          "charged",
          element,
          action === "spin" ? n.param5 : n.param6,
        ),
      );
      facts.push({ label: "Stamina consumption per second", value: n.param7 });
    }
    if (action === "n4" && kit.has(1)) {
      for (let i = 1; i <= s.iceBlades; i++)
        packets.push(talentHit("C1 ice blade " + i, "proc", "Cryo", 0.5));
    }
    if (action === "skill") {
      packets.push(talentHit("Layered Frost cast", "skill", "Cryo", e.param1));
      facts.push(
        { label: "Field duration", value: e.param4, unit: "s" },
        {
          label: "Infusion duration from last update",
          value: e.param2,
          unit: "s",
        },
        {
          label: "Skill cooldown",
          value: e.param3 * cooldownMultiplier,
          unit: "s",
        },
      );
    }
    if (action === "rimechaser" && kit.talent("passive2").unlocked) {
      packets.push(talentHit("Rimechaser blade", "skill", "Cryo", e.param1));
      facts.push({
        label: "Cryo RES reduction applied by this hit",
        value: 10,
        unit: "%",
      });
    }
    if (action === "burst") {
      for (let i = 1; i <= Math.min(s.burstBlades, kit.has(6) ? 4 : 3); i++) {
        packets.push(
          talentHit("Cloud-Parting Star blade " + i, "burst", "Cryo", q.param1),
        );
      }
      facts.push(
        {
          label: "Burst cooldown",
          value: q.param2 * cooldownMultiplier,
          unit: "s",
        },
        { label: "Burst energy cost", value: q.param3 },
      );
    }
    facts.push({
      label: "C4 energy gained on this action",
      value:
        kit.has(4) &&
        !!s.cryoAura &&
        packets.length > 0 &&
        (s.energyAge < 0 || s.energyAge >= 2)
          ? 1
          : 0,
    });
    return { packets, buffs, facts };
  },
};

export default chongyunCombat;
