import type { CombatAdapter } from "./characterCombatDefinition";

const barbaraCombat: CombatAdapter = {
  stats: ["atk", "hp", "healingBonus"],
  actions: {
    n1: { label: "Normal 1" },
    n2: { label: "Normal 2" },
    n3: { label: "Normal 3" },
    n4: { label: "Normal 4" },
    charged: { label: "Charged attack" },
    collision: { label: "Plunge collision" },
    low: { label: "Low plunge" },
    high: { label: "High plunge" },
    skill: { label: "Melody Loop cast" },
    tick: { label: "Melody Loop healing tick" },
    burst: { label: "Shining Miracle" },
    revive: { label: "Ally defeated while in party" },
  },
  fields: {
    loopAge: {
      label: "Melody Loop age in seconds (−1 for absent)",
      initial: -1,
      min: -1,
    },
    particles: {
      label: "Particles collected while the Loop was active",
      initial: 0,
      min: 0,
      step: 1,
    },
    targets: {
      label: "Enemies struck by the attack",
      initial: 1,
      min: 0,
      step: 1,
    },
    offField: {
      label: "Barbara is off field (0 or 1)",
      initial: 0,
      min: 0,
      max: 1,
      step: 1,
    },
    energyTicks: {
      label: "Completed ten-second energy intervals",
      initial: 0,
      min: 0,
      step: 1,
    },
    reviveAge: {
      label: "Seconds since prior revive (−1 if unused)",
      initial: -1,
      min: -1,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const duration =
      e.param6 +
      (kit.talent("passive2").unlocked ? Math.min(s.particles, 5) : 0);
    const age = action === "skill" ? 0 : s.loopAge;
    const active = age >= 0 && age < duration;
    const staminaReduction =
      active && kit.talent("passive1").unlocked ? 0.12 : 0;
    const healingMultiplier = 1 + s.healingBonus / 100;
    const facts: NonNullable<ReturnType<CombatAdapter["evaluate"]>["facts"]> = [
      { label: "Melody Loop duration", value: duration, unit: "s" },
      {
        label: "Stamina reduction for active character",
        value: staminaReduction * 100,
        unit: "%",
      },
      {
        label: "Passive energy restored",
        value: kit.has(1) ? s.energyTicks : 0,
      },
    ];
    const normal = /^n[1-4]$/.test(action);
    const charged = action === "charged";
    const packets: ReturnType<CombatAdapter["evaluate"]>["packets"] = [];
    if (normal || charged) {
      if (s.targets > 0)
        packets.push({
          label: charged ? "Charged hit" : "Normal hit",
          kind: charged ? "charged" : "normal",
          element: "Hydro",
          coefficient: charged ? n.param5 : n["param" + action[1]],
        });
      const healing =
        (e.param3 * s.hp + e.param4) * healingMultiplier * (charged ? 4 : 1);
      facts.push({
        label: "Healing per party member",
        value: active && s.targets > 0 ? healing : 0,
      });
      if (charged) {
        facts.push({
          label: "Stamina cost",
          value: n.param6 * (1 - staminaReduction),
        });
        facts.push({
          label: "Charged attack energy",
          value: kit.has(4) ? Math.min(s.targets, 5) : 0,
        });
      }
    } else if (
      action === "collision" ||
      action === "low" ||
      action === "high"
    ) {
      const ratios = { collision: n.param7, low: n.param8, high: n.param9 };
      packets.push({
        label: "Plunge",
        kind: "plunge",
        element: "Hydro",
        coefficient: ratios[action],
      });
    } else if (action === "skill") {
      packets.push({
        label: "Droplet hit",
        kind: "skill",
        element: "Hydro",
        coefficient: e.param5,
      });
      facts.push({
        label: "Skill cooldown",
        value: e.param7 * (kit.has(2) ? 0.85 : 1),
        unit: "s",
      });
    } else if (action === "burst") {
      facts.push({
        label: "Healing per party member",
        value: (q.param1 * s.hp + q.param2) * healingMultiplier,
      });
      facts.push({ label: "Burst cooldown", value: q.param3, unit: "s" });
      facts.push({ label: "Burst energy cost", value: q.param4 });
    } else if (action === "tick") {
      facts.push({
        label: "Healing for active character",
        value: active ? (e.param1 * s.hp + e.param2) * healingMultiplier : 0,
      });
    } else if (action === "revive") {
      const available =
        kit.has(6) &&
        s.offField === 1 &&
        (s.reviveAge === -1 || s.reviveAge >= 900);
      facts.push({
        label: "Ally revived with full HP",
        value: available ? "Yes" : "No",
      });
    }
    return {
      packets,
      facts,
      onField: s.offField === 0,
      buffs: [
        kit.buff(2, {
          id: "barbara-loop-hydro",
          target: "active",
          element: "Hydro",
          duration,
          events: active ? [{ time: -age }] : [],
          effect: () => ({ modifiers: { extraBonus: 0.15 } }),
        }),
      ],
    };
  },
};

export default barbaraCombat;
