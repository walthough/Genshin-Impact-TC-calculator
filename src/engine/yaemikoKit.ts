import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

import { revelationFields, stellarBolt } from "./electroRevelation";
const attacks = standardAttacks(3, 6);
export default {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Place Sesshou Sakura" },
    tick: { label: "Sesshou Sakura lightning" },
    burst: { label: "Tenko Kenshin" },
  },
  fields: {
    ...revelationFields,
    one: ageField("Nearby Sakura 1"),
    two: ageField("Nearby Sakura 2"),
    three: ageField("Nearby Sakura 3"),
    replace: countField("Placement overlaps an existing Sakura (0 or 1)", 0, 1),
    pending: countField("Unused enhancement from party Conduct (0 or 1)", 0, 1),
    last: ageField("Previous enhancement trigger before pending one"),
    conduct: ageField("Prior qualifying C1 trigger by Yae"),
    strike: ageField("Previous Sakura hit"),
    refund: ageField("Previous C4 Energy refund"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets = attacks.packets(action, n, "Electro");
    const upgrade = !!s.revelation;
    const duration = e.param5 + (upgrade ? 10 : 0);
    const before = [s.one, s.two, s.three].filter((x) =>
      within(x, duration),
    ).length;
    const place = action === "skill",
      cast = action === "burst";
    const count = place
      ? Math.min(3, before + 1 - Number(before > 0 && !!s.replace))
      : before;
    const level = count ? count + Number(kit.has(2)) : 0;
    const em = kit.has(2) && upgrade ? [0, 60, 90, 120, 200][level] : 0;
    const enhanced = upgrade && s.pending && !within(s.last, 2.5);
    const c1 = upgrade && kit.has(1) && within(s.conduct, 10);
    const tick = action === "tick" && count > 0;
    if (action === "charged") {
      packets.push(talentHit("Charged", "charged", "Electro", n.param4));
      facts.push({ label: "Stamina cost", value: n.param5 });
    }
    if (place) {
      facts.push(
        { label: "Skill charges", value: 3 },
        { label: "Charge recovery", value: e.param6, unit: "s" },
        { label: "Duration", value: duration, unit: "s" },
      );
      if (upgrade && before === 3 && kit.talent("passive1").unlocked)
        packets.push(
          s.field
            ? stellarBolt("Radiance", s, 0.5, c1 ? 0.5 : 0)
            : talentHit("Additional lightning", "proc", "Electro", 0.4),
        );
    }
    if (tick) {
      packets.push(
        talentHit(
          "Sesshou Sakura",
          "skill",
          "Electro",
          e["param" + level] + (enhanced ? 0.8 : 0),
        ),
      );
      if (enhanced && s.field)
        packets.push(stellarBolt("Stellar-Conduct", s, 2, c1 ? 0.5 : 0));
      facts.push(
        {
          label: "Energy restored",
          value: upgrade && kit.has(4) && !within(s.refund, 5) ? 8 : 0,
        },
        {
          label: "Team Electro bonus after lightning",
          value: kit.has(4) ? 20 : 0,
          unit: "%",
        },
      );
    }
    if (cast) {
      packets.push(talentHit("Tenko Kenshin", "burst", "Electro", q.param1));
      for (let i = 1; i <= before; i++)
        packets.push(
          talentHit("Tenko Thunderbolt " + i, "burst", "Electro", q.param2),
        );
      facts.push(
        { label: "Cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
        { label: "Energy restored", value: kit.has(1) ? 8 * before : 0 },
        {
          label: "Charge resets",
          value: kit.talent("passive1").unlocked ? before : 0,
        },
      );
    }
    facts.push(
      { label: "Sakura after action", value: cast && !upgrade ? 0 : count },
      { label: "Sakura level", value: level },
      { label: "Range bonus", value: kit.has(2) ? 60 : 0, unit: "%" },
      { label: "Yae and active character EM bonus", value: em },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive2", {
          id: "sakura",
          target: "self",
          kind: "skill",
          effect: () => ({ modifiers: { extraBonus: 0.0015 * (s.em + em) } }),
        }),
        kit.buff(1, {
          id: "offering",
          target: "team",
          element: "Electro",
          when: () => c1,
          effect: () => ({ modifiers: { extraBonus: 0.5 } }),
        }),
        kit.buff(2, {
          id: "fox",
          target: "team",
          when: (c) => c.actor === "yaemiko" || c.actor === c.active,
          effect: () => ({ stats: { em } }),
        }),
        kit.buff(4, {
          id: "channel",
          target: "team",
          element: "Electro",
          when: () => within(s.strike, 5),
          effect: () => ({ modifiers: { extraBonus: 0.2 } }),
        }),
        kit.buff(4, {
          id: "burst",
          target: "self",
          kind: "burst",
          when: () => upgrade,
          effect: () => ({ modifiers: { extraBonus: 1 } }),
        }),
        kit.buff(6, {
          id: "ignore",
          target: "self",
          kind: "skill",
          effect: () => ({ modifiers: { defIgnore: 0.6 } }),
        }),
        kit.buff(6, {
          id: "stellar",
          target: "self",
          kind: "proc",
          when: () => upgrade && !!s.field,
          effect: () => ({ stats: { critDamage: 2 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
