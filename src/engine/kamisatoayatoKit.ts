import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = physicalAttacks([[1], [2], [3], [4, 4], [5]], 8, [6]);
export default {
  stats: ["atk", "hp", "baseHp"],
  actions: {
    ...attacks.actions,
    skill: { label: "Kyouka entry" },
    illusion: { label: "Water Illusion explosion" },
    blade: { label: "Bloomwater Blade" },
    burst: { label: "Suiyuu cast" },
    bench: { label: "Off-field second" },
  },
  fields: {
    skillAge: ageField("Uninterrupted Kanka (use N1–N3)"),
    stacks: countField("Namisen before hit", 0, 5),
    previous: ageField("Previous Namisen gain from hit"),
    first: countField("Next Shunsuiken after cast (0 or 1)", 0, 1),
    enemyHp: { label: "Target HP (%)", initial: 100, min: 0, max: 100 },
    burstAge: ageField("Suiyuu cast"),
    inside: countField("Attacker in Suiyuu (0 or 1)", 1, 1),
    energy: { label: "Current Energy", initial: 0, min: 0, max: 80 },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const entry = action === "skill";
    const stance = entry || within(s.skillAge, e.param4);
    const cap = kit.has(2) ? 5 : 4;
    const a1 = kit.talent("passive1").unlocked;
    let stacks = stance ? Math.min(cap, s.stacks) : 0;
    if (entry) stacks = a1 ? 2 : 0;
    const strike = stance && ["n1", "n2", "n3"].includes(action);
    const packets = stance ? [] : attacks.packets(action, n, facts);
    const hp = s.hp + (kit.has(2) && stacks >= 3 ? 0.5 * s.baseHp : 0);
    if (strike) {
      packets.push({
        ...talentHit(
          "Shunsuiken " + action[1],
          "normal",
          "Hydro",
          e["param" + action[1]],
        ),
        additionalScaling: [{ stat: "hp", coefficient: e.param5 * stacks }],
      });
      if (kit.has(6) && s.first)
        for (let i = 1; i <= 2; i++)
          packets.push(
            talentHit("Boundless Origin " + i, "normal", "Hydro", 4.5),
          );
      if (!within(s.previous, 0.1)) stacks = Math.min(cap, stacks + 1);
      facts.push({ label: "Max HP at hit", value: hp });
    } else if (stance && Object.hasOwn(attacks.actions, action))
      facts.push({ label: "Unavailable during Kanka", value: "Use N1–N3" });
    if (entry)
      facts.push(
        { label: "Duration", value: e.param4, unit: "s" },
        { label: "Illusion lifetime", value: e.param7, unit: "s" },
        { label: "Cooldown", value: e.param8, unit: "s" },
      );
    if (action === "illusion") {
      packets.push(talentHit("Illusion", "skill", "Hydro", e.param6));
      if (a1 && stance) stacks = cap;
    }
    const age = action === "burst" ? 0 : s.burstAge;
    if (action === "blade")
      packets.push(talentHit("Bloomwater Blade", "burst", "Hydro", q.param1));
    if (action === "burst")
      facts.push(
        { label: "Duration", value: q.param3, unit: "s" },
        { label: "Cooldown", value: q.param4, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      );
    const off = action === "bench";
    if (off)
      facts.push({
        label: "Energy restored",
        value: kit.talent("passive2").unlocked && s.energy < 40 ? 2 : 0,
      });
    facts.push(
      { label: "Namisen after action", value: off ? 0 : stacks },
      {
        label: "Party normal attack speed",
        value: kit.has(4) && within(age, 15) ? 15 : 0,
        unit: "%",
      },
    );
    return {
      packets,
      facts,
      onField: !off,
      buffs: [
        kit.buff("combat3", {
          id: "suiyuu",
          target: "active",
          kind: "normal",
          when: () => !!s.inside && within(age, q.param3),
          effect: () => ({ modifiers: { extraBonus: q.param2 } }),
        }),
        kit.buff(1, {
          id: "kyouka",
          target: "self",
          kind: "normal",
          when: () => strike && s.enemyHp <= 50,
          effect: () => ({ modifiers: { extraBonus: 0.4 } }),
        }),
        kit.buff(2, {
          id: "wellspring",
          target: "self",
          when: () => hp > s.hp,
          effect: () => ({ stats: { hpPct: 0.5 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
