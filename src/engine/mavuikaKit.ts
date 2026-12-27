import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = physicalAttacks([[1], [2, 2], [3, 3, 3], [4]], 7, [5]);
export default {
  stats: ["atk", "baseAtk"],
  actions: {
    ...attacks.actions,
    n5: { label: "Flamestrider Normal 5" },
    tap: { label: "Summon Ring" },
    hold: { label: "Summon Flamestrider" },
    leave: { label: "Leave the field" },
    switch: { label: "Switch form" },
    ring: { label: "Ring strike" },
    sprint: { label: "Sprint" },
    cycle: { label: "Charged cycle" },
    final: { label: "Charged finisher" },
    plunge: { label: "Flamestrider plunge" },
    scorch: { label: "Scorching Ring" },
    burst: { label: "Sunfell Slice" },
    normal: { label: "Party normal hit" },
    spend: { label: "Party Nightsoul spent in combat" },
    transfer: { label: "Transmission" },
    restore: { label: "Out of combat threshold" },
  },
  fields: {
    form: countField("Blessing (0 inactive, 1 Ring, 2 riding)", 0, 2),
    points: { label: "Current Nightsoul", initial: 0, min: 0, max: 120 },
    spirit: { label: "Fighting Spirit", initial: 100, min: 0, max: 200 },
    used: {
      label: "Spirit spent on prior Burst",
      initial: 100,
      min: 100,
      max: 200,
    },
    burstAge: ageField("Prior Burst"),
    swap: countField("Swapped since Burst", 0, 1),
    night: ageField("Nightsoul Burst"),
    last: ageField("Normal hit gain"),
    gain: ageField("Spirit gained"),
    spent: { label: "Points spent", initial: 0, min: 0 },
    fuel: countField("Phlogiston available at depletion", 0, 1),
    own: countField("Spent by Mavuika", 0, 1),
    atkBonus: {
      label: "ATK % already included in total ATK",
      initial: 0,
      min: 0,
    },
    away: countField("Off-field Ring hit", 0, 1),
    ringAge: ageField("Last Ring attack"),
    scorchAge: ageField("Last Scorching hit"),
    transferAge: ageField("Prior transmission"),
    restoreAge: ageField("Last C6 refill"),
  },
  evaluate(kit, a, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const skill = a === "tap" || a === "hold",
      burst = a === "burst" && s.spirit >= q.param9 / 2,
      transfer = a === "transfer" && !within(s.transferAge, 8);
    const leave = a === "leave";
    const crucible = burst || (!leave && !s.swap && within(s.burstAge, q.param2)),
      initialForm =
        burst || transfer || a === "hold"
          ? 2
          : a === "tap"
            ? 1
            : a === "switch" && s.form
              ? 3 - s.form
              : s.form;
    const riding = initialForm === 2,
      ring = initialForm === 1 && a === "ring" && !within(s.ringAge, e.param3),
      cap = kit.has(1) ? 120 : e.param13;
    const points = skill
      ? cap
      : transfer
        ? cap / 2
        : Math.min(
            cap,
            s.points +
              (burst ? 10 : 0) +
              (kit.has(6) &&
              riding &&
              a === "restore" &&
              s.points === 5 &&
              !within(s.restoreAge, 15)
                ? 80
                : 0),
          );
    const spend =
      a === "spend"
        ? s.own
          ? crucible
            ? 0
            : Math.min(s.spent, points)
          : s.spent
        : 0;
    const remaining = points - (s.own ? spend : 0);
    const depleted = s.own && spend > 0 && remaining === 0;
    const form = leave
      ? Number(initialForm !== 0 && remaining > 0)
      : depleted && !(riding && s.fuel)
        ? 0
        : initialForm;
    const bike = form === 2;
    const normal = /^n[1-5]$/.test(a),
      charge = a === "cycle" || a === "final";
    const used = burst ? s.spirit : s.used,
      age = burst ? 0 : s.burstAge;
    const bonus =
      kit.talent("passive2").unlocked && within(age, 20)
        ? kit.has(4)
          ? 0.002 * used + 0.1
          : 0.002 * used * (1 - age / 20)
        : 0;
    const base = kit.has(2) && form ? 200 : 0,
      shred = (form === 1 && kit.has(2)) || (bike && kit.has(6));
    const facts: Fact[] = [],
      packets = bike ? [] : attacks.packets(a, n, facts);
    if (skill) packets.push(talentHit("Armaments", "skill", "Pyro", e.param1));
    if (ring) {
      packets.push(talentHit("Ring", "skill", "Pyro", e.param2));
      if (kit.has(6)) packets.push(talentHit("Crash", "skill", "Pyro", 2));
    }
    if (bike) {
      if (normal)
        packets.push(
          talentHit(
            "Flamestrider " + a,
            "normal",
            "Pyro",
            e["param" + (Number(a[1]) + 3)] +
              (crucible ? q.param4 * used : 0) +
              (kit.has(2) ? 0.6 : 0),
          ),
        );
      if (charge)
        packets.push(
          talentHit(
            "Flamestrider charge",
            "charged",
            "Pyro",
            (a === "cycle" ? e.param10 : e.param11) +
              (crucible ? q.param5 * used : 0) +
              (kit.has(2) ? 0.9 : 0),
          ),
        );
      if (a === "sprint")
        packets.push(talentHit("Sprint", "skill", "Pyro", e.param9));
      if (a === "plunge")
        packets.push(
          talentHit("Flamestrider plunge", "plunge", "Pyro", e.param12),
        );
      if (kit.has(6) && a === "scorch" && !within(s.scorchAge, 3))
        packets.push(talentHit("Scorching Ring", "skill", "Pyro", 5));
    }
    if (burst)
      packets.push(
        talentHit(
          "Sunfell Slice",
          "burst",
          "Pyro",
          q.param1 + used * q.param3 + (kit.has(2) ? 1.2 : 0),
        ),
      );
    const gain =
      (spend * q.param6 +
        ((a === "normal" || packets[0]?.kind === "normal") &&
        !within(s.last, 0.1)
          ? q.param7
          : 0)) *
      (kit.has(1) ? 1.25 : 1);
    const atk =
      (kit.talent("passive1").unlocked && within(s.night, 10) ? 0.3 : 0) +
      (kit.has(1) && within(s.gain, 8) ? 0.4 : 0);
    facts.push(
      { label: "Form", value: ["Inactive", "Ring", "Flamestrider"][form] },
      { label: "Nightsoul", value: remaining },
      {
        label: "Fighting Spirit",
        value: burst ? 0 : Math.min(q.param9, s.spirit + gain),
      },
      {
        label: "Crucible remaining",
        value: crucible ? q.param2 - age : 0,
        unit: "s",
      },
      { label: "Active DMG bonus", value: 100 * bonus, unit: "%" },
      { label: "DEF reduction", value: shred ? 20 : 0, unit: "%" },
      { label: "Base ATK", value: s.baseAtk + base },
      { label: "Skill cooldown", value: e.param14, unit: "s" },
      { label: "Burst cooldown", value: q.param8, unit: "s" },
      { label: "Transmission cooldown", value: 8, unit: "s" },
    );
    return {
      packets,
      facts,
      onField: !leave && !(ring && s.away),
      buffs: [
        kit.buff("combat2", {
          id: "armaments",
          target: "self",
          effect: () => ({
            stats: { atkPct: atk, atk: base * (1 + atk + s.atkBonus / 100) },
            modifiers: { defReduction: shred ? 0.2 : 0 },
          }),
        }),
        kit.buff("passive2", {
          id: "kiongozi",
          target: "active",
          effect: () => ({ modifiers: { extraBonus: bonus } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
