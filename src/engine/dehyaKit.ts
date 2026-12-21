import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks(4, 9);
export default {
  stats: ["atk", "baseHp", "hp", "hpPercent", "healingBonus"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged cycle" },
    finish: { label: "Charged finisher" },
    skill: { label: "Molten Inferno" },
    field: { label: "Opponent damaged in Sanctum" },
    incoming: { label: "Active character attacked inside Sanctum" },
    blood: { label: "Redmane’s Blood payment" },
    burst: { label: "Leonine Bite" },
    fist: { label: "Flame-Mane’s Fist" },
    drive: { label: "Incineration Drive at Burst end" },
    recover: { label: "Low HP check" },
    regen: { label: "A4 follow-up heal" },
  },
  fields: {
    age: ageField("Sanctum elapsed time excluding Burst storage"),
    moved: countField("Ranging Flame already used (1 yes)", 0, 1),
    last: ageField("Previous coordinated hit"),
    enhanced: countField("Unspent C2 attack bonus (1 yes)", 0, 1),
    stored: { label: "Outstanding Redmane damage", initial: 0, min: 0 },
    damage: {
      label: "Incoming damage after shielding, or gross Blood payment",
      initial: 1000,
      min: 0,
    },
    corrosion: countField("Corrosion (1 yes)", 0, 1),
    shield: {
      label: "Shield absorption available to Dehya for Blood payment",
      initial: 0,
      min: 0,
    },
    gold: ageField("Since Gold-Forged Form granted"),
    retrieve: ageField("Since last successful A1 damage reduction trigger"),
    heal: ageField("Previous A4 activation"),
    tick: {
      label: "A4 heal number (every 2s)",
      initial: 1,
      min: 1,
      max: 5,
      step: 1,
    },
    burstAge: ageField("Elapsed Burst time"),
    barrage: ageField("Roaring Barrage delay after fist"),
    refund: ageField("Previous C4 restoration"),
    crit: countField("Selected fist crits (1 yes)", 0, 1),
    stacks: countField("Prior C6 triggers this Burst", 0, 4),
    previous: ageField("Last C6 trigger"),
    day: countField(
      "Daytime outdoors outside excluded instances (1 yes)",
      0,
      1,
    ),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];
    const hp = s.hp + (kit.has(1) ? 0.2 * s.baseHp : 0),
      healing = hp * (1 + s.healingBonus / 100);
    const stacks = kit.has(6) ? s.stacks : 0;
    const duration = q.param5 + 0.5 * stacks;
    const cast = action === "burst",
      drive = action === "drive",
      active = cast || (!drive && within(s.burstAge, duration));
    const fist = action === "fist" && active;
    const remaining = within(s.age, e.param7 + (kit.has(2) && s.moved ? 6 : 0))
      ? e.param7 + (kit.has(2) && s.moved ? 6 : 0) - s.age
      : 0;
    const field = !active && remaining > 0;
    const skill = action === "skill" && !active,
      initial = skill && !field,
      move = skill && field && !s.moved;
    const proc = action === "field" && field && !within(s.last, 2.5);
    const packets = active ? [] : attacks.packets(action, n, "Physical");
    if (!active && (action === "spin" || action === "finish")) {
      packets.push(
        talentHit(
          "Charged slash",
          "charged",
          "Physical",
          action === "spin" ? n.param5 : n.param6,
        ),
      );
      facts.push(
        { label: "Stamina per second", value: n.param7 },
        { label: "Maximum duration", value: n.param8, unit: "s" },
      );
    }
    if (initial || move || proc) {
      packets.push({
        ...talentHit(
          proc ? "Sanctum" : move ? "Ranging Flame" : "Indomitable Flame",
          "skill",
          "Pyro",
          proc ? e.param3 : move ? e.param2 : e.param1,
        ),
        additionalScaling: [
          {
            stat: "hp",
            coefficient: (proc ? e.param4 : 0) + (kit.has(1) ? 0.036 : 0),
          },
        ],
      });
      if (initial)
        facts.push({ label: "Cooldown", value: e.param8, unit: "s" });
      if (proc) facts.push({ label: "Pyro particles", value: 1 });
    }
    const a1 = kit.talent("passive1").unlocked;
    const retrieve =
      a1 && (move || (cast && remaining > 0)) && !within(s.retrieve, 2);
    const gold = a1 && ((initial && !within(s.gold, 18)) || within(s.gold, 9));
    const protectedNow = field || initial;
    facts.push(
      { label: "Max HP", value: hp },
      {
        label: "Sanctum remaining including stored time",
        value: initial ? e.param7 : remaining + (move && kit.has(2) ? 6 : 0),
        unit: "s",
      },
      {
        label: "Interruption resistance",
        value: active
          ? "Lioness"
          : protectedNow
            ? gold
              ? "Gold-Forged"
              : "Sanctum"
            : "None",
      },
      {
        label: "Redmane reduction",
        value: retrieve || (a1 && within(s.retrieve, 6)) ? 60 : 0,
        unit: "%",
      },
      { label: "Movement speed bonus", value: s.day ? 10 : 0, unit: "%" },
    );
    if (action === "incoming") {
      const limit = e.param6 * hp;
      const transfer =
        field && !s.corrosion && s.stored < limit ? s.damage * e.param5 : 0;
      facts.push(
        { label: "Immediate damage", value: s.damage - transfer },
        { label: "New damage over 10s", value: transfer },
        { label: "Outstanding damage", value: s.stored + transfer },
        { label: "Mitigation cutoff", value: limit },
      );
    }
    facts.push({
      label: "C2 bonus pending",
      value:
        kit.has(2) &&
        !initial &&
        !proc &&
        remaining > 0 &&
        (s.enhanced || (action === "incoming" && field && !s.corrosion))
          ? "Yes"
          : "No",
    });
    if (action === "blood")
      facts.push({
        label: "HP lost",
        value: Math.max(
          0,
          s.damage * (a1 && within(s.retrieve, 6) ? 0.4 : 1) - s.shield,
        ),
      });
    if (action === "recover" || action === "regen") {
      const start = action === "recover";
      const valid = start ? s.hpPercent < 40 && !within(s.heal, 20) : true;
      facts.push({
        label: "Self healing",
        value:
          kit.talent("passive2").unlocked && valid
            ? healing * (start ? 0.2 : 0.06)
            : 0,
      });
      if (!start)
        facts.push({
          label: "Time after activation",
          value: 2 * s.tick,
          unit: "s",
        });
    }
    if (cast)
      facts.push(
        { label: "Cooldown", value: q.param6, unit: "s" },
        { label: "Energy cost", value: q.param7 },
      );
    if (fist || drive) {
      packets.push({
        ...talentHit(
          fist ? "Fist" : "Incineration Drive",
          "burst",
          "Pyro",
          fist ? q.param1 : q.param3,
        ),
        additionalScaling: [
          {
            stat: "hp",
            coefficient: (fist ? q.param2 : q.param4) + (kit.has(1) ? 0.06 : 0),
          },
        ],
      });
      const refund = kit.has(4) && !within(s.refund, 0.2);
      facts.push(
        { label: "Energy restored", value: refund ? 1.5 : 0 },
        { label: "Self healing", value: refund ? 0.025 * healing : 0 },
      );
      if (fist)
        facts.push({
          label: "Next fist accelerated",
          value: within(s.barrage, 0.4) ? "Yes" : "No",
        });
    }
    const extend =
      fist && kit.has(6) && s.crit && !within(s.previous, 0.2) && stacks < 4;
    facts.push({
      label: "Burst duration after action",
      value: cast ? q.param5 : duration + (extend ? 0.5 : 0),
      unit: "s",
    });
    return {
      packets,
      facts,
      buffs: [
        kit.buff(1, {
          id: "sands",
          target: "self",
          effect: () => ({ stats: { hpPct: 0.2 } }),
        }),
        kit.buff(2, {
          id: "blades",
          target: "self",
          when: () => proc && !!s.enhanced,
          effect: () => ({ modifiers: { extraBonus: 0.5 } }),
        }),
        kit.buff(6, {
          id: "claws",
          target: "self",
          kind: "burst",
          effect: () => ({
            stats: { critRate: 0.1, critDamage: stacks * 0.15 },
          }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
