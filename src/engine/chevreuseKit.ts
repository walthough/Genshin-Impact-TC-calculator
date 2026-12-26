import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = physicalAttacks([[1], [2], [3, 4], [5]], 8, [6]);
export default {
  stats: ["baseAtk", "atk", "hp", "healingBonus"],
  actions: {
    ...attacks.actions,
    press: { label: "Press shot" },
    hold: { label: "Aimed shot" },
    heal: { label: "Active healing tick" },
    end: { label: "C6 party heal only" },
    final: { label: "Active recipient at 12s (both heals at C6)" },
    burst: { label: "Grenade and connected shells" },
    overload: { label: "Party triggers Overloaded" },
  },
  fields: {
    team: countField("Only Pyro and Electro, both present (1 yes)", 1, 1),
    ally: countField(
      "Overloaded triggered by another active character (1 yes)",
      1,
      1,
    ),
    energy: ageField("Last C1 refund"),
    shred: ageField("Previous qualifying Overloaded hit on enemy"),
    ball: countField("Overcharged Ball loaded", 0, 1),
    charged: ageField("Previous Overcharged Ball fired"),
    blade: ageField("Previous Ousia blade"),
    chain: ageField("Previous C2 chain"),
    burstAge: ageField("Since Burst"),
    holds: countField("Prior free Hold shots", 0, 2),
    shells: countField("Secondary shells hitting enemy", 0, 8),
    tick: {
      label: "Heal number (every 2s)",
      initial: 1,
      min: 1,
      max: 6,
      step: 1,
    },
    first: ageField("Recipient C6 stack 1"),
    second: ageField("Recipient C6 stack 2"),
    third: ageField("Recipient C6 stack 3"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [],
      packets = attacks.packets(action, n, facts);
    const hold = action === "hold",
      charged = hold && !!s.ball,
      burst = action === "burst",
      overload = action === "overload";
    const tactics = kit.talent("passive1").unlocked && !!s.team;
    const shred = tactics && within(s.shred, 6);
    const atk =
      kit.talent("passive2").unlocked && (charged || within(s.charged, 30))
        ? Math.min(0.4, s.hp / 100000)
        : 0;
    const free =
      kit.has(4) && (burst || within(s.burstAge, 6))
        ? 2 - (burst ? 0 : s.holds)
        : 0;
    if (hold || action === "press") {
      packets.push(
        talentHit(
          charged ? "Overcharged Ball" : "Interdiction shot",
          "skill",
          "Pyro",
          charged ? e.param3 : hold ? e.param2 : e.param1,
        ),
      );
      if (!within(s.blade, e.param8))
        packets.push(talentHit("Ousia blade", "skill", "Pyro", e.param7));
      if (hold && kit.has(2) && !within(s.chain, 10)) {
        for (let i = 1; i <= 2; i++)
          packets.push(talentHit("Chain explosion " + i, "skill", "Pyro", 1.2));
      }
      facts.push(
        { label: "Cooldown", value: hold && free ? 0 : e.param9, unit: "s" },
        { label: "Healing duration", value: e.param4, unit: "s" },
      );
    }
    if (burst) {
      packets.push(talentHit("Explosive Grenade", "burst", "Pyro", q.param1));
      for (let i = 1; i <= s.shells; i++)
        packets.push(
          talentHit("Secondary shell " + i, "burst", "Pyro", q.param2),
        );
      facts.push(
        { label: "Cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      );
    }
    const final = action === "final",
      heal = action === "heal" || final,
      end = action === "end" || final;
    const mult = 1 + s.healingBonus / 100;
    if (heal)
      facts.push(
        {
          label: "Time since shot",
          value: final ? e.param4 : 2 * s.tick,
          unit: "s",
        },
        { label: "Active healing", value: (s.hp * e.param5 + e.param6) * mult },
      );
    if (end)
      facts.push({
        label: "Healing per party member",
        value: kit.has(6) ? 0.1 * s.hp * mult : 0,
      });
    const stacks = kit.has(6)
      ? [s.first, s.second, s.third].filter((age) => within(age, 8)).length
      : 0;
    facts.push(
      {
        label: "Loaded after action",
        value: Number(overload || (!hold && s.ball === 1)),
      },
      {
        label: "Free Hold shots remaining",
        value: Math.max(0, free - Number(hold)),
      },
      {
        label: "Active ally Energy restored",
        value:
          overload && tactics && kit.has(1) && s.ally && !within(s.energy, 10)
            ? 6
            : 0,
      },
      {
        label: "Pyro and Electro RES reduction after event",
        value: shred || (overload && tactics) ? 40 : 0,
        unit: "%",
      },
      {
        label: "Pyro and Electro character ATK bonus",
        value: 100 * atk,
        unit: "%",
      },
      {
        label: "Recipient Pyro and Electro bonus after event",
        value: kit.has(6)
          ? 20 * Math.min(3, stacks + Number(heal) + Number(end))
          : 0,
        unit: "%",
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "tactics",
          target: "team",
          when: (c) => shred && ["Pyro", "Electro"].includes(c.element),
          effect: () => ({ modifiers: { resReduction: 0.4 } }),
        }),
        kit.buff("passive2", {
          id: "coordination",
          target: "team",
          when: (c) =>
            c.actorElement === "Pyro" || c.actorElement === "Electro",
          effect: () => ({ stats: { atkPct: atk } }),
        }),
        kit.buff(6, {
          id: "pursuit",
          target: "team",
          when: (c) => ["Pyro", "Electro"].includes(c.element),
          effect: () => ({ modifiers: { extraBonus: 0.2 * stacks } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
