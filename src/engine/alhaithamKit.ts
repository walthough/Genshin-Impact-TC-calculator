import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = physicalAttacks([[1], [2], [3, 4], [5], [6]], 10, [7, 8]);
export default {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    skill: { label: "Press or aimed rush" },
    burst: { label: "Particular Field" },
    refund: { label: "Burst mirror generation at 2s" },
  },
  fields: {
    mirrors: countField("Mirrors at start of decay sequence", 0, 3),
    elapsed: {
      label: "Uninterrupted decay time since sequence started (s)",
      initial: 0,
      min: 0,
    },
    a1: ageField("Since Charged or Plunge mirror"),
    projection: ageField("Since previous Projection"),
    missed: countField("Projection strikes missed", 0, 3),
    reduction: ageField("Since C1 cooldown reduction"),
    first: ageField("C2 stack 1"),
    second: ageField("C2 stack 2"),
    third: ageField("C2 stack 3"),
    fourth: ageField("C2 stack 4"),
    burstAge: ageField("Previous Burst age"),
    spent: countField("Mirrors spent on previous Burst", 0, 3),
    remaining: {
      label: "Prior C6 CRIT time remaining (s)",
      initial: 0,
      min: 0,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];
    const packets = attacks.packets(action, n, facts);
    const before = Math.max(0, s.mirrors - Math.floor(s.elapsed / e.param10));
    const burst = action === "burst",
      rush = action === "skill",
      refund = action === "refund";
    const spent = burst ? before : s.spent;
    const generated = kit.has(6) ? 3 : 3 - spent;
    const age = burst ? 0 : refund ? 2 : s.burstAge;
    const c4 = kit.has(4) && within(age, 15);
    const a1 =
      kit.talent("passive1").unlocked &&
      !within(s.a1, 12) &&
      (action === "charged" || packets[0]?.kind === "plunge");
    const gain = refund ? generated : rush ? (before ? 1 : 2) : Number(a1);
    const after = burst ? 0 : Math.min(3, before + gain);
    const project =
      packets.length > 0 && after > 0 && !within(s.projection, e.param3);
    const stacks = kit.has(2)
      ? [s.first, s.second, s.third, s.fourth].filter((x) => within(x, 8))
          .length
      : 0;
    const next = kit.has(2) ? Math.min(4, stacks + gain) : 0;
    const overflow = Math.max(0, before + gain - 3);
    const critTime = kit.has(6) ? s.remaining + 6 * overflow : 0;
    for (const [i, p] of packets.entries())
      if (before || (a1 && i > 0)) p.element = "Dendro";
    function hit(
      label: string,
      kind: "skill" | "burst",
      atk: number,
      em: number,
    ) {
      packets.push({
        ...talentHit(label, kind, "Dendro", atk),
        additionalScaling: [{ stat: "em", coefficient: em }],
      });
    }
    if (rush) {
      hit("Rush", "skill", e.param1, e.param2);
      facts.push({ label: "Cooldown", value: e.param11, unit: "s" });
    }
    if (project) {
      const param = 2 + 2 * after;
      if (s.missed > after) throw RangeError("Misses exceed Projection strikes");
      for (let i = 1; i <= after - s.missed; i++)
        hit(
          "Projection " + i,
          "skill",
          e["param" + param],
          e["param" + (param + 1)],
        );
    }
    if (burst) {
      for (let i = 1; i <= q["param" + (3 + spent)]; i++)
        hit("Field hit " + i, "burst", q.param1, q.param2);
      facts.push(
        { label: "Mirrors generated after 2s", value: generated },
        { label: "Cooldown", value: q.param7, unit: "s" },
        { label: "Energy cost", value: q.param8 },
      );
    }
    facts.push(
      { label: "Mirrors after event", value: after },
      {
        label: "Skill cooldown reduction",
        value: project && after > s.missed && kit.has(1) && !within(s.reduction, 1) ? 1.2 : 0,
        unit: "s",
      },
      { label: "C2 EM after event", value: 50 * next },
      { label: "Other party members’ EM bonus", value: c4 ? 30 * spent : 0 },
      { label: "Dendro bonus", value: c4 ? 10 * generated : 0, unit: "%" },
      { label: "C6 CRIT time remaining", value: critTime, unit: "s" },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff(2, {
          id: "debate",
          target: "self",
          effect: (c) => ({
            stats: {
              em:
                50 *
                (c.kind === "skill" || (c.kindIndex ?? 0) > 0 ? next : stacks),
            },
          }),
        }),
        kit.buff("passive2", {
          id: "mysteries",
          target: "self",
          when: (c) => c.kind === "burst" || (project && c.kind === "skill"),
          effect: () => ({
            modifiers: { extraBonus: Math.min(1, (s.em + 50 * next) * 0.001) },
          }),
        }),
        kit.buff(4, {
          id: "elucidation",
          target: "self",
          element: "Dendro",
          when: () => c4,
          effect: () => ({ modifiers: { extraBonus: generated * 0.1 } }),
        }),
        kit.buff(4, {
          id: "elucidation-share",
          target: "allies",
          when: () => c4,
          effect: () => ({ stats: { em: 30 * spent } }),
        }),
        kit.buff(6, {
          id: "structuration",
          target: "self",
          when: (c) =>
            s.remaining > 0 ||
            (critTime > 0 && (c.kind === "skill" || (c.kindIndex ?? 0) > 0)),
          effect: () => ({ stats: { critRate: 0.1, critDamage: 0.7 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
