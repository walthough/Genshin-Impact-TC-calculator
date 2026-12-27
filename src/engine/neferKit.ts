import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
} from "./characterCombatDefinition";
const attacks = standardAttacks([[1], [2], [3, 3], [4]], 8);
const veils = ["first", "second", "third", "fourth", "fifth"];
export default {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    charged: { label: "Slither release or Phantasm Performance" },
    skill: { label: "Shadow Dance" },
    burst: { label: "Sacred Vow" },
  },
  fields: {
    dance: ageField("Skill cast"),
    used: countField("Performances this cast", 0, 3),
    cancel: countField("Dash cancel before Nefer’s second hit", 0, 1),
    dew: countField("Verdant Dew", 0, 3),
    slither: { label: "Slither seconds", initial: 0, min: 0, max: 2.5 },
    gleam: countField("Ascendant Gleam", 0, 1),
    seeds: countField("Additional live seeds without ages", 0, 5),
    lifetime: { label: "Measured seed lifetime (s)", initial: 0, min: 0 },
    ...Object.fromEntries(
      veils.map((_, i) => [
        "seed" + (i + 1),
        ageField("Nearby seed " + (i + 1)),
      ]),
    ),
    ...Object.fromEntries(
      veils.map((k, i) => [k, ageField("Veil " + (i + 1))]),
    ),
    full: ageField("Veil cap reached or refreshed"),
    bloom: ageField("Last Lunar-Bloom"),
    near: countField("Target nearby", 1, 1),
    exit: ageField("Target left range or dance ended"),
    lunar: { label: "Other Lunar-Bloom bonus (%)", initial: 0, min: 0 },
  },
  evaluate(kit, a, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(a, n, "Dendro");
    const skill = a === "skill",
      burst = a === "burst",
      charged = a === "charged";
    const live = skill || (within(s.dance, e.param4) && s.used < e.param3);
    const performance = charged && live && s.dew >= 1;
    const enabled = kit.talent("passive1").unlocked && !!s.gleam;
    const cap = kit.has(2) ? 5 : 3;
    const prior = enabled
      ? veils.slice(0, cap).filter((k) => within(s[k], kit.has(2) ? 14 : 9))
          .length
      : 0;
    const ages = [s.seed1, s.seed2, s.seed3, s.seed4, s.seed5];
    if (!s.lifetime && ages.some((age) => age >= 0))
      throw new RangeError("Enter a measured lifetime for timed seeds");
    const nearby =
      s.seeds + ages.filter((age) => within(age, s.lifetime)).length;
    if (nearby > 5) throw new RangeError("At most five live seeds");
    const gain = enabled ? (charged ? nearby : skill && kit.has(2) ? 2 : 0) : 0;
    const stacks = Math.min(cap, prior + gain);
    const emBonus =
      enabled && (within(s.full, 8) || (gain > 0 && stacks === cap))
        ? kit.has(2)
          ? 200
          : 100
        : 0;
    const em = s.em + emBonus,
      baseBonus = Math.min(0.14, 0.000175 * em);
    const shred =
      kit.has(4) && ((live && s.near) || within(s.exit, 4.5)) ? 0.2 : 0;
    const mult = performance ? 1 + 0.08 * stacks : 1;
    function mixed(
      label: string,
      kind: "charged" | "skill" | "burst",
      atk: number,
      mastery: number,
    ) {
      packets.push({
        ...talentHit(label, kind, "Dendro", atk * mult),
        additionalScaling: [{ stat: "em", coefficient: mastery * mult }],
      });
    }
    function lunar(label: string, ratio: number) {
      packets.push({
        ...talentHit(label, "charged", "Dendro", ratio * mult, "em"),
        direct: {
          event: { name: "Lunar-Bloom" },
          baseBonus,
          reactionBonus: s.lunar / 100,
          flat: kit.has(1) ? 0.6 * em * mult : 0,
          elevation: kit.has(6) && s.gleam ? 0.15 : 0,
        },
      });
    }
    if (skill) mixed("Senet", "skill", e.param1, e.param2);
    if (charged && !performance)
      packets.push(talentHit("Slither", "charged", "Dendro", n.param5));
    if (performance) {
      mixed("Nefer 1", "charged", e.param5, e.param6);
      if (!s.cancel) {
        if (kit.has(6)) lunar("Nefer 2", 0.85);
        else mixed("Nefer 2", "charged", e.param7, e.param8);
      }
      lunar("Shade 1", e.param9);
      lunar("Shade 2", e.param10);
      lunar("Shade 3", e.param11);
      if (kit.has(6)) lunar("Afterimage", 1.2);
    }
    if (burst) {
      mixed("Vow 1", "burst", q.param1, q.param2);
      mixed("Vow 2", "burst", q.param3, q.param4);
    }
    return {
      packets,
      facts: [
        {
          label: "Performances left",
          value: live
            ? e.param3 - (skill ? 0 : s.used + Number(performance))
            : 0,
        },
        { label: "Verdant Dew left", value: s.dew - Number(performance) },
        {
          label: "Stamina cost",
          value: charged
            ? s.slither * n.param6 +
              (performance ? 0 : live ? n.param11 : n.param7)
            : 0,
        },
        { label: "Seeds absorbed", value: charged ? gain : 0 },
        { label: "Seeds left", value: enabled && !charged ? nearby : 0 },
        { label: "Veils left", value: burst ? 0 : stacks },
        { label: "EM gain", value: emBonus },
        {
          label: "Seed conversion remaining",
          value: enabled
            ? skill
              ? 15
              : within(s.dance, 15)
                ? 15 - s.dance
                : 0
            : 0,
          unit: "s",
        },
        { label: "Lunar-Bloom base bonus", value: 100 * baseBonus, unit: "%" },
        {
          label: "Slither Dew provision",
          value:
            kit.talent("passive2").unlocked && live && within(s.bloom, 5)
              ? 100 + Math.min(50, Math.max(0, em - 500) * 0.1)
              : 0,
          unit: "%",
        },
        {
          label: "Dew rate bonus",
          value: kit.has(4) && live ? 25 : 0,
          unit: "%",
        },
        { label: "Dendro RES reduction", value: 100 * shred, unit: "%" },
        { label: "Skill charges", value: 2 },
        { label: "Charge cooldown", value: e.param12, unit: "s" },
        { label: "Burst cooldown", value: q.param6, unit: "s" },
        { label: "Energy cost", value: q.param7 },
      ],
      buffs: [
        kit.buff("passive1", {
          id: "veils",
          target: "self",
          effect: () => ({ stats: { em: emBonus } }),
        }),
        kit.buff("combat3", {
          id: "vow",
          target: "self",
          kind: "burst",
          effect: () => ({ modifiers: { extraBonus: stacks * q.param5 } }),
        }),
        kit.buff(4, {
          id: "dance",
          target: "self",
          effect: () => ({ modifiers: { resReduction: shred } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
