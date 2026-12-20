import {
  ageField,
  countField,
  talentHit,
  type CombatAdapter,
} from "./characterCombatDefinition";
import {
  travelerActions,
  travelerFields,
  travelerAttack,
} from "./travelerCombat";

export default {
  stats: ["atk", "baseAtk", "em"],
  actions: {
    ...travelerActions,
    skill: { label: "Razorgrass Blade" },
    burst: { label: "Summon Lea Lotus Lamp" },
    tick: { label: "Lamp attack" },
    explode: { label: "Pyro transfiguration explosion" },
  },
  fields: {
    ...travelerFields("Dendro"),
    lampAge: ageField("Active lamp age"),
    form: countField(
      "First transfiguration (0 none, 1 Hydro, 2 Electro, 3 Pyro)",
      0,
      3,
    ),
    inside: countField("Active character in lamp radius (0 or 1)", 1, 1),
    off: countField("Traveler off field for lamp hit (0 or 1)", 0, 1),
    captured: {
      label: "Eligible EM on leaving field (−1 uses build EM plus resonance)",
      initial: -1,
      min: -1,
    },
  },
  evaluate(kit, action, s) {
    const e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;

    const { packets, facts, buffs, em } = travelerAttack(
      "Dendro",
      kit,
      action,
      s,
    );
    const duration = q.param5 + (kit.has(2) ? 3 : 0);
    const age = action === "burst" ? 0 : s.lampAge;
    const lamp = age >= 0 && age < duration;
    const form = action === "burst" ? 0 : s.form;
    const stacks =
      lamp && kit.talent("passive1").unlocked
        ? Math.min(10, Math.floor(age) + (kit.has(4) && form ? 5 : 0))
        : 0;
    const inArea = !!s.inside && stacks > 0;
    const onField = !s.off || !["tick", "explode"].includes(action);
    const eligible = onField
      ? em + (inArea ? 6 * stacks : 0)
      : s.captured >= 0
        ? s.captured
        : em;
    const converted = ["", "Hydro", "Electro", "Pyro"][form];
    buffs.push(
      kit.buff("passive1", {
        id: "lotuslight",
        target: "active",
        when: () => inArea,
        effect: () => ({ stats: { em: 6 * stacks } }),
      }),
      kit.buff("passive2", {
        id: "luxury",
        target: "self",
        when: ({ kind }) => kind === "skill" || kind === "burst",
        effect: ({ kind }) => ({
          modifiers: {
            extraBonus: eligible * (kind === "skill" ? 0.0015 : 0.001),
          },
        }),
      }),
      kit.buff(6, {
        id: "cluster",
        target: "active",
        when: ({ element }) =>
          inArea && (element === "Dendro" || element === converted),
        effect: () => ({ modifiers: { extraBonus: 0.12 } }),
      }),
    );
    facts.push(
      { label: "Lamp duration", value: duration, unit: "s" },
      { label: "Active character EM gain", value: inArea ? 6 * stacks : 0 },
      { label: "Lamp interval", value: form === 2 ? 0.9 : 1.5, unit: "s" },
      { label: "Enlarged radius", value: lamp && form === 1 ? "Yes" : "No" },
    );
    if (action === "skill") {
      packets.push(talentHit("Razorgrass Blade", "skill", "Dendro", e.param1));
      facts.push(
        { label: "Energy restored", value: kit.has(1) ? 3.5 : 0 },
        { label: "Skill cooldown", value: e.param2, unit: "s" },
      );
    }
    if (action === "burst")
      facts.push(
        { label: "Energy cost", value: q.param7 },
        { label: "Burst cooldown", value: q.param6, unit: "s" },
      );
    if (lamp && action === "tick" && form !== 3)
      packets.push(talentHit("Lamp", "burst", "Dendro", q.param1));
    if (lamp && action === "explode" && form === 3)
      packets.push(talentHit("Lamp explosion", "burst", "Dendro", q.param2));
    return { packets, facts, buffs, onField };
  },
} satisfies CombatAdapter;
