import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(4, 9);
export default {
  stats: ["atk"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged spin" },
    finish: { label: "Charged finisher" },
    tap: { label: "Claw and Thunder press" },
    hold: { label: "Claw and Thunder hold" },
    burst: { label: "Lightning Fang" },
    swap: { label: "Leave field" },
  },
  fields: {
    homework: countField("Witch’s Homework completed (0 or 1)", 0, 1),
    hexerei: countField("Two Hexerei including awakened Razor (0 or 1)", 0, 1),
    burstAge: ageField("Uninterrupted Lightning Fang"),
    refund: {
      label: "Observed swap Energy (−1 for linear estimate)",
      initial: -1,
      min: -1,
      max: 10,
    },
    sigils: countField("Previous Electro Sigils", 0, 3),
    age: { label: "Sigil age (s)", initial: 0, min: 0 },
    energy: {
      label: "Energy after action (%)",
      initial: 100,
      min: 0,
      max: 100,
    },
    enemyHp: { label: "Target HP (%)", initial: 100, min: 0, max: 100 },
    pickup: ageField("Orb or particle pickup"),
    bite: ageField("Prior press hit"),
    lightning: ageField("C6 lightning used"),
    consumed: ageField("Most recent Sigil consumption"),
    overflow: ageField("Last Secret Rite strike"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets = attacks.packets(action, n, "Physical");
    const cast = action === "burst",
      tap = action === "tap",
      hold = action === "hold";
    const awakened = !!(s.homework || s.hexerei);
    const wolf = cast || within(s.burstAge, q.param5);
    const a1 = kit.talent("passive1").unlocked;
    const normal = packets[0]?.kind === "normal";
    const strike = kit.has(6) && normal && !within(s.lightning, 10);
    const prev = s.age < e.param5 ? s.sigils : 0;
    const used = hold || cast ? prev : 0;
    const gained =
      tap || (strike && !wolf) ? (kit.has(6) && awakened ? 3 : 1) : 0;
    const overflow =
      wolf && s.hexerei && prev + gained > 3 && !within(s.overflow, 1);
    const sigils = Math.min(3, prev + gained - used);
    if (normal && wolf)
      packets.push(
        talentHit(
          "Wolf Within",
          "burst",
          "Electro",
          packets[0].coefficient * q.param2 + (awakened ? 0.7 : 0),
        ),
      );
    if (strike) packets.push(talentHit("Lupus Fulguris", "proc", "Electro", 1));
    if (action === "spin" || action === "finish") {
      if (wolf)
        facts.push({
          label: "Charged attack",
          value: "Disabled during Lightning Fang",
        });
      else {
        packets.push(
          talentHit(
            "Charged",
            "charged",
            "Physical",
            action === "spin" ? n.param5 : n.param6,
          ),
        );
        facts.push(
          { label: "Stamina per second", value: n.param7 },
          { label: "Maximum duration", value: n.param8, unit: "s" },
        );
      }
    }
    if (tap || hold) {
      packets.push(
        talentHit(
          "Claw and Thunder",
          "skill",
          "Electro",
          tap ? e.param1 : e.param2,
        ),
      );
      facts.push(
        {
          label: "Cooldown",
          value: (tap ? e.param6 : e.param7) * (a1 ? 0.82 : 1),
          unit: "s",
        },
        { label: "Particle generation", value: wolf ? "Disabled" : "Enabled" },
      );
      if (overflow)
        packets.push(talentHit("Secret Rite", "proc", "Electro", 1.5));
    }
    if (cast) {
      packets.push(talentHit("Lightning Fang", "burst", "Electro", q.param1));
      facts.push(
        { label: "Skill reset", value: Number(a1) },
        { label: "Duration", value: q.param5, unit: "s" },
        { label: "Cooldown", value: q.param6, unit: "s" },
        { label: "Energy cost", value: q.param7 },
      );
    }
    if (wolf && action !== "swap")
      facts.push(
        { label: "Normal attack speed", value: q.param3 * 100, unit: "%" },
        { label: "Electro RES bonus", value: q.param4 * 100, unit: "%" },
        { label: "Electro-Charged damage", value: "Immune" },
      );
    let refund = 0;
    if (action === "swap" && wolf) {
      const estimated = s.refund === -1;
      if (!estimated && s.refund < 0)
        throw new RangeError("Enter 0 to 10 Energy or −1 to estimate");
      refund = estimated ? 10 * (1 - s.burstAge / q.param5) : s.refund;
      facts.push({
        label: "Swap refund",
        value: estimated ? "Linear estimate" : "Entered value",
      });
    }
    facts.push(
      {
        label: "Interruption resistance after action",
        value: Number(wolf && action !== "swap"),
      },
      { label: "Sigils after action", value: sigils },
      {
        label: "Energy returned",
        value: refund + used * e.param4 + (overflow ? 7 : 0),
      },
      {
        label: "ER bonus",
        value:
          100 * sigils * e.param3 +
          (kit.talent("passive2").unlocked && s.energy < 50 ? 30 : 0),
        unit: "%",
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff(1, {
          id: "instinct",
          target: "self",
          when: () => within(s.pickup, 8),
          effect: () => ({ modifiers: { extraBonus: 0.1 } }),
        }),
        kit.buff(2, {
          id: "suppression",
          target: "self",
          when: () => s.enemyHp < 30,
          effect: () => ({ stats: { critRate: 0.1 } }),
        }),
        kit.buff(4, {
          id: "bite",
          target: "team",
          when: (c) => within(s.bite, 7) || (tap && c.kind === "proc"),
          effect: () => ({ modifiers: { defReduction: 0.15 } }),
        }),
        kit.buff(6, {
          id: "lupus",
          target: "self",
          when: () => awakened && within(s.consumed, 15),
          effect: () => ({ stats: { critRate: 0.1, critDamage: 0.5 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
