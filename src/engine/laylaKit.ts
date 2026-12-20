import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = physicalAttacks(3, 7, [4, 5]);
export default {
  stats: ["atk", "hp"],
  actions: {
    ...attacks.actions,
    skill: { label: "Nights of Formal Focus" },
    timer: { label: "Timed Night Star" },
    ally: { label: "Shielded ally uses Skill" },
    burst: { label: "Cast Dream of the Star-Stream Shaker" },
    slug: { label: "One Starlight Slug" },
    fire: { label: "Launch full Shooting Star wave" },
    star: { label: "One airborne Shooting Star hits" },
  },
  fields: {
    shield: ageField("Intact Curtain age"),
    stars: countField("Stored Night Stars", 0, 4),
    deep: countField("Deep Sleep stacks", 0, 4),
    firing: countField("Already firing a wave (0 or 1)", 0, 1),
    previous: ageField("Previous star gain from selected source"),
    burstAge: ageField("Dreamsphere age"),
    wave: ageField("Latest wave launch"),
    hit: ageField("First Normal or Charged hit since launch"),
    repeat: countField("Star already restored Energy (0 or 1)", 0, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];
    const packets = attacks.packets(action, n, facts);

    const shield = within(s.shield, e.param5) && action !== "skill";
    const slug = action === "slug" && within(s.burstAge, q.param2);
    const interval = kit.has(6) ? 1.2 : 1.5;
    let stars = shield ? s.stars : 0;
    const fire = action === "fire" && stars === 4 && !s.firing;
    let gain = 0;
    if (shield && !s.firing) {
      if (
        action === "timer" &&
        s.shield >= interval &&
        !within(s.previous, interval)
      )
        gain = 1;
      if (action === "ally" && !within(s.previous, 0.3)) gain = 2;
      if (slug && !within(s.previous, 0.5)) gain = 1;
    }
    gain = Math.min(4 - stars, gain);
    stars = fire ? 0 : stars + gain;
    const strength =
      kit.talent("passive1").unlocked && shield
        ? 6 * Math.min(4, s.deep + gain)
        : 0;
    facts.push(
      { label: "Night Stars remaining", value: stars },
      { label: "Shield Strength", value: strength, unit: "%" },
      { label: "Timed interval", value: interval, unit: "s" },
    );
    if (action === "skill") {
      packets.push(talentHit("Curtain", "skill", "Cryo", e.param1));
      const shieldHp = (s.hp * e.param3 + e.param4) * (kit.has(1) ? 1.2 : 1);
      facts.push(
        { label: "Absorption", value: shieldHp },
        { label: "Against Cryo", value: shieldHp * 2.5 },
        {
          label: "Other unprotected players",
          value: kit.has(1) ? 0.35 * shieldHp : 0,
        },
        { label: "Shield duration", value: e.param5, unit: "s" },
        { label: "Skill cooldown", value: e.param6, unit: "s" },
      );
    }
    if (action === "burst")
      facts.push(
        { label: "Burst duration", value: q.param2, unit: "s" },
        { label: "Burst cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      );
    if (slug)
      packets.push(
        talentHit("Starlight Slug", "burst", "Cryo", q.param1, "hp"),
      );
    const count = fire ? 4 : action === "star" && s.wave >= 0 ? 1 : 0;
    for (let i = 1; i <= count; i++)
      packets.push({
        ...talentHit("Shooting Star " + i, "skill", "Cryo", e.param2),
        additionalScaling: kit.talent("passive2").unlocked
          ? [{ stat: "hp", coefficient: 0.015 }]
          : [],
      });
    facts.push({
      label: "Energy restored",
      value: kit.has(2) && (fire || !s.repeat) ? count : 0,
    });
    const dawn = fire ? 0 : s.wave;
    return {
      packets,
      facts,
      buffs: [
        kit.buff(4, {
          id: "dawn",
          target: "team",
          duration: 3,
          events: dawn >= 0 ? [{ time: -dawn }] : [],
          when: ({ kind }) =>
            (kind === "normal" || kind === "charged") && (fire || s.hit < 0.05),
          effect: () => ({ modifiers: { flatBonus: 0.05 * s.hp } }),
        }),
        kit.buff(6, {
          id: "radiant-soul",
          target: "self",
          when: () => slug || count > 0,
          effect: () => ({ modifiers: { extraBonus: 0.4 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
