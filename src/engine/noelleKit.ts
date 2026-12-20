import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
  type Packet,
} from "./characterCombatDefinition";

const attacks = standardAttacks(4, 9);

const noelleCombat: CombatAdapter = {
  stats: ["atk", "def", "healingBonus"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged spin hit" },
    finisher: { label: "Charged spin finisher" },
    shield: { label: "Cast Breastplate" },
    shatter: { label: "Breastplate breaks or expires (C4)" },
    burst: { label: "Cast Sweeping Time" },
    devotion: { label: "Devotion ally HP threshold event" },
  },
  fields: {
    burstAge: ageField("Age of Sweeping Time"),
    castDef: {
      label: "DEF at Burst cast (−1 to use current DEF)",
      initial: -1,
      min: -1,
    },
    burstDefeats: countField(
      "Opponents defeated while Sweeping Time was active",
    ),
    offFieldExpiry: countField(
      "Noelle was off field at first C6 Burst expiry (0 or 1)",
      0,
      1,
    ),
    shieldAge: ageField("Age of Breastplate"),
    shieldBroken: countField(
      "Breastplate already ended before this action (0 or 1)",
      0,
      1,
    ),
    cooldownHits: countField(
      "Eligible attacks counted for Breastplate cooldown",
    ),
    onField: countField("Noelle is on field (0 or 1)", 1, 1),
    allyHpBefore: {
      label: "Ally HP before threshold event (%)",
      initial: 100,
      min: 0,
      max: 100,
    },
    allyHp: {
      label: "Ally HP after threshold event (%)",
      initial: 100,
      min: 0,
      max: 100,
    },
    devotionAge: ageField("Time since previous Devotion activation"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const burstAge = action === "burst" ? 0 : s.burstAge;
    const extend =
      kit.has(6) && action !== "burst"
        ? s.offFieldExpiry
          ? 10
          : Math.min(10, s.burstDefeats)
        : 0;
    const duration = q.param4 + extend;
    const burst = burstAge >= 0 && burstAge < duration;
    const castDef = action === "burst" || s.castDef < 0 ? s.def : s.castDef;
    const conversionRate = q.param3 + (kit.has(6) ? 0.5 : 0);
    const buffs = [
      kit.buff("combat3", {
        id: "noelle-sweeping-time",
        target: "self",
        duration,
        events: burstAge >= 0 ? [{ time: -burstAge }] : [],
        effect: () => ({
          conversion: {
            from: "def",
            to: "atk",
            rate: conversionRate,
            capturedValue: castDef,
          },
        }),
      }),
      kit.buff(2, {
        id: "noelle-combat-maid",
        target: "self",
        kind: "charged",
        effect: () => ({ modifiers: { extraBonus: 0.15 } }),
      }),
    ];

    const packets: Packet[] = [];
    const facts: Fact[] = [];
    const element = burst ? "Geo" : "Physical";
    const standard = attacks.packets(action, n, element);
    const charged = action === "spin" || action === "finisher";
    const shield =
      action === "shield" ||
      (!s.shieldBroken && s.shieldAge >= 0 && s.shieldAge < e.param4);
    packets.push(...standard);
    if (charged) {
      packets.push(
        talentHit(
          "Charged attack",
          "charged",
          element,
          action === "spin" ? n.param5 : n.param6,
        ),
      );
      facts.push(
        {
          label: "Stamina consumption per second",
          value: n.param7 * (kit.has(2) ? 0.8 : 1),
        },
        { label: "Maximum spin duration", value: n.param8, unit: "s" },
      );
    }
    if (action === "shield") {
      packets.push(
        talentHit("Breastplate cast hit", "skill", "Geo", e.param6, "def"),
      );
      facts.push(
        {
          label: "Shield capacity against all damage at cast",
          value: 1.5 * (e.param1 * s.def + e.param7),
        },
        { label: "Shield duration", value: e.param4, unit: "s" },
      );
    }
    if (
      action === "shatter" &&
      kit.has(4) &&
      !s.shieldBroken &&
      s.shieldAge >= 0 &&
      s.shieldAge <= e.param4
    ) {
      packets.push(talentHit("Breastplate explosion", "skill", "Geo", 4));
    }
    if (action === "burst") {
      packets.push(
        talentHit("Activation hit", "burst", "Geo", q.param1),
        talentHit("Sweeping strike", "burst", "Geo", q.param2),
      );
      facts.push(
        { label: "Burst cooldown", value: q.param5, unit: "s" },
        { label: "Burst energy cost", value: q.param6 },
      );
    }
    if (action === "devotion") {
      const triggered =
        kit.talent("passive1").unlocked &&
        !s.onField &&
        s.allyHpBefore >= 30 &&
        s.allyHp > 0 &&
        s.allyHp < 30 &&
        (s.devotionAge < 0 || s.devotionAge >= 60);
      facts.push(
        {
          label: "Devotion shield capacity at activation",
          value: triggered ? 6 * s.def : 0,
        },
        { label: "Devotion duration", value: triggered ? 20 : 0, unit: "s" },
      );
      return { packets, facts, buffs };
    }
    const heals =
      shield &&
      (action === "shield" ||
        charged ||
        standard[0]?.kind === "normal" ||
        action === "burst");
    if (heals) {
      facts.push(
        {
          label: "Healing per proc per party member",
          value: (e.param2 * s.def + e.param8) * (1 + s.healingBonus / 100),
        },
        {
          label: "Healing chance per eligible hit",
          value: 100 * (kit.has(1) && burst ? 1 : e.param3),
          unit: "%",
        },
      );
    }
    const cooldownProgress = kit.talent("passive2").unlocked
      ? Math.floor(s.cooldownHits / 4)
      : 0;
    const cooldown =
      action === "shield"
        ? e.param5
        : s.shieldAge < 0
          ? 0
          : Math.max(0, e.param5 - s.shieldAge - cooldownProgress);
    facts.push(
      { label: "Breastplate cooldown remaining", value: cooldown, unit: "s" },
      { label: "Sweeping Time duration", value: duration, unit: "s" },
      {
        label: "Current Sweeping Time ATK bonus",
        value: burst ? castDef * conversionRate : 0,
      },
    );
    return { packets, buffs, facts, onField: !!s.onField };
  },
};

export default noelleCombat;
