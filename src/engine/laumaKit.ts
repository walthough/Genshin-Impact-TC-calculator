import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks(3, 10);
export default {
  stats: ["atk", "em", "healingBonus"],
  actions: {
    ...attacks.actions,
    form: { label: "Spirit Envoy" },
    charged: { label: "Spiritcall Prayer during cooldown" },
    skill: { label: "Hymn of Hunting" },
    hold: { label: "Hymn of Eternal Rest" },
    pulse: { label: "Frostgrove Sanctuary attack" },
    burst: { label: "Pale Hymn" },
    reaction: { label: "Party Lunar-Bloom trigger" },
    damage: { label: "Party Bloom-family damage" },
  },
  fields: {
    gleam: countField("Ascendant Gleam", 0, 1),
    dew: countField("Verdant Dew", 0, 3),
    moon: countField("Moonridge Dew", 0, 3),
    skillAge: ageField("Skill cast"),
    shred: ageField("Previous Skill hit on target"),
    last: ageField("Last Sanctuary attack this cast"),
    burstAge: ageField("Burst cast"),
    used: countField("Conversion already used this Burst", 0, 1),
    song: countField("Moon Song stacks", 0, 3),
    songAge: ageField("Moon Song gain"),
    hymn: countField("Unspent Burst stacks", 0, 18),
    extra: countField("Unspent conversion stacks", 0, 18),
    extraAge: ageField("Conversion"),
    sixth: countField("Unspent C6 stacks", 0, 16),
    procs: countField("C6 procs this Sanctuary", 0, 8),
    sixthAge: ageField("Last C6 stack gain"),
    targets: { ...countField("Targets hit by party damage or Hold", 1), min: 1 },
    heal: ageField("Last Threads heal"),
    refund: ageField("Last C4 recovery"),
    active: countField("Lauma active for Sanctuary attack", 0, 1),
    lunar: { label: "Other Lunar-Bloom bonus (%)", initial: 0, min: 0 },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(action, n, "Dendro");
    const dew = action === "hold" ? Math.min(3, s.dew + s.moon) : 0;
    const hold = dew > 0,
      skill = action === "skill" || hold,
      burst = action === "burst";
    const age = skill ? 0 : s.skillAge,
      pulse = action === "pulse" && within(age, e.param6) && !within(s.last, 2);
    const sixth = pulse && kit.has(6) && s.procs < 8;
    const song = Math.min(
      3,
      (within(s.songAge, e.param7) ? s.song : 0) + dew,
    );
    const convert = burst || (hold && !s.used && within(s.burstAge, 15));
    const gained = (burst ? q.param1 : 0) + (convert ? song * q.param2 : 0);
    const priorSix =
      kit.has(6) && !skill && within(s.sixthAge, q.param5) ? s.sixth : 0;
    const available =
      (within(s.burstAge, q.param5) ? s.hymn : 0) +
      (within(s.extraAge, q.param5) ? s.extra : 0) +
      priorSix +
      gained;
    const normal = kit.has(6) && available > 0 && packets[0]?.kind === "normal";
    const spent = normal
      ? 1
      : hold || action === "damage"
        ? Math.min(available, s.targets)
        : 0;
    const a1 = kit.talent("passive1").unlocked && within(age, 20),
      a4 = kit.talent("passive2").unlocked;
    const gleam = !!s.gleam,
      bonus = gleam && kit.has(2) ? 0.4 : 0,
      elevation = gleam && kit.has(6) ? 0.25 : 0;
    const baseBonus = Math.min(0.14, s.em * 0.000175),
      flat = (q.param4 + (kit.has(2) ? 4 : 0)) * s.em;
    const threads =
      kit.has(1) && (within(age, 20) || burst || within(s.burstAge, 20));
    function lunar(label: string, coefficient: number, boost: boolean) {
      packets.push({
        ...talentHit(label, "proc", "Dendro", coefficient, "em"),
        direct: {
          event: { name: "Lunar-Bloom" },
          baseBonus,
          reactionBonus: bonus + s.lunar / 100,
          elevation,
          flat: boost ? flat : 0,
        },
      });
    }
    if (normal) {
      packets.pop();
      lunar("Converted normal", 1.5, true);
    }
    if (action === "charged")
      packets.push(
        talentHit("Spiritcall Prayer", "charged", "Dendro", n.param9),
      );
    if (skill)
      packets.push(
        talentHit(
          hold ? "Eternal Rest" : "Hunting",
          "skill",
          "Dendro",
          hold ? e.param2 : e.param1,
        ),
      );
    if (hold) lunar("Eternal Rest · Lunar", e.param3 * dew, spent > 0);
    if (pulse)
      packets.push({
        ...talentHit("Frostgrove Sanctuary", "skill", "Dendro", e.param4),
        additionalScaling: [{ stat: "em", coefficient: e.param5 }],
      });
    if (sixth) lunar("Sanctuary · Lunar", 1.85, false);
    const stamina = kit.has(1) ? 0.6 : 1;
    const facts: Fact[] = [
      { label: "Dew consumed", value: dew },
      { label: "Verdant Dew remaining", value: Math.max(0, s.dew - dew) },
      { label: "Moonridge Dew remaining", value: s.moon - Math.max(0, dew - s.dew) },
      { label: "Moon Song remaining", value: convert ? 0 : song },
      { label: "Pale Hymn gained", value: gained + (sixth ? 2 : 0) },
      { label: "Pale Hymn spent", value: spent },
      {
        label: "Pale Hymn remaining",
        value: available - spent + (sixth ? 2 : 0),
      },
      { label: "New stack lifetime", value: q.param5, unit: "s" },
      {
        label: "Bloom family flat per buffed target",
        value: (q.param3 + (kit.has(2) ? 5 : 0)) * s.em,
      },
      { label: "Lunar flat per buffed target", value: flat },
      {
        label: "Hydro and Dendro RES reduction after hit",
        value: skill || pulse || within(s.shred, e.param9) ? e.param8 * 100 : 0,
        unit: "%",
      },
      { label: "Bloom conversion", value: "Lunar-Bloom (+1 Moonsign)" },
      {
        label: "Party reaction CRIT",
        value: !a1
          ? "Inactive"
          : gleam
            ? "Lunar-Bloom +10% rate, +20% damage"
            : "Bloom, Hyperbloom, Burgeon 15% rate, 100% damage",
      },
      { label: "Party Lunar base increase", value: baseBonus * 100, unit: "%" },
      { label: "Party Lunar-Bloom bonus", value: bonus * 100, unit: "%" },
      {
        label: "Party Lunar-Bloom elevation",
        value: elevation * 100,
        unit: "%",
      },
      {
        label: "Active character healing",
        value:
          threads && action === "reaction" && !within(s.heal, 1.9)
            ? 5 * s.em * (1 + s.healingBonus / 100)
            : 0,
      },
      {
        label: "C4 Energy",
        value: pulse && kit.has(4) && !within(s.refund, 5) ? 4 : 0,
      },
      { label: "Skill cooldown", value: e.param10, unit: "s" },
      { label: "Burst cooldown", value: q.param6, unit: "s" },
      { label: "Burst cost", value: q.param7 },
    ];
    if (action === "form")
      facts.push(
        { label: "Movement stamina per second", value: n.param4 * stamina },
        { label: "Stamina per jump (up to two)", value: n.param5 * stamina },
        {
          label: "Maximum duration",
          value: n.param6 + (kit.has(1) ? 5 : 0),
          unit: "s",
        },
        {
          label: "Form cooldown",
          value: n.param7 * (1 - (a4 ? Math.min(0.2, s.em * 0.0002) : 0)),
          unit: "s",
        },
      );
    if (action === "charged")
      facts.push({ label: "Stamina cost", value: n.param8 });
    return {
      facts,
      packets,
      onField: action !== "pulse" || !!s.active,
      buffs: [
        kit.buff("passive2", {
          id: "skill",
          target: "self",
          kind: "skill",
          effect: () => ({
            modifiers: { extraBonus: Math.min(0.32, s.em * 0.0004) },
          }),
        }),
        kit.buff("passive1", {
          id: "lunar",
          target: "self",
          kind: "proc",
          when: () => gleam && a1,
          effect: () => ({ stats: { critRate: 0.1, critDamage: 0.2 } }),
        }),
        kit.buff("combat2", {
          id: "sanctuary",
          target: "team",
          when: ({ element, kind }) =>
            ["Hydro", "Dendro"].includes(element) &&
            (within(s.shred, e.param9) ||
              (kind === "proc" && (skill || pulse))),
          effect: () => ({ modifiers: { resReduction: e.param8 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
