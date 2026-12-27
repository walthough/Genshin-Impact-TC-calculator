import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = physicalAttacks([[1], [2], [3], [4, 4], [5], [6]], 9, [7]);
export default {
  stats: ["atk", "hp", "hpPercent", "healingBonus"],
  actions: {
    ...attacks.actions,
    skill: { label: "All Is Ash" },
    tick: { label: "Blood-Debt tick" },
    defeat: { label: "Marked enemy defeated" },
    burst: { label: "Balemoon Rising" },
  },
  fields: {
    bond: { label: "Current Bond (% Max HP)", initial: 0, min: 0, max: 200 },
    spent: {
      label: "Bond granted since last Skill (%)",
      initial: 0,
      min: 0,
      max: 145,
    },
    mark: ageField("Directive at absorption or event"),
    targets: countField("Nearby Directives of this age", 1),
    otherMark: ageField("Second group at absorption"),
    otherTargets: countField("Directives in second group", 1),
    ticks: countField("Previous ticks on target", 0, 2),
    consume: ageField("Last normal Bond consumption"),
    c2: ageField("Previous Bloodfire"),
    c4: ageField("Previous C4 refund"),
    c6: ageField("Previous C6 CRIT grant"),
    movement: { label: "Charged movement (s)", initial: 0, min: 0, max: 5 },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [],
      packets = attacks.packets(action, n, facts);
    const skill = action === "skill",
      burst = action === "burst",
      charged = action === "charged";
    const a1 = kit.talent("passive1").unlocked;
    const marked = s.targets > 0 && within(s.mark, 30);
    // Two live groups suffice since even three fresh marks exhaust the allowance.
    function units(age: number, count: number) {
      if (!within(age, 30)) return 0;
      return count * (a1 && (kit.has(2) || age >= 5) ? 2 : 1);
    }
    const total = units(s.mark, s.targets) + units(s.otherMark, s.otherTargets);
    const absorb = total > 0 && (charged || burst);
    const defeat = marked && action === "defeat" && a1;
    const grant = Math.min(
      145 - s.spent,
      defeat ? 130 : absorb ? total * e.param7 * 100 : 0,
    );
    let bond = Math.min(2, (s.bond + grant) / 100),
      uses = 0;
    const masque = bond >= n.param14;
    for (const [i, p] of packets.entries()) {
      if (bond < n.param14) continue;
      p.element = "Pyro";
      if (p.kind === "normal") {
        p.coefficient += bond * (n.param12 + Number(kit.has(1)));
        // N4 hits are eleven frames apart, outside the consumption lockout.
        if (i > 0 || !within(s.consume, 0.03)) {
          bond *= 1 - n.param13;
          uses++;
        }
      }
    }
    if (charged)
      facts.push({ label: "Movement stamina", value: n.param15 * s.movement });
    if (skill) {
      packets.push(
        talentHit("Spike", "skill", "Pyro", e.param1),
        talentHit("Cleave", "skill", "Pyro", e.param2),
      );
      facts.push(
        { label: "Skill cooldown", value: e.param5, unit: "s" },
        { label: "Pyro particles", value: 5 },
        {
          label: "Mark applied",
          value: a1 && kit.has(2) ? "Due" : "Directive",
        },
      );
    }
    if (
      action === "tick" &&
      marked &&
      s.ticks < e.param4 &&
      s.mark >= e.param6 * (s.ticks + 1) &&
      s.mark < e.param6 * (s.ticks + 2)
    )
      packets.push(talentHit("Directive", "skill", "Pyro", e.param3));
    const fire = absorb && a1 && kit.has(2) && !within(s.c2, 10),
      refund = absorb && kit.has(4) && !within(s.c4, 10);
    if (fire) packets.push(talentHit("Balemoon Bloodfire", "proc", "Pyro", 9));
    if (burst) {
      packets.push(
        talentHit(
          "Balemoon Rising",
          "burst",
          "Pyro",
          q.param1 + (kit.has(6) ? 7 * bond : 0),
        ),
      );
      const debt = bond * s.hp,
        healing =
          (debt * q.param3 + s.atk * q.param4) * (1 + s.healingBonus / 100);
      facts.push(
        { label: "Healing before Bond", value: healing },
        { label: "Healing after Bond", value: healing - debt },
        {
          label: "HP restored",
          value: Math.min(healing - debt, (s.hp * (100 - s.hpPercent)) / 100),
        },
        { label: "Skill cooldown reset", value: 1 },
        { label: "Energy cost", value: q.param6 },
        {
          label: "Burst cooldown",
          value: q.param5 - (refund ? 2 : 0),
          unit: "s",
        },
      );
      bond = 0;
    }
    const res = kit.talent("passive2").unlocked
      ? Math.min(20, Math.max(0, (s.atk - 1000) / 100))
      : 0;
    facts.push(
      { label: "Bond after action", value: 100 * bond, unit: "%" },
      {
        label: "Directive allowance remaining",
        value: skill ? 145 : 145 - s.spent - grant,
        unit: "%",
      },
      { label: "Skill cooldown reduction", value: uses * 0.8, unit: "s" },
      { label: "Burst cooldown reduction", value: refund ? 2 : 0, unit: "s" },
      { label: "Energy restored", value: refund ? 15 : 0 },
      {
        label: "All RES after action",
        value: res + (kit.has(2) && a1 && (fire || within(s.c2, 15)) ? 20 : 0),
        unit: "%",
      },
      {
        label: "Enhanced interruption RES",
        value: Number(
          kit.has(1) && masque && (charged || action.startsWith("n")),
        ),
      },
      { label: "In-combat healing source", value: "Balemoon Rising only" },
      {
        label: "C6 CRIT duration remaining",
        value: kit.has(6)
          ? skill && !within(s.c6, 15)
            ? 20
            : within(s.c6, 20)
              ? 20 - s.c6
              : 0
          : 0,
        unit: "s",
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive3", {
          id: "combat",
          target: "self",
          element: "Pyro",
          effect: () => ({ modifiers: { extraBonus: 0.4 } }),
        }),
        kit.buff(6, {
          id: "reprise",
          target: "self",
          when: ({ kind }) =>
            within(s.c6, 20) && (kind === "normal" || kind === "burst"),
          effect: () => ({ stats: { critRate: 0.1, critDamage: 0.7 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
