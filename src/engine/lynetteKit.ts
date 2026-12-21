import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks([[1], [2], [3, 4], [5]], 9);
export default {
  stats: ["baseAtk", "atk", "hp", "hpPercent", "healingBonus"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    press: { label: "Press Thrust" },
    hold: { label: "Hold Thrust" },
    burst: { label: "Magic Trick cast" },
    box: { label: "Box pulse" },
    shot: { label: "Vivid Shot volley" },
  },
  fields: {
    blade: ageField("Prior Surging Blade"),
    thrust: ageField("Previous Enigma Thrust"),
    mark: countField("Hold target has Shadowsign", 1, 1),
    hit: countField("Thrust connects", 1, 1),
    burstAge: ageField("Magic Trick cast"),
    types: {
      label: "Distinct party elements",
      initial: 1,
      min: 1,
      max: 4,
      step: 1,
    },
    absorbed: countField(
      "Conversion (0 none, 1 Hydro, 2 Pyro, 3 Cryo, 4 Electro)",
      0,
      4,
    ),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const skill = action === "press" || action === "hold",
      burst = action === "burst",
      box = action === "box",
      shot = action === "shot";
    const infused = kit.has(6) && (skill || within(s.thrust, 6));
    const element = infused ? "Anemo" : "Physical";
    const packets = attacks.packets(action, n, element),
      facts: Fact[] = [];
    const live = !burst && within(s.burstAge, q.param4);
    const absorbed = ([undefined, "Hydro", "Pyro", "Cryo", "Electro"] as const)[
      s.absorbed
    ];
    const atk =
      kit.talent("passive1").unlocked && (burst || within(s.burstAge, 10))
        ? 0.04 * (1 + s.types)
        : 0;
    if (action === "charged") {
      packets.push(
        talentHit("Slash 1", "charged", element, n.param6),
        talentHit("Slash 2", "charged", element, n.param7),
      );
      facts.push({ label: "Stamina cost", value: n.param8 });
    }
    if (skill) {
      if (s.hit)
        packets.push(talentHit("Enigma Thrust", "skill", "Anemo", e.param1));
      if (!within(s.blade, e.param8))
        packets.push(talentHit("Surging Blade", "skill", "Anemo", e.param3));
      facts.push(
        { label: "Charge cooldown", value: e.param7, unit: "s" },
        { label: "Maximum charges", value: kit.has(4) ? 2 : 1 },
        {
          label: "Vortex created",
          value: Number(kit.has(1) && action === "hold" && s.hit && s.mark),
        },
      );
      if (action === "hold")
        facts.push({ label: "Maximum Hold", value: e.param9, unit: "s" });
      if (s.hit) {
        const heal = s.hp * e.param4 * (1 + s.healingBonus / 100);
        let hp = Math.min(s.hp, (s.hp * s.hpPercent) / 100 + heal);
        facts.push({ label: "Gross healing", value: heal });
        for (let i = 1; i <= 4; i++) {
          facts.push({ label: "HP loss " + i, value: hp * e.param6 });
          hp *= 1 - e.param6;
        }
        facts.push({ label: "HP after drain", value: hp });
      }
    }
    if (burst) {
      packets.push(talentHit("Magic Trick", "burst", "Anemo", q.param1));
      facts.push(
        { label: "Box duration", value: q.param4, unit: "s" },
        { label: "Cooldown", value: q.param5, unit: "s" },
        { label: "Energy cost", value: q.param6 },
      );
    }
    if (box && live)
      packets.push(talentHit("Bogglecat Box", "burst", "Anemo", q.param2));
    if (shot && live && absorbed)
      for (let i = 1; i <= (kit.has(2) ? 2 : 1); i++)
        packets.push(talentHit("Vivid Shot " + i, "burst", absorbed, q.param3));
    facts.push(
      { label: "Team ATK bonus", value: atk * 100, unit: "%" },
      { label: "Anemo infusion", value: Number(infused) },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "synergy",
          target: "team",
          effect: () => ({ stats: { atkPct: atk } }),
        }),
        kit.buff("passive2", {
          id: "props",
          target: "self",
          when: (c) => live && !!absorbed && c.kind === "burst",
          effect: () => ({ modifiers: { extraBonus: 0.15 } }),
        }),
        kit.buff(6, {
          id: "watchful",
          target: "self",
          when: (c) => infused && c.element === "Anemo",
          effect: () => ({ modifiers: { extraBonus: 0.2 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
