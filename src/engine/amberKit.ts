import {
  aimedArrow,
  aimedFlight,
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
  type Packet,
} from "./characterCombatDefinition";

const attacks = standardAttacks(5, 8);

const amberCombat: CombatAdapter = {
  stats: ["baseAtk", "atk", "hp"],
  actions: {
    ...attacks.actions,
    aimed: { label: "Aimed shot" },
    full: { label: "Fully charged aimed shot" },
    bunny: { label: "Baron Bunny explosion" },
    manual: { label: "Baron Bunny manual detonation" },
    burst: { label: "Fiery Rain" },
  },
  fields: {
    flight: aimedFlight,
    coopShooter: countField("Another C2+ Amber triggers Bunny", 0, 1),
    weakPoint: countField("Primary arrow hits a weak point (0 or 1)", 0, 1),
    secondArrow: countField("C1 arrow hits the target (0 or 1)", 0, 1),
    secondWeakPoint: countField("C1 arrow hits a weak point (0 or 1)", 0, 1),
    weakPointAge: ageField("Age of last weak point hit before this action"),
    bunnyAge: {
      label: "Time from Bunny deployment to explosion (s)",
      initial: 0,
      min: 0,
      max: 8,
    },
    wildfireAge: ageField("Age of last Fiery Rain cast"),
    waves: countField("Fiery Rain waves hitting this target", 1, 18),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const bunny = action === "bunny" || action === "manual";
    const wildfireAge = action === "burst" ? 0 : s.wildfireAge;
    const buffs = [
      kit.buff("passive1", {
        id: "amber-rain-crit",
        target: "self",
        kind: "burst",
        effect: () => ({ stats: { critRate: 0.1 } }),
      }),
      kit.buff("passive2", {
        id: "amber-precise-shot",
        target: "self",
        timing: "snapshot",
        duration: 10,
        events: s.weakPointAge >= 0 ? [{ time: -s.weakPointAge }] : [],
        effect: () => ({ stats: { atkPct: 0.15 } }),
      }),
      kit.buff(6, {
        id: "amber-wildfire",
        target: "team",
        timing: "snapshot",
        duration: 10,
        events: wildfireAge >= 0 ? [{ time: -wildfireAge }] : [],
        effect: () => ({ stats: { atkPct: 0.15 } }),
      }),
    ];
    if (action === "manual") {
      if (!kit.has(2) && !s.coopShooter)
        throw new RangeError("Manual detonation requires a C2 Amber shooter");
      buffs.push(
        kit.buff(2, {
          id: "amber-manual-detonation",
          target: "self",
          kind: "skill",
          effect: () => ({ modifiers: { extraBonus: 2 } }),
        }),
      );
    }

    const packets: Packet[] = [];
    const facts: Fact[] = [
      { label: "Party gliding stamina reduction", value: 20, unit: "%" },
      {
        label: "Wildfire party movement speed bonus",
        value: kit.has(6) && wildfireAge >= 0 && wildfireAge < 10 ? 15 : 0,
        unit: "%",
      },
    ];
    packets.push(...attacks.packets(action, n, "Physical"));
    if (action === "aimed" || action === "full") {
      const element = action === "aimed" ? "Physical" : "Pyro";
      const coefficient = action === "aimed" ? n.param6 : n.param7;
      packets.push(aimedArrow(s, "Primary arrow", element, coefficient));
      if (kit.has(1) && s.secondArrow) {
        packets.push(
          aimedArrow(
            s,
            "C1 arrow",
            element,
            coefficient * 0.2,
            s.secondWeakPoint,
          ),
        );
      }
    }
    if (bunny) {
      packets.push(
        talentHit("Baron Bunny explosion", "skill", "Pyro", e.param2),
      );
      facts.push(
        {
          label: "Baron Bunny HP from Max HP at deployment",
          value: e.param1 * s.hp,
        },
        { label: "Maximum taunt duration", value: 8, unit: "s" },
        { label: "Skill charges", value: kit.has(4) ? 2 : 1 },
        {
          label: "Recharge per charge",
          value: e.param4 * (kit.has(4) ? 0.8 : 1),
          unit: "s",
        },
        { label: "Pyro particles on hit", value: 4 },
      );
    }
    if (action === "burst") {
      for (let wave = 1; wave <= s.waves; wave++) {
        packets.push(
          talentHit("Fiery Rain wave " + wave, "burst", "Pyro", q.param1),
        );
      }
      facts.push(
        {
          label: "Burst area increase",
          value: kit.talent("passive1").unlocked ? 30 : 0,
          unit: "%",
        },
        { label: "Burst duration", value: q.param5, unit: "s" },
        { label: "Burst cooldown", value: q.param2, unit: "s" },
        { label: "Burst energy cost", value: q.param3 },
      );
    }
    return { packets, buffs, facts, castAge: bunny ? s.bunnyAge : undefined };
  },
};

export default amberCombat;
