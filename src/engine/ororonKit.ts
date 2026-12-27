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
const attacks = standardAttacks(3, 6);
export default {
  stats: ["atk", "baseAtk"],
  actions: {
    ...attacks.actions,
    jump: { label: "Hold jump" },
    swap: { label: "Nightsoul Transmission" },
    airAim: { label: "Enter airborne Aiming Mode" },
    aim: { label: "Aimed shot" },
    charged: { label: "Electro arrow" },
    skill: { label: "Spirit Orb" },
    burst: { label: "Dark Voices Echo" },
    wave: { label: "One soundwave" },
    night: { label: "Party Nightsoul Burst" },
    ally: { label: "Other member Hydro or Electro hit" },
    reaction: { label: "Electro-Charged or Lunar-Charged damage" },
    aligned: { label: "Another character's Nightsoul damage" },
    attack: { label: "Active ally normal, charged or plunge hit" },
  },
  fields: {
    flight: aimedFlight,
    area: countField("In Natlan Phlogiston area", 0, 1),
    airborne: countField("Currently airborne", 0, 1),
    transmission: ageField("Last party Transmission"),
    mavuika: countField("Mavuika party cooldown reduction", 0, 1),
    phlogiston: { label: "Available Phlogiston", initial: 0, min: 0 },
    stamina: { label: "Available Stamina", initial: 75, min: 0 },
    aimFuel: {
      label: "Observed airborne aim Phlogiston spent",
      initial: 0,
      min: 0,
    },
    aimStamina: {
      label: "Observed airborne aim Stamina spent",
      initial: 0,
      min: 0,
    },
    emptyStack: countField("Observed C6 stack on targetless Burst", 0, 1),
    weakPoint: countField("Arrow weak point", 0, 1),
    targets: countField("Available targets", 1),
    points: countField("Prior Nightsoul points", 0, 80),
    skillAge: ageField("Skill cast"),
    simultaneous: countField(
      "Also qualifying ally Hydro/Electro hit on trigger",
      0,
      1,
    ),
    gainFirst: countField("Resolve simultaneous gain before Hypersense", 0, 1),
    gains: countField("Prior gains this cast", 0, 10),
    gainAge: ageField("Last ally hit gain"),
    last: ageField("Prior A1 Hypersense"),
    mark: ageField("Orb hit on this target"),
    sigil: ageField("Aspect Sigil"),
    refunds: countField("Prior Sigil refunds", 0, 3),
    refund: ageField("Last Sigil refund"),
    burstAge: ageField("Burst cast"),
    unique: countField("Distinct targets already hit by Burst"),
    active: countField("Ororon active during wave or trigger", 0, 1),
    first: ageField("C6 stack one"),
    second: ageField("C6 stack two"),
    third: ageField("C6 stack three"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(action, n, "Physical"),
      facts: Fact[] = [];
    const skill = action === "skill",
      burst = action === "burst",
      wave = action === "wave",
      trigger = action === "aligned" || action === "reaction";
    const onField =
      action === "attack" ? false : wave || trigger ? !!s.active : true;
    const a1 = kit.talent("passive1").unlocked,
      a4 = kit.talent("passive2").unlocked;
    const gain =
      (action === "ally" || (trigger && !!s.simultaneous)) &&
      within(s.skillAge, 15) &&
      s.gains < 10 &&
      !within(s.gainAge, 0.3);
    const before = gain && s.gainFirst ? Math.min(80, s.points + 5) : s.points;
    const proc =
      a1 && trigger && s.targets > 0 && before >= 10 && !within(s.last, 1.8);
    const extra = a1 && burst && kit.has(6);
    const stackGain = proc || (extra && (s.targets > 0 || !!s.emptyStack));
    if (action === "swap") {
      const cd = s.mavuika ? 8 : 10;
      const remaining = within(s.transmission, cd) ? cd - s.transmission : 0;
      const leap = s.area && s.airborne && !remaining;
      facts.push(
        { label: "Transmission leap", value: leap ? "Yes" : "No" },
        {
          label: "Party Transmission cooldown remaining",
          value: leap ? cd : remaining,
          unit: "s",
        },
      );
    }
    if (action === "jump" || action === "airAim") {
      const aiming = action === "airAim";
      const high = s.area && s.phlogiston >= 5;
      if (aiming && (!s.airborne || (!s.aimFuel && !s.aimStamina)))
        facts.push({
          label: "Airborne aim",
          value: !s.airborne
            ? "Requires being airborne"
            : "Enter observed expenditure",
        });
      else {
        if (!aiming && s.area && s.phlogiston > 0 && !high)
          throw new RangeError("Jump with partial Phlogiston is unverified");
        const fuel = aiming ? s.aimFuel : high ? 5 : 0;
        const stamina = aiming ? s.aimStamina : high ? 0 : 75;
        if (fuel > (s.area ? s.phlogiston : 0) || stamina > s.stamina)
          throw new RangeError("Insufficient available Phlogiston or Stamina");
        facts.push(
          { label: "Phlogiston spent", value: fuel },
          { label: "Stamina spent", value: stamina },
        );
      }
    }
    const points = a1
      ? Math.min(
          80,
          before +
            (action === "night" ? 40 : gain && !s.gainFirst ? 5 : 0) -
            (proc ? 10 : 0),
        )
      : 0;
    const stacks =
      kit.has(6) && a1
        ? [s.first, s.second, s.third].filter((age) => within(age, 9)).length
        : 0;
    const live = within(s.burstAge, q.param3);
    if (action === "aim" || action === "charged") {
      const charged = action === "charged";
      packets.push(
        aimedArrow(
          s,
          "Aimed shot",
          charged ? "Electro" : "Physical",
          charged ? n.param5 : n.param4,
        ),
      );
    }
    const basic = action === "attack" || packets.length > 0;
    const refund =
      basic &&
      a4 &&
      within(s.sigil, 15) &&
      s.refunds < 3 &&
      !within(s.refund, 1);
    if (skill) {
      if (s.targets)
        packets.push(talentHit("Spirit Orb", "skill", "Electro", e.param1));
      facts.push(
        {
          label: "Distinct Orb hits",
          value: Math.min(s.targets, kit.has(1) ? 5 : 3),
        },
        { label: "Skill cooldown", value: e.param2, unit: "s" },
        { label: "Sigil granted", value: s.targets && a4 ? 15 : 0, unit: "s" },
        {
          label: "Nighttide granted per target",
          value: s.targets && kit.has(1) ? 12 : 0,
          unit: "s",
        },
      );
    }
    if (burst) {
      if (s.targets)
        packets.push(talentHit("Ritual", "burst", "Electro", q.param1));
      facts.push(
        { label: "Oculus duration", value: q.param3, unit: "s" },
        { label: "Burst cooldown", value: q.param4, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      );
    }
    if (wave && live)
      packets.push(talentHit("Soundwave", "burst", "Electro", q.param2));
    if ((proc || extra) && s.targets)
      packets.push(
        talentHit("Hypersense", "proc", "Electro", extra ? 3.2 : 1.6),
      );
    facts.push(
      { label: "Nightsoul points", value: points },
      {
        label: "Ally gains this cast",
        value:
          a1 && !skill && within(s.skillAge, 15) ? s.gains + Number(gain) : 0,
      },
      {
        label: "Blessing remaining",
        value: a1 ? (proc ? 6 : within(s.last, 6) ? 6 - s.last : 0) : 0,
        unit: "s",
      },
      {
        label: "Hypersense targets",
        value: proc || extra ? Math.min(4, s.targets) : 0,
      },
      {
        label: "Ororon Energy restored",
        value: burst && kit.has(4) ? 8 : refund ? 3 : 0,
      },
      { label: "Ally Energy restored", value: refund && !onField ? 3 : 0 },
      {
        label: "Oculus rotation speed",
        value: kit.has(4) ? 125 : 100,
        unit: "%",
      },
      {
        label: "Active ATK after action",
        value: 10 * Math.min(3, stacks + Number(kit.has(6) && stackGain)),
        unit: "%",
      },
    );
    return {
      packets,
      facts,
      onField,
      buffs: [
        kit.buff(1, {
          id: "nighttide",
          target: "self",
          kind: "proc",
          when: () => within(s.mark, 12),
          effect: () => ({ modifiers: { extraBonus: 0.5 } }),
        }),
        kit.buff(2, {
          id: "supersense",
          target: "self",
          element: "Electro",
          when: () => burst || live,
          effect: ({ kind }) => ({
            modifiers: {
              extraBonus:
                0.08 *
                Math.min(
                  4,
                  1 + (burst ? (kind === "proc" ? s.targets : 0) : s.unique),
                ),
            },
          }),
        }),
        kit.buff(6, {
          id: "springs",
          target: "active",
          effect: () => ({ stats: { atkPct: 0.1 * stacks } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
