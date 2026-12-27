import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(3, 6);
export default {
  stats: ["atk", "hp", "healingBonus"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Summon Bake-Kurage" },
    ripple: { label: "Bake-Kurage tick" },
    burst: { label: "Nereid’s Ascension" },
  },
  fields: {
    burstAge: ageField("Uninterrupted Garment"),
    jellyAge: ageField("Bake-Kurage since cast or refresh"),
    recipient: { label: "Recipient HP (%)", initial: 100, min: 0, max: 100 },
    highest: {
      label: "Highest party HP (%) before healing",
      initial: 100,
      min: 0,
      max: 100,
    },
    lastEnergy: ageField("Last C4 refund"),
    lastHeal: ageField("Previous qualifying C6 heal"),
    retained: countField(
      "Garment retained by immediate swap on jellyfish (0 or 1)",
      0,
      1,
    ),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets = attacks.packets(action, n, "Hydro");
    const hb = 0.25 + s.healingBonus / 100;
    const low = kit.has(2) && s.recipient <= 50;
    const robe = within(s.burstAge, q.param6);
    const jelly = within(s.jellyAge, e.param4);
    if (action === "charged") {
      packets.push(talentHit("Charged", "charged", "Hydro", n.param4));
      facts.push({ label: "Stamina cost", value: n.param5 });
    }
    const normal = packets[0]?.kind === "normal";
    if (robe && (normal || action === "charged")) {
      const song = kit.talent("passive2").unlocked ? 0.15 * hb : 0;
      packets[0].additionalScaling = [
        { stat: "hp", coefficient: (normal ? q.param4 : q.param5) + song },
      ];
      if (kit.has(1) && action === "n3")
        packets.push(talentHit("Swimming Fish", "proc", "Hydro", 0.3, "hp"));
      facts.push(
        {
          label: "Healing per party member",
          value: (s.hp * (q.param2 + (low ? 0.006 : 0)) + q.param3) * (1 + hb),
        },
        {
          label: "Energy restored",
          value: kit.has(4) && normal && !within(s.lastEnergy, 0.2) ? 0.8 : 0,
        },
        {
          label: "C6 duration after healing",
          value: !kit.has(6)
            ? 0
            : s.highest >= 80
              ? 4
              : within(s.lastHeal, 4)
                ? 4 - s.lastHeal
                : 0,
          unit: "s",
        },
      );
    }
    if (action === "skill")
      facts.push(
        { label: "Duration", value: e.param4, unit: "s" },
        { label: "Cooldown", value: e.param5, unit: "s" },
      );
    if (action === "ripple" && jelly) {
      packets.push({
        ...talentHit("Ripple", "skill", "Hydro", e.param3),
        additionalScaling:
          robe || s.retained ? [{ stat: "hp", coefficient: q.param9 }] : [],
      });
      facts.push({
        label: "Active healing",
        value: (s.hp * (e.param1 + (low ? 0.045 : 0)) + e.param2) * (1 + hb),
      });
    }
    if (action === "burst") {
      packets.push(
        talentHit("Nereid’s Ascension", "burst", "Hydro", q.param1, "hp"),
      );
      facts.push(
        {
          label: "Bake-Kurage remaining",
          value: jelly
            ? kit.talent("passive1").unlocked
              ? e.param4
              : e.param4 - s.jellyAge
            : 0,
          unit: "s",
        },
        { label: "Duration", value: q.param6, unit: "s" },
        { label: "Cooldown", value: q.param7, unit: "s" },
        { label: "Energy cost", value: q.param8 },
      );
    }
    facts.push(
      {
        label: "Interruption resistance after action",
        value: Number(robe || action === "burst"),
      },
      { label: "Healing bonus", value: 100 * hb, unit: "%" },
      {
        label: "Normal attack speed",
        value: kit.has(4) && (robe || action === "burst") ? 10 : 0,
        unit: "%",
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive4", {
          id: "flawless",
          target: "self",
          effect: () => ({ stats: { critRate: -1 } }),
        }),
        kit.buff(6, {
          id: "sango",
          target: "self",
          element: "Hydro",
          when: () => within(s.lastHeal, 4),
          effect: () => ({ modifiers: { extraBonus: 0.4 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
