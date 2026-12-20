import {
  absorbableElements,
  ageField,
  countField,
  elementField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2], [3, 4], [5]], 10);

const sayuCombat: CombatAdapter = {
  stats: ["atk", "em", "healingBonus"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged spin hit" },
    finisher: { label: "Charged spin finisher" },
    roll: { label: "Fuufuu Windwheel contact" },
    tapKick: { label: "Tap Whirlwind Kick" },
    holdKick: { label: "Hold Whirlwind Kick" },
    burst: { label: "Mujina Flurry activation" },
    daruma: { label: "Muji-Muji Daruma tick" },
    swirl: { label: "Sayu-owned Swirl or Stellar Swirl trigger" },
  },
  fields: {
    rollTime: {
      label: "Time spent in Windwheel before kick (s)",
      initial: 0,
      min: 0,
      max: 10,
    },
    absorbed: elementField("Windwheel absorbed element"),
    swirlElement: elementField("Swirl element for reaction damage"),
    stellar: countField("Stellar Swirl occurred instead (0 or 1)", 0, 1),
    burstAge: ageField("Age of Muji-Muji Daruma"),
    recipientHp: {
      label: "Lowest nearby active recipient HP (%)",
      initial: 100,
      min: 0,
      max: 100,
    },
    nearbyEnemy: countField(
      "There is an enemy in Daruma’s range (0 or 1)",
      1,
      1,
    ),
    onField: countField("Sayu is the active character (0 or 1)", 1, 1),
    a1Age: ageField("Age of last successful A1 Swirl heal"),
    c4Age: ageField("Age of last successful C4 Swirl energy gain"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const absorption = absorbableElements[s.absorbed - 1];
    const swirl =
      action === "swirl" && !s.stellar
        ? absorbableElements[s.swirlElement - 1]
        : undefined;
    const reaction = action === "swirl" && (swirl || !!s.stellar);
    const c2 =
      action === "tapKick"
        ? 0.033
        : action === "holdKick"
          ? Math.min(20, Math.floor(2 * s.rollTime)) * 0.033
          : 0;
    const healingMultiplier = 1 + s.healingBonus / 100;
    const em = kit.has(6) ? Math.min(2000, s.em) : 0;
    const buffs = [
      kit.buff(2, {
        id: "sayu-egress-prep",
        target: "self",
        kind: "skill",
        when: () => c2 > 0,
        effect: () => ({ modifiers: { extraBonus: c2 } }),
      }),
    ];
    const packets = attacks.packets(action, n, "Physical");
    const facts: Fact[] = [];
    if (action === "spin" || action === "finisher") {
      packets.push(
        talentHit(
          "Charged spin",
          "charged",
          "Physical",
          action === "spin" ? n.param6 : n.param7,
        ),
      );
      facts.push({ label: "Stamina consumption per second", value: n.param8 });
    }
    if (action === "roll" || action === "tapKick" || action === "holdKick") {
      const roll = action === "roll";
      packets.push(
        talentHit(
          roll ? "Windwheel contact" : "Whirlwind Kick",
          "skill",
          "Anemo",
          roll ? e.param1 : action === "tapKick" ? e.param3 : e.param4,
        ),
      );
      if (absorption && action !== "tapKick") {
        packets.push(
          talentHit(
            "Absorbed " + absorption + " hit",
            "skill",
            absorption,
            roll ? e.param2 : e.param5,
          ),
        );
      }
      if (!roll)
        facts.push({
          label: "Skill cooldown",
          value:
            action === "tapKick"
              ? e.param7
              : e.param7 + ((e.param8 - e.param7) * s.rollTime) / e.param6,
          unit: "s",
        });
    }
    if (action === "burst") {
      packets.push(
        talentHit("Mujina Flurry activation hit", "burst", "Anemo", q.param1),
      );
      facts.push(
        {
          label: "Activation healing per party member",
          value: (s.atk * q.param3 + q.param2) * healingMultiplier,
        },
        { label: "Daruma duration", value: q.param7, unit: "s" },
        { label: "Burst cooldown", value: q.param8, unit: "s" },
        { label: "Burst energy cost", value: q.param9 },
      );
    }
    if (action === "daruma" && s.burstAge >= 0 && s.burstAge < q.param7) {
      const heal = kit.has(1) || !s.nearbyEnemy || s.recipientHp <= 70;
      const attack = s.nearbyEnemy && (kit.has(1) || s.recipientHp > 70);
      if (attack)
        packets.push(
          talentHit("Daruma attack", "burst", "Anemo", q.param4 + 0.002 * em),
        );
      const amount = heal
        ? (s.atk * q.param6 + q.param5 + 3 * em) * healingMultiplier
        : 0;
      facts.push(
        { label: "Active recipient healing per tick", value: amount },
        {
          label: "A4 healing for each nearby additional character",
          value: kit.talent("passive2").unlocked ? 0.2 * amount : 0,
        },
      );
    }
    if (action === "swirl") {
      const active = reaction && s.onField;
      facts.push(
        {
          label: "A1 Swirl healing per party member",
          value:
            active &&
            kit.talent("passive1").unlocked &&
            (s.a1Age < 0 || s.a1Age >= 2)
              ? (300 + 1.2 * s.em) * healingMultiplier
              : 0,
        },
        {
          label: "C4 Energy gained from reaction",
          value:
            active && kit.has(4) && (s.c4Age < 0 || s.c4Age >= 2) ? 1.2 : 0,
        },
      );
    }
    return { packets, buffs, facts, swirl, onField: !!s.onField };
  },
};

export default sayuCombat;
