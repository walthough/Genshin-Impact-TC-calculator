import {
  aimedArrow,
  aimedFlight,
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(5, 9);

const dionaCombat: CombatAdapter = {
  stats: ["atk", "hp", "hpPercent", "healingBonus"],
  actions: {
    ...attacks.actions,
    aimed: { label: "Aimed shot" },
    full: { label: "Fully charged aimed shot" },
    press: { label: "Icy Paws tap" },
    hold: { label: "Icy Paws hold" },
    burst: { label: "Signature Mix cast" },
    tick: { label: "Signature Mix field tick" },
    end: { label: "Signature Mix ends" },
  },
  fields: {
    flight: aimedFlight,
    pawsHit: countField("Maximum paws landing on the enemy", 5, 5),
    shielded: countField(
      "Active character has an Icy Paws shield (0 or 1)",
      0,
      1,
    ),
    fieldAge: ageField("Age of Signature Mix field"),
    inField: countField(
      "Recipient and Diona are in the field for this preview (0 or 1)",
      1,
      1,
    ),
    fieldBuffAge: ageField("Age of recipient’s last C6 field buff refresh"),
    enemyEntryAge: ageField("Age of target’s last entry into the field"),
    weakPoint: countField("Aimed shot hits a weak point (0 or 1)", 0, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const field = s.fieldAge >= 0 && s.fieldAge < q.param7;
    const recipient = field && !!s.inField;
    const lastRefresh = recipient ? 0 : s.fieldBuffAge;
    const c6 = kit.has(6) && lastRefresh >= 0 && lastRefresh < 2;
    const incoming = c6 && s.hpPercent <= 50 ? 0.3 : 0;
    const paws = action === "press" || action === "hold";
    const count = paws ? Math.min(s.pawsHit, action === "hold" ? 5 : 2) : 0;
    const shielded = !!s.shielded || count > 0;
    const buffs = [
      kit.buff(2, {
        id: "diona-shaken",
        target: "self",
        kind: "skill",
        effect: () => ({ modifiers: { extraBonus: 0.15 } }),
      }),
      kit.buff(6, {
        id: "diona-closing-time",
        target: "active",
        duration: 2,
        events: lastRefresh >= 0 ? [{ time: -lastRefresh }] : [],
        when: ({ hp }) => hp > 0.5,
        effect: () => ({ stats: { em: 200 } }),
      }),
    ];
    const packets = attacks.packets(action, n, "Physical");
    const mobility = kit.talent("passive1").unlocked && shielded ? 10 : 0;
    const facts: Fact[] = [
      {
        label: "Shielded character movement speed bonus",
        value: mobility,
        unit: "%",
      },
      {
        label: "Shielded character stamina reduction",
        value: mobility,
        unit: "%",
      },
      {
        label: "Signature Mix incoming healing bonus",
        value: 100 * incoming,
        unit: "%",
      },
      {
        label: "Signature Mix Elemental Mastery bonus",
        value: c6 && s.hpPercent > 50 ? 200 : 0,
      },
      {
        label: "Target ATK reduction",
        value:
          kit.talent("passive2").unlocked &&
          s.enemyEntryAge >= 0 &&
          s.enemyEntryAge < 15
            ? 10
            : 0,
        unit: "%",
      },
    ];
    if (action === "aimed" || action === "full") {
      const full = action === "full";
      packets.push(
        aimedArrow(
          s,
          "Aimed shot",
          full ? "Cryo" : "Physical",
          full ? n.param8 : n.param7,
        ),
      );
      facts.push({
        label: "Aimed shot charge time reduction",
        value: kit.has(4) && recipient ? 60 : 0,
        unit: "%",
      });
    }
    if (paws) {
      for (let i = 1; i <= count; i++)
        packets.push(talentHit("Icy Paw " + i, "skill", "Cryo", e.param1));
      const hold = action === "hold";
      const strength = e.param2 * s.hp + e.param3;
      const capacity = count
        ? strength * (hold ? 1.75 : 1) * (kit.has(2) ? 1.15 : 1)
        : 0;
      facts.push(
        {
          label: "Shield capacity against other damage at cast",
          value: capacity,
        },
        {
          label: "Shield capacity against Cryo at cast",
          value: 2.5 * capacity,
        },
        { label: "Shield duration", value: e.param6 * count, unit: "s" },
        {
          label: "Nearby co-op character shield capacity against other damage",
          value: count && kit.has(2) ? capacity * 0.5 : 0,
        },
        {
          label: "Nearby co-op character shield duration",
          value: count && kit.has(2) ? 5 : 0,
          unit: "s",
        },
        {
          label: "Skill cooldown",
          value: hold ? e.param5 : e.param4,
          unit: "s",
        },
      );
    }
    if (action === "burst") {
      packets.push(
        talentHit("Signature Mix impact", "burst", "Cryo", q.param1),
      );
      facts.push(
        { label: "Field duration", value: q.param7, unit: "s" },
        { label: "Burst cooldown", value: q.param5, unit: "s" },
        { label: "Burst energy cost", value: q.param6 },
      );
    }
    if (action === "tick" && field) {
      packets.push(
        talentHit("Signature Mix field damage", "burst", "Cryo", q.param2),
      );
      facts.push({
        label: "Recipient healing per tick",
        value: recipient
          ? (q.param3 * s.hp + q.param4) * (1 + s.healingBonus / 100 + incoming)
          : 0,
      });
    }
    if (action === "end")
      facts.push({
        label: "Energy restored to Diona",
        value: kit.has(1) ? 15 : 0,
      });
    return { packets, buffs, facts };
  },
};

export default dionaCombat;
