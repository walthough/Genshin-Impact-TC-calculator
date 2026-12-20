import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2], [3, 4], [5, 6], [7]], 10);

const yunJinCombat: CombatAdapter = {
  stats: ["atk", "baseDef", "def", "hp"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Opening Flourish" },
    burst: { label: "Cliffbreaker’s Banner" },
  },
  fields: {
    chargeLevel: countField("Skill charge level (0, 1, or 2)", 0, 2),
    perfect: countField("Precise Opening Flourish counter (0 or 1)", 0, 1),
    burstAge: ageField("Age of Flying Cloud Flag Formation"),
    triggerCount: countField(
      "Normal hits counted against this recipient’s quota",
    ),
    crystallizeAge: ageField(
      "Age of Yun Jin’s last qualifying Crystallize event",
    ),
    elementCount: {
      label: "Distinct elements in the party",
      initial: 4,
      min: 1,
      max: 4,
      step: 1,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const burstAge = action === "burst" ? 0 : s.burstAge;
    const used = action === "burst" ? 0 : s.triggerCount;
    const remaining =
      burstAge >= 0 && burstAge < q.param3 ? Math.max(0, q.param6 - used) : 0;
    const defBonus =
      kit.has(4) && s.crystallizeAge >= 0 && s.crystallizeAge < 12 ? 0.2 : 0;
    const diversity = kit.talent("passive2").unlocked
      ? [0.025, 0.05, 0.075, 0.115][s.elementCount - 1]
      : 0;
    const flat = (q.param2 + diversity) * (s.def + s.baseDef * defBonus);
    const events = burstAge >= 0 ? [{ time: -burstAge }] : [];
    const buffs = [
      kit.buff("combat3", {
        id: "yun-jin-flag-formation",
        target: "team",
        kind: "normal",
        duration: q.param3,
        events,
        when: ({ kindIndex = 0 }) => kindIndex < Math.max(0, q.param6 - used),
        effect: () => ({ modifiers: { flatBonus: flat } }),
      }),
      kit.buff(2, {
        id: "yun-jin-myriad-mise-en-scene",
        target: "team",
        kind: "normal",
        duration: 12,
        events,
        effect: () => ({ modifiers: { extraBonus: 0.15 } }),
      }),
      kit.buff(4, {
        id: "yun-jin-flower-and-fighter",
        target: "self",
        when: () => defBonus > 0,
        effect: () => ({ stats: { defPct: defBonus } }),
      }),
    ];
    const packets = attacks.packets(action, n, "Physical");
    const facts: Fact[] = [
      { label: "Flying Cloud remaining uses per recipient", value: remaining },
      {
        label: "Flying Cloud additive damage per eligible normal hit",
        value: remaining ? flat : 0,
      },
      {
        label: "Recipient C6 Normal Attack Speed bonus",
        value: kit.has(6) && remaining ? 12 : 0,
        unit: "%",
      },
    ];
    if (action === "charged") {
      packets.push(
        talentHit("Charged thrust", "charged", "Physical", n.param8),
      );
      facts.push({ label: "Stamina cost", value: n.param9 });
    }
    if (action === "skill") {
      const level =
        s.perfect && kit.talent("passive1").unlocked ? 2 : s.chargeLevel;
      packets.push(
        talentHit(
          "Opening Flourish",
          "skill",
          "Geo",
          e["param" + (3 + level)],
          "def",
        ),
      );
      facts.push(
        { label: "Opening Flourish charge level", value: level },
        {
          label: "Hold shield capacity against all damage",
          value: 1.5 * (e.param1 * s.hp + e.param2),
        },
        {
          label: "Skill cooldown",
          value: e.param6 * (kit.has(1) ? 0.82 : 1),
          unit: "s",
        },
      );
    }
    if (action === "burst") {
      packets.push(
        talentHit("Cliffbreaker’s Banner impact", "burst", "Geo", q.param1),
      );
      facts.push(
        { label: "Burst cooldown", value: q.param4, unit: "s" },
        { label: "Burst energy cost", value: q.param5 },
      );
    }
    return { packets, buffs, facts };
  },
};

export default yunJinCombat;
