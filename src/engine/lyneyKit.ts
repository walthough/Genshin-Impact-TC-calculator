import {
  ageField,
  aimedArrow,
  aimedFlight,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks([[1], [2], [3, 4], [5]], 6);
export default {
  stats: ["atk", "hp", "hpPercent", "healingBonus"],
  actions: {
    ...attacks.actions,
    aim: { label: "Aimed shot" },
    fire: { label: "Charge level 1" },
    prop: { label: "Prop Arrow" },
    strike: { label: "One Hat destroyed or expired" },
    skill: { label: "Bewildering Lights" },
    burst: { label: "Miracle Parade through dismissal" },
  },
  fields: {
    flight: aimedFlight,
    weakPoint: countField("Arrow weak point (1 yes)", 0, 1),
    stacks: countField("Prop Surplus before action", 0, 5),
    idle: { label: "Time out of combat (s)", initial: 0, min: 0 },
    focus: { label: "Uninterrupted time on field (s)", initial: 0, min: 0 },
    pyro: countField("Target has Pyro aura", 0, 1),
    allies: countField("Pyro teammates", 0, 3),
    thorn: ageField("Prior Pneuma thorn"),
    double: ageField("Previous C1 double summon"),
    shred: ageField("Prior Pyro Charged hit on target"),
    first: ageField("First active Hat age"),
    second: ageField("Second active Hat age"),
    paid: countField("First or expiring Hat cost HP", 0, 1),
    paidTwo: countField("Second Hat cost HP", 0, 1),
    taunt: ageField("Previous taunt on target"),
    contact: countField("Cat contacted enemy", 1, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(action, n, "Physical"),
      facts: Fact[] = [];
    const prop = action === "prop",
      burst = action === "burst",
      skill = action === "skill";
    const double = prop && kit.has(1) && !within(s.double, 15);
    const cost = prop
      ? Math.min(n.param12, Math.max(0, (s.hpPercent - 60) / 100))
      : 0;
    const prior = s.idle >= 30 ? 0 : s.stacks;
    const stacks = skill
      ? 0
      : Math.min(5, prior + Number(cost > 0) + Number(double) + Number(burst));
    const cap = kit.has(1) ? 2 : 1;
    if (s.second >= 0 && !kit.has(1))
      throw RangeError("Second Hat requires C1");
    if (action === "aim")
      packets.push(aimedArrow(s, "Aimed shot", "Physical", n.param9));
    if (action === "fire")
      packets.push(aimedArrow(s, "Flaming arrow", "Pyro", n.param10));
    if (prop) {
      packets.push(aimedArrow(s, "Prop Arrow", "Pyro", n.param11));
      if (!within(s.thorn, n.param17))
        packets.push(talentHit("Pneuma thorn", "charged", "Pyro", n.param16));
      if (kit.has(6))
        packets.push(talentHit("Reprised", "charged", "Pyro", n.param15 * 0.8));
      facts.push({ label: "HP consumed", value: cost * s.hp });
    }
    const created = double ? 2 : Number(prop || burst);
    const live = [s.first, s.second].filter((age) =>
      within(age, n.param14),
    ).length;
    if (created)
      facts.push(
        { label: "Hats summoned", value: created },
        {
          label: "Live Hats replaced",
          value: Math.max(0, live + created - cap),
        },
        { label: "HP per Hat", value: n.param13 * s.hp },
        { label: "Hat duration", value: n.param14, unit: "s" },
        { label: "Can taunt", value: within(s.taunt, 5) ? "No" : "Yes" },
        {
          label: "New Hats with A1",
          value: cost && kit.talent("passive1").unlocked ? created : 0,
        },
      );
    let energy = 0;
    function strike(paid: number) {
      const bonus = paid && kit.talent("passive1").unlocked;
      packets.push(
        talentHit(
          "Pyrotechnic Strike",
          "charged",
          "Pyro",
          n.param15 + (bonus ? 0.8 : 0),
        ),
      );
      if (bonus) energy += 3;
    }
    if (action === "strike") strike(s.paid);
    if (skill) {
      packets.push(
        talentHit(
          "Bewildering Lights",
          "skill",
          "Pyro",
          e.param1 + e.param2 * prior,
        ),
      );
      if (within(s.first, n.param14)) strike(s.paid);
      if (within(s.second, n.param14)) strike(s.paidTwo);
      facts.push(
        {
          label: "Healing",
          value: s.hp * prior * e.param3 * (1 + s.healingBonus / 100),
        },
        { label: "Cooldown", value: e.param5, unit: "s" },
      );
    }
    if (burst) {
      if (s.contact)
        packets.push(talentHit("Cat contact", "burst", "Pyro", q.param1));
      packets.push(talentHit("Firework", "burst", "Pyro", q.param2));
      facts.push(
        { label: "Maximum duration", value: q.param3, unit: "s" },
        { label: "Cooldown", value: q.param4, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      );
    }
    facts.push(
      { label: "Prop Surplus after action", value: stacks },
      { label: "Energy restored", value: energy },
      { label: "Hat cap", value: cap },
    );
    if (kit.has(4))
      facts.push({
        label: "Pyro RES reduction remaining after action",
        value: packets.some((p) => p.kind === "charged" && p.element === "Pyro")
          ? 6
          : within(s.shred, 6)
            ? 6 - s.shred
            : 0,
        unit: "s",
      });
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive2", {
          id: "ovation",
          target: "self",
          when: () => !!s.pyro,
          effect: () => ({
            modifiers: { extraBonus: Math.min(1, 0.6 + 0.2 * s.allies) },
          }),
        }),
        kit.buff(2, {
          id: "focus",
          target: "self",
          effect: () => ({
            stats: { critDamage: 0.2 * Math.min(3, Math.floor(s.focus / 2)) },
          }),
        }),
        kit.buff(4, {
          id: "rehearsal",
          target: "team",
          element: "Pyro",
          when: (c) =>
            within(s.shred, 6) ||
            (c.actor === "lyney" &&
              c.kind === "charged" &&
              (c.kindIndex ?? 0) > 0),
          effect: () => ({ modifiers: { resReduction: 0.2 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
