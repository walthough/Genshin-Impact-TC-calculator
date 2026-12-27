import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = physicalAttacks([[1], [2], [3, 4], [5, 6, 7], [10]], 13, [11]);
export default {
  stats: ["atk", "hp", "hpPercent", "healingBonus"],
  actions: {
    ...attacks.actions,
    skill: { label: "Enter Night Vigil" },
    shot: { label: "Swift Hunt" },
    impale: { label: "Impale the Night" },
    incoming: { label: "Incoming attack" },
    heal: { label: "External healing" },
    burst: { label: "Last Lightfall" },
  },
  fields: {
    bond: {
      label: "Bond before action (% Max HP)",
      initial: 0,
      min: 0,
      max: 200,
    },
    age: ageField("Hunter's Vigil cast"),
    left: countField("Left field since cast", 0, 1),
    healing: { label: "External healing after bonuses", initial: 1000, min: 0 },
    blade: ageField("Last Surging Blade"),
    r1: ageField("Electro reaction 1"),
    r2: ageField("Electro reaction 2"),
    r3: ageField("Electro reaction 3"),
    a: ageField("Prior A4 stack 1"),
    b: ageField("Prior A4 stack 2"),
    shade: ageField("Last Nightvigil Shade pair"),
    glim: ageField("Last Glimbright Shade"),
    used: countField("Glimbright Shades used this stance", 0, 6),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [],
      packets = attacks.packets(action, n, facts);
    const cast = action === "skill",
      live = cast || (!s.left && within(s.age, e.param12)),
      burst = action === "burst";
    const shot = live && (action === "shot" || action.startsWith("n")),
      impale = live && action === "impale",
      pact = impale && s.bond >= 100;
    if (live && (shot || action === "charged")) {
      packets.length = 0;
      facts.length = 0;
    }
    const a4 = kit.talent("passive2").unlocked;
    const stacks = kit.talent("passive1").unlocked
      ? [s.r1, s.r2, s.r3].filter((t) => within(t, 15)).length
      : 0;
    const flat = Math.min(9000, s.atk * stacks) * (kit.has(2) ? 0.3 : 0.2);
    const bond = s.bond / 100;
    const external = action === "heal" ? s.healing / s.hp : 0;
    const gain = burst
      ? q.param2
      : shot && bond < 1
        ? e.param3
        : live
          ? external * (a4 ? 1 : e.param9)
          : 0;
    const healing =
      impale && bond > 0
        ? bond * (pact ? e.param8 : e.param6) * (1 + s.healingBonus / 100)
        : live
          ? 0
          : external;
    const surplus = Math.max(0, healing - bond) * s.hp;
    const after = Math.max(0, Math.min(2, bond + gain - healing));
    const crit = a4
      ? Math.min(
          2,
          [s.a, s.b].filter((t) => within(t, 15)).length +
            Number(bond >= 1 && after !== bond),
        )
      : 0;
    const used = cast ? 0 : s.used;
    const shade =
      kit.has(6) &&
      live &&
      (pact || action === "incoming") &&
      used < 6 &&
      !within(s.glim, 1);
    const guard = kit.has(6) && live && (used < 6 || within(s.glim, 1));
    const normal = (label: string, m: number) =>
      packets.push(talentHit(label, "normal", "Electro", m));
    if (shot) {
      normal("Swift Hunt", bond < 1 ? e.param2 : e.param1);
      if (!within(s.blade, e.param11))
        packets.push(talentHit("Surging Blade", "skill", "Electro", e.param10));
    }
    if (impale)
      for (let i = 0; i < (pact ? 3 : 1); i++)
        normal(
          "Impale " + (i + 1),
          pact ? e.param7 : bond ? e.param5 : e.param4,
        );
    if (shade) normal("Glimbright Shade", 2);
    if ((shot || impale || shade) && kit.has(1) && !within(s.shade, 1.2)) {
      normal("Nightvigil Shade 1", 0.3);
      normal("Nightvigil Shade 2", 0.3);
    }
    if (burst) {
      for (let i = 1; i <= 5; i++)
        packets.push(
          talentHit("Last Lightfall " + i, "burst", "Electro", q.param1),
        );
      facts.push(
        { label: "Energy cost", value: q.param4 },
        { label: "Burst cooldown", value: q.param3, unit: "s" },
      );
    }
    if (cast)
      facts.push(
        { label: "Duration", value: e.param12, unit: "s" },
        { label: "Skill cooldown", value: e.param13, unit: "s" },
      );
    facts.push(
      { label: "Night Vigil", value: live ? "Active" : "Inactive" },
      { label: "Bond after action", value: after * 100, unit: "%" },
      { label: "Healing after Bond", value: surplus },
      {
        label: "HP restored",
        value: Math.min(surplus, (s.hp * (100 - s.hpPercent)) / 100),
      },
      { label: "A4 stacks", value: crit },
      { label: "Flat Electro bonus", value: flat },
      {
        label: "Glimbright Shades used",
        value: live && kit.has(6) ? used + Number(shade) : 0,
      },
      { label: "Damage reduction", value: guard ? 80 : 0, unit: "%" },
      {
        label: "Increased interruption resistance",
        value: guard || (kit.has(2) && stacks === 3) ? "Yes" : "No",
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "flame",
          target: "self",
          when: ({ element, kind }) =>
            element === "Electro" && (kind === "normal" || kind === "burst"),
          effect: () => ({ modifiers: { flatBonus: flat } }),
        }),
        kit.buff("passive2", {
          id: "reward",
          target: "self",
          effect: () => ({ stats: { critRate: crit * 0.1 } }),
        }),
        kit.buff(4, {
          id: "lightfall",
          target: "self",
          when: ({ kind }) => kind === "burst",
          effect: () => ({ modifiers: { extraBonus: Math.min(2, 2 * after) } }),
        }),
        kit.buff(6, {
          id: "hope",
          target: "self",
          when: () => cast || within(s.age, 12),
          effect: () => ({ stats: { critRate: 0.1, critDamage: 0.7 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
