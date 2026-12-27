import {
  aimedArrow,
  aimedFlight,
  countField,
  talentHit,
  type CombatAdapter,
} from "./characterCombatDefinition";

const yelanCombat: CombatAdapter = {
  stats: ["atk", "baseHp", "hp"],
  actions: {
    n1: { label: "Normal 1" },
    n2: { label: "Normal 2" },
    n3: { label: "Normal 3" },
    n4: { label: "Normal 4" },
    aimed: { label: "Uncharged aimed shot" },
    charged: { label: "Fully charged aimed shot" },
    barb: { label: "Breakthrough Barb" },
    collision: { label: "Plunge collision" },
    low: { label: "Low plunge" },
    high: { label: "High plunge" },
    skill: { label: "Lingering Lifeline detonation" },
    burst: { label: "Depth-Clarion Dice initial hit" },
    throw: { label: "Exquisite Throw from Normal Attack" },
    lifelineThrow: { label: "Exquisite Throw from Lifeline hit" },
  },
  fields: {
    flight: aimedFlight,
    weakPoint: countField("Arrow hits weak point (0 or 1)", 0, 1),
    elements: {
      label: "Distinct elements in party",
      initial: 1,
      min: 1,
      max: 4,
      step: 1,
    },
    marked: {
      label: "Enemies marked at Lifeline detonation",
      initial: 1,
      min: 0,
      step: 1,
    },
    dodged: countField("All marked enemies evade detonation (1 yes)", 0, 1),
    outOfCombat: {
      label: "Seconds continuously out of combat",
      initial: 0,
      min: 0,
    },
    breakthroughReset: {
      label: "Unspent Breakthrough reset (0 or 1)",
      initial: 0,
      min: 0,
      max: 1,
      step: 1,
    },
    onField: {
      label: "Yelan is on field (0 or 1)",
      initial: 1,
      min: 0,
      max: 1,
      step: 1,
    },
    burstAge: {
      label: "Exquisite Throw age in seconds (−1 for absent)",
      initial: -1,
      min: -1,
    },
    burstCastAge: {
      label: "Seconds since Burst cast (−1 for absent)",
      initial: -1,
      min: -1,
    },
    arrowsFired: {
      label: "Mastermind arrows already fired",
      initial: 0,
      min: 0,
      max: 5,
      step: 1,
    },
    lastThrow: {
      label: "Seconds since prior Normal Attack wave (−1 if unused)",
      initial: -1,
      min: -1,
    },
    c2Age: {
      label: "Seconds since prior C2 arrow (−1 if unused)",
      initial: -1,
      min: -1,
    },
    waveArrows: {
      label: "Projectiles that fired in the selected wave",
      initial: 3,
      min: 1,
      max: 3,
      step: 1,
    },
    hpStacks: {
      label: "C4 stacks gained in the current window",
      initial: 0,
      min: 0,
      step: 1,
    },
    hpBuffAge: {
      label: "Seconds since the most recent C4 stack (−1 for absent)",
      initial: -1,
      min: -1,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const breakthrough = s.outOfCombat >= 5 || s.breakthroughReset === 1;
    const burstAge = action === "burst" ? -1 : s.burstAge;
    const dice = burstAge >= 0 && burstAge < q.param3;
    const mastermind =
      kit.has(6) &&
      s.arrowsFired < 5 &&
      s.burstCastAge >= 0 &&
      s.burstCastAge < 20;
    const hpBonus = [0.06, 0.12, 0.18, 0.3][s.elements - 1];
    const hpStacks = Math.min(4, s.hpStacks);
    const ramp = dice ? Math.min(0.5, 0.01 + 0.035 * Math.floor(burstAge)) : 0;
    const buffs = [
      kit.buff("passive1", {
        id: "yelan-turn-control",
        target: "self",
        effect: () => ({ stats: { hpPct: hpBonus } }),
      }),
      kit.buff("passive2", {
        id: "yelan-adapt-with-ease",
        target: "active",
        duration: q.param3,
        events: dice ? [{ time: -burstAge }] : [],
        effect: ({ elapsed }) => ({
          modifiers: {
            extraBonus: Math.min(0.5, 0.01 + 0.035 * Math.floor(elapsed)),
          },
        }),
      }),
      kit.buff(4, {
        id: "yelan-bait-and-switch",
        target: "team",
        duration: 25,
        events: s.hpBuffAge >= 0 ? [{ time: -s.hpBuffAge }] : [],
        effect: () => ({ stats: { hpPct: 0.1 * hpStacks } }),
      }),
    ];
    const attacks = {
      n1: [talentHit("Arrow", "normal", "Physical", n.param1)],
      n2: [talentHit("Arrow", "normal", "Physical", n.param2)],
      n3: [talentHit("Arrow", "normal", "Physical", n.param3)],
      n4: [
        talentHit("First arrow", "normal", "Physical", n.param4),
        talentHit("Second arrow", "normal", "Physical", n.param4),
      ],
      aimed: [aimedArrow(s, "Arrow", "Physical", n.param5)],
      charged: [aimedArrow(s, "Torrential arrow", "Hydro", n.param6)],
      barb: breakthrough
        ? [talentHit("Breakthrough Barb", "charged", "Hydro", n.param7, "hp")]
        : [],
      collision: [
        talentHit("Plunge collision", "plunge", "Physical", n.param8),
      ],
      low: [talentHit("Low plunge", "plunge", "Physical", n.param9)],
      high: [talentHit("High plunge", "plunge", "Physical", n.param10)],
      skill:
        s.marked && !s.dodged
          ? [talentHit("Lifeline hit", "skill", "Hydro", e.param1, "hp")]
          : [],
      burst: [talentHit("Burst hit", "burst", "Hydro", q.param1, "hp")],
    };
    const packets = attacks[action as keyof typeof attacks] ?? [];
    if (mastermind && /^n[1-4]$/.test(action)) {
      packets.splice(
        0,
        packets.length,
        talentHit("Mastermind Barb", "charged", "Hydro", n.param7 * 1.56, "hp"),
      );
    }
    const normalTrigger =
      action === "throw" && (s.lastThrow === -1 || s.lastThrow >= 1);
    const lifelineTrigger =
      action === "lifelineThrow" && s.marked > 0 && !s.dodged;
    if (dice && (normalTrigger || lifelineTrigger)) {
      for (let i = 1; i <= s.waveArrows; i++) {
        packets.push(
          talentHit("Exquisite Throw " + i, "burst", "Hydro", q.param2, "hp"),
        );
      }
      if (kit.has(2) && (s.c2Age === -1 || s.c2Age >= 1.8)) {
        packets.push(talentHit("C2 water arrow", "burst", "Hydro", 0.14, "hp"));
      }
    }
    const facts: NonNullable<ReturnType<CombatAdapter["evaluate"]>["facts"]> = [
      { label: "Breakthrough ready", value: breakthrough ? "Yes" : "No" },
      {
        label: "Breakthrough charge time reduction",
        value: breakthrough ? 80 : 0,
        unit: "%",
      },
      {
        label: "DMG Bonus for active character",
        value: kit.talent("passive2").unlocked ? ramp * 100 : 0,
        unit: "%",
      },
      {
        label: "C4 Max HP bonus for party",
        value:
          kit.has(4) && s.hpBuffAge >= 0 && s.hpBuffAge < 25
            ? hpStacks * 10
            : 0,
        unit: "%",
      },
    ];
    if (action === "skill") {
      facts.push({ label: "Hydro particles", value: s.marked ? 4 : 0 });
      facts.push({ label: "Skill charges", value: kit.has(1) ? 2 : 1 });
      facts.push({ label: "Cooldown per charge", value: e.param4, unit: "s" });
      facts.push({ label: "Max hold duration", value: e.param3, unit: "s" });
      facts.push({
        label: "Chance to reset Breakthrough",
        value: (1 - (1 - e.param2) ** s.marked) * 100,
        unit: "%",
      });
      if (kit.has(4)) {
        const carry = s.hpBuffAge >= 0 && s.hpBuffAge < 25 ? hpStacks : 0;
        facts.push({
          label: "C4 stacks after this detonation",
          value: Math.min(4, carry + s.marked),
        });
      }
    }
    if (action === "burst") {
      facts.push({ label: "Burst duration", value: q.param3, unit: "s" });
      facts.push({ label: "Burst cooldown", value: q.param4, unit: "s" });
      facts.push({ label: "Burst energy cost", value: q.param5 });
    }
    return { packets, buffs, facts, onField: s.onField === 1 };
  },
};

export default yelanCombat;
