import {
  aimedArrow,
  aimedFlight,
  countField,
  talentHit,
  type CombatAdapter,
} from "./characterCombatDefinition";

const aloyCombat: CombatAdapter = {
  stats: ["baseAtk", "atk"],
  actions: {
    n1: { label: "Normal 1" },
    n2: { label: "Normal 2" },
    n3: { label: "Normal 3" },
    n4: { label: "Normal 4" },
    aimed: { label: "Uncharged aimed shot" },
    charged: { label: "Fully charged aimed shot" },
    collision: { label: "Plunge collision" },
    low: { label: "Low plunge" },
    high: { label: "High plunge" },
    bomb: { label: "Freeze Bomb" },
    bomblet: { label: "Chillwater Bomblet" },
    burst: { label: "Prophecies of Dawn" },
  },
  fields: {
    flight: aimedFlight,
    weakPoint: countField("Arrow hits weak point (0 or 1)", 0, 1),
    coil: {
      label: "Coil stacks after eligible hits",
      initial: 0,
      min: 0,
      max: 3,
      step: 1,
    },
    coilAge: {
      label: "Seconds since last Coil gain (−1 for absent)",
      initial: -1,
      min: -1,
    },
    rushingAge: {
      label: "Rushing Ice age in seconds (−1 for absent)",
      initial: -1,
      min: -1,
    },
    outOfCombat: {
      label: "Seconds continuously out of combat",
      initial: 0,
      min: 0,
    },
    enemyHitAge: {
      label: "Seconds since target was hit by Frozen Wilds (−1 for absent)",
      initial: -1,
      min: -1,
    },
    skillCastAge: {
      label: "Seconds since this Freeze Bomb was cast",
      initial: 0,
      min: 0,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const rushing = s.rushingAge >= 0 && s.rushingAge < e.param9;
    const stacks = rushing || s.outOfCombat >= 30 ? 0 : s.coil;
    const normalBonus = rushing
      ? e.param8
      : stacks > 0
        ? e["param" + (4 + stacks)]
        : 0;
    const coilAge = s.coilAge >= 0 ? s.coilAge : s.rushingAge;
    const combatOverride = {
      duration: 10,
      events: coilAge >= 0 ? [{ time: -coilAge }] : [],
      timing: "snapshot" as const,
    };
    const buffs = [
      kit.buff("combat2", {
        id: "aloy-coil-normal",
        target: "self",
        kind: "normal",
        effect: () => ({ modifiers: { extraBonus: normalBonus } }),
      }),
      kit.buff("passive1", {
        ...combatOverride,
        id: "aloy-combat-override-self",
        target: "self",
        effect: () => ({ stats: { atkPct: 0.16 } }),
      }),
      kit.buff("passive1", {
        ...combatOverride,
        id: "aloy-combat-override-allies",
        target: "allies",
        effect: () => ({ stats: { atkPct: 0.08 } }),
      }),
      kit.buff("passive2", {
        id: "aloy-strong-strike",
        target: "self",
        element: "Cryo",
        timing: "snapshot",
        duration: e.param9,
        events: s.rushingAge >= 0 ? [{ time: -s.rushingAge }] : [],
        effect: ({ elapsed }) => ({
          modifiers: { extraBonus: 0.035 * Math.floor(elapsed) },
        }),
      }),
    ];
    const normalElement = rushing ? "Cryo" : "Physical";
    const attacks = {
      n1: [
        talentHit("First arrow", "normal", normalElement, n.param1),
        talentHit("Second arrow", "normal", normalElement, n.param2),
      ],
      n2: [talentHit("Arrow", "normal", normalElement, n.param3)],
      n3: [talentHit("Arrow", "normal", normalElement, n.param4)],
      n4: [talentHit("Arrow", "normal", normalElement, n.param5)],
      aimed: [aimedArrow(s, "Arrow", "Physical", n.param6)],
      charged: [aimedArrow(s, "Frost arrow", "Cryo", n.param7)],
      collision: [
        talentHit("Plunge collision", "plunge", "Physical", n.param8),
      ],
      low: [talentHit("Low plunge", "plunge", "Physical", n.param9)],
      high: [talentHit("High plunge", "plunge", "Physical", n.param10)],
      bomb: [talentHit("Freeze Bomb", "skill", "Cryo", e.param1)],
      bomblet: [talentHit("Chillwater Bomblet", "skill", "Cryo", e.param2)],
      burst: [talentHit("Power Cell", "burst", "Cryo", q.param1)],
    };
    const facts: NonNullable<ReturnType<CombatAdapter["evaluate"]>["facts"]> = [
      { label: "Coil stacks", value: stacks },
      { label: "Rushing Ice", value: rushing ? "Active" : "Inactive" },
      {
        label: "Enemy ATK decrease",
        value:
          s.enemyHitAge >= 0 && s.enemyHitAge < e.param4 ? e.param3 * 100 : 0,
        unit: "%",
      },
    ];
    if (action === "bomb" || action === "bomblet") {
      facts.push({ label: "Skill cooldown", value: e.param10, unit: "s" });
      facts.push({
        label: "Minimum interval between Coil gains",
        value: 0.1,
        unit: "s",
      });
    }
    if (action === "burst") {
      facts.push({ label: "Burst cooldown", value: q.param2, unit: "s" });
      facts.push({ label: "Burst energy cost", value: q.param3 });
    }
    return {
      packets: attacks[action as keyof typeof attacks],
      buffs,
      facts,
      castAge:
        action === "bomb" || action === "bomblet" ? s.skillCastAge : undefined,
    };
  },
};

export default aloyCombat;
