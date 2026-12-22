import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
  type Packet,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2], [3], [4], [5, 5, 5, 5], [6]], 9);
export default {
  stats: ["atk", "hp", "healingBonus"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged thrust" },
    press: { label: "Place Stone Stele" },
    hold: { label: "Hold Dominus Lapidis" },
    pulse: { label: "One resonance hit" },
    burst: { label: "Planet Befall" },
    damage: { label: "Jade Shield takes damage" },
  },
  fields: {
    steles: countField("Existing Stone Steles", 0, 2),
    shieldAge: ageField("Age of intact Jade Shield before action"),
    near: countField("Target within shield aura (0 or 1)", 1, 1),
    linger: countField(
      "Prior Jade Shield shred still lingering on target (1 yes)",
      0,
      1,
    ),
    particle: ageField(
      "Last eligible Skill particle roll, including failed rolls",
    ),
    fortify: countField("Prior hits on this Jade Shield", 0, 5),
    incoming: { label: "Incoming damage absorbed", initial: 0, min: 0 },
    recipient: {
      label: "Shielded ally Max HP (0 uses Zhongli)",
      initial: 0,
      min: 0,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets: Packet[] = attacks.packets(action, n, "Physical");
    const cap = kit.has(1) ? 2 : 1;
    if (s.steles > cap) throw RangeError("Second Stone Stele requires C1");
    const shield = s.shieldAge >= 0 && s.shieldAge < e.param7;
    const fresh = action === "hold" || (action === "burst" && kit.has(2));
    const reduced =
      !!s.linger ||
      (!!s.near && (shield || (action === "burst" && kit.has(2))));
    const stacks = shield && kit.talent("passive1").unlocked ? s.fortify : 0;
    const capacity = 1.5 * (e.param5 + e.param6 * s.hp);
    facts.push(
      { label: "Stone Stele limit", value: cap },
      { label: "Shield Strength before hit", value: 5 * stacks, unit: "%" },
    );
    if (fresh)
      facts.push(
        {
          label: "New Jade Shield absorption before Shield Strength",
          value: capacity,
        },
        { label: "Shield duration", value: e.param7, unit: "s" },
      );
    if (action === "charged") {
      packets.push(
        talentHit("Charged thrust", "charged", "Physical", n.param7),
      );
      facts.push({ label: "Stamina cost", value: n.param8 });
    }
    if (action === "press" || action === "hold") {
      if (action === "press" || s.steles < cap)
        packets.push(talentHit("Stone Stele", "skill", "Geo", e.param1));
      if (action === "hold")
        packets.push(talentHit("Hold shockwave", "skill", "Geo", e.param4));
      facts.push({
        label: "Skill cooldown",
        value: action === "hold" ? e.param8 : e.param3,
        unit: "s",
      });
    }
    if (action === "pulse" && s.steles)
      packets.push(talentHit("Resonance", "skill", "Geo", e.param2));
    if (packets.some((p) => p.kind === "skill"))
      facts.push({
        label: "Chance of one Geo particle",
        value: within(s.particle, 1.5) ? 0 : 50,
        unit: "%",
      });
    if (action === "burst") {
      packets.push(talentHit("Meteor", "burst", "Geo", q.param1));
      facts.push(
        {
          label: "Petrification",
          value: q.param2 + (kit.has(4) ? 2 : 0),
          unit: "s",
        },
        { label: "Additional AoE", value: kit.has(4) ? 20 : 0, unit: "%" },
        { label: "Energy cost", value: q.param4 },
        { label: "Burst cooldown", value: q.param3, unit: "s" },
      );
    }
    if (action === "damage") {
      facts.push(
        {
          label: "Shield Strength after surviving hit",
          value:
            shield && s.incoming && kit.talent("passive1").unlocked
              ? Math.min(25, 5 * (stacks + 1))
              : 5 * stacks,
          unit: "%",
        },
        {
          label: "C6 healing",
          value:
            shield && kit.has(6)
              ? Math.min(
                  0.4 * s.incoming * (1 + s.healingBonus / 100),
                  0.08 * (s.recipient || s.hp),
                )
              : 0,
        },
      );
    }
    if (kit.talent("passive2").unlocked)
      for (const p of packets)
        p.additionalScaling = [
          {
            stat: "hp",
            coefficient:
              p.kind === "burst" ? 0.33 : p.kind === "skill" ? 0.019 : 0.0139,
          },
        ];
    return {
      packets,
      facts,
      buffs: [
        kit.buff("combat2", {
          id: "jade-shield",
          target: "team",
          when: () => reduced,
          effect: () => ({ modifiers: { resReduction: 0.2 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
