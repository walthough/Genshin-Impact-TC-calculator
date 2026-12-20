import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
  type Packet,
} from "./characterCombatDefinition";

const attacks = standardAttacks(5, 9);

const kaeyaCombat: CombatAdapter = {
  stats: ["atk", "hp", "hpPercent", "healingBonus"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    frostgnaw: { label: "Frostgnaw" },
    burst: { label: "Glacial Waltz cast" },
    icicle: { label: "Glacial Waltz icicle hit" },
    shield: { label: "Frozen Kiss HP threshold event (C4)" },
  },
  fields: {
    cryoAura: countField("Target is affected by Cryo (0 or 1)", 0, 1),
    skillTargets: countField("Opponents hit by Frostgnaw", 1),
    frozenTargets: countField("Eligible Frozen opponents hit by Frostgnaw"),
    burstAge: ageField("Age of Glacial Waltz"),
    burstDefeats: countField(
      "Opponents defeated while Glacial Waltz was active",
    ),
    previousHp: {
      label: "HP before threshold event (%)",
      initial: 100,
      min: 0,
      max: 100,
    },
    shieldCooldownAge: ageField("Time since previous Frozen Kiss activation"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const duration = Math.min(
      15,
      q.param3 + (kit.has(2) ? s.burstDefeats * 2.5 : 0),
    );
    const buffs = [
      kit.buff(1, {
        id: "kaeya-excellent-blood",
        target: "self",
        when: ({ kind }) =>
          !!s.cryoAura && (kind === "normal" || kind === "charged"),
        effect: () => ({ stats: { critRate: 0.15 } }),
      }),
    ];

    const packets: Packet[] = [];
    const facts: Fact[] = [
      { label: "Party sprint stamina reduction", value: 20, unit: "%" },
    ];
    packets.push(...attacks.packets(action, n, "Physical"));
    if (action === "charged") {
      packets.push(
        talentHit("First slash", "charged", "Physical", n.param6),
        talentHit("Second slash", "charged", "Physical", n.param7),
      );
      facts.push({ label: "Stamina cost", value: n.param8 });
    }
    if (action === "frostgnaw") {
      if (s.frozenTargets > s.skillTargets)
        throw new RangeError("Frozen opponents cannot exceed opponents hit");
      if (s.skillTargets)
        packets.push(talentHit("Frostgnaw hit", "skill", "Cryo", e.param1));
      facts.push(
        { label: "Skill cooldown", value: e.param2, unit: "s" },
        {
          label: "Kaeya total healing",
          value: kit.talent("passive1").unlocked
            ? s.skillTargets * 0.15 * s.atk * (1 + s.healingBonus / 100)
            : 0,
        },
        {
          label: "Additional Cryo particles",
          value: kit.talent("passive2").unlocked
            ? Math.min(2, s.frozenTargets)
            : 0,
        },
      );
    }
    if (action === "burst" || action === "icicle") {
      if (action === "icicle" && s.burstAge >= 0 && s.burstAge < duration) {
        packets.push(
          talentHit("Glacial Waltz icicle", "burst", "Cryo", q.param1),
        );
      }
      facts.push(
        { label: "Icicles created", value: kit.has(6) ? 4 : 3 },
        {
          label: "Burst duration",
          value: action === "burst" ? q.param3 : duration,
          unit: "s",
        },
        { label: "Burst cooldown", value: q.param2, unit: "s" },
        { label: "Burst energy cost", value: q.param4 },
        { label: "Energy restored at cast", value: kit.has(6) ? 15 : 0 },
      );
    }
    if (action === "shield") {
      const triggered =
        kit.has(4) &&
        s.previousHp >= 20 &&
        s.hpPercent > 0 &&
        s.hpPercent < 20 &&
        (s.shieldCooldownAge < 0 || s.shieldCooldownAge >= 60);
      facts.push(
        {
          label: "Shield capacity against other damage at activation",
          value: triggered ? 0.3 * s.hp : 0,
        },
        {
          label: "Shield capacity against Cryo at activation",
          value: triggered ? 0.75 * s.hp : 0,
        },
        { label: "Shield duration", value: triggered ? 20 : 0, unit: "s" },
      );
    }
    return { packets, buffs, facts };
  },
};

export default kaeyaCombat;
