import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks(3, 6);
export default {
  stats: ["baseAtk", "atk"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Throw Jumpy Dumpty" },
    bounce: { label: "Bomb bounce" },
    mine: { label: "Mine hit" },
    burst: { label: "Cast Sparks and Splash" },
    spark: { label: "One Burst hit" },
    swap: { label: "Swap out" },
    end: { label: "Burst expires on field" },
  },
  fields: {
    homework: countField("Witch homework complete", 0, 1),
    hexerei: countField("Second Hexerei present", 0, 1),
    sparks: countField("Explosive Sparks held", 0, 3),
    lastRoll: ageField("Previous successful Spark roll"),
    misses: countField("Failed C1 attempts since last proc", 0, 12),
    gain: countField("Successful A1 roll (50%)", 0, 1),
    keep: countField("C6 saves Spark (50%)", 0, 1),
    early: countField("C6 early strike roll (40%)", 0, 1),
    critical: countField("Charged hit crits", 0, 1),
    normalBadge: ageField("Normal Badge"),
    skillBadge: ageField("Skill Badge"),
    burstBadge: ageField("Burst Badge"),
    index: { label: "Bounce number", initial: 1, min: 1, max: 3, step: 1 },
    burstAge: ageField("Burst cast"),
    left: countField("Already swapped since cast", 0, 1),
    proc: countField("C1 triggered by selected input", 0, 1),
    previous: ageField("Previous C1 trigger"),
    shred: ageField("Previous qualifying C2 hit"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(action, n, "Pyro"),
      facts: Fact[] = [];
    const upgraded = !!s.homework,
      rite = upgraded && !!s.hexerei;
    const a1 = kit.talent("passive1").unlocked;
    const cap = a1 ? (upgraded ? 3 : 1) : 0;
    if (s.sparks > cap) throw new Error("Too many Explosive Sparks");
    const normal = action.startsWith("n"),
      charged = action === "charged",
      skill = action === "skill",
      bounce = action === "bounce",
      mine = action === "mine",
      burst = action === "burst",
      end = action === "end";
    const active = !s.left && within(s.burstAge, q.param5);
    const auto =
      normal &&
      rite &&
      active &&
      (action === "n3" || (kit.has(6) && !!s.early));
    const use = (charged || auto) && s.sparks > 0;
    const badges = rite
      ? [
          normal || within(s.normalBadge, 20),
          within(s.skillBadge, 20),
          within(s.burstBadge, 20),
        ].filter(Boolean).length
      : 0;
    if (charged || use) {
      packets.push(
        talentHit(
          use ? "Boom-Boom Strike" : "Charged attack",
          "charged",
          "Pyro",
          n.param4 * (use ? [1, 1.15, 1.3, 1.5][badges] : 1),
        ),
      );
      facts.push(
        { label: "Stamina cost", value: use ? 0 : n.param5 },
        {
          label: "Energy per party member",
          value: kit.talent("passive2").unlocked && s.critical ? 2 : 0,
        },
      );
    }
    if (skill)
      facts.push(
        { label: "Charges", value: 2 },
        { label: "Cooldown", value: e.param6, unit: "s" },
        { label: "Mine duration", value: e.param5, unit: "s" },
      );
    if (mine || bounce)
      packets.push(
        talentHit(
          mine ? "Mine" : "Bounce",
          "skill",
          "Pyro",
          mine ? e.param4 : e["param" + s.index],
        ),
      );
    if (burst)
      facts.push(
        { label: "Duration", value: q.param5, unit: "s" },
        { label: "Energy cost", value: q.param3 },
        { label: "Cooldown", value: q.param2, unit: "s" },
      );
    if (action === "spark" && active)
      packets.push(talentHit("Burst spark", "burst", "Pyro", q.param1));
    const explosion =
      kit.has(4) &&
      ((action === "swap" && active) || (end && upgraded && !s.left));
    if (explosion) packets.push(talentHit("Explosion", "proc", "Pyro", 5.55));
    const attempt = kit.has(1) && (normal || charged || skill || burst);
    const c1 = attempt && (s.proc || s.misses === 12);
    if (attempt)
      facts.push(
        { label: "C1 chance", value: Math.min(100, 10 + 8 * s.misses), unit: "%" },
        { label: "C1 failures after input", value: c1 ? 0 : s.misses + 1 },
      );
    if (c1) packets.push(talentHit("Chain spark", "burst", "Pyro", q.param4));
    const gain =
      (upgraded && (skill || burst)) ||
      ((normal || bounce || mine) && !!s.gain && !within(s.lastRoll, 4));
    const spend = use && !(kit.has(6) && rite && s.keep);
    const pyro = burst || (end && !s.left) || within(s.burstAge, 25);
    const elapsed = end && !s.left ? q.param5 : active ? s.burstAge : 0;
    facts.push(
      {
        label: "Sparks remaining",
        value: Math.min(cap, s.sparks + Number(gain) - Number(spend)),
      },
      {
        label: "DEF reduction after hit",
        value:
          kit.has(2) && (mine || (upgraded && bounce) || within(s.shred, 10))
            ? 23
            : 0,
        unit: "%",
      },
      {
        label: "Other member Energy through event",
        value: kit.has(6) && !burst ? 3 * Math.floor(elapsed / 3) : 0,
      },
      {
        label: "Other member Pyro bonus",
        value: kit.has(6) && pyro ? 10 : 0,
        unit: "%",
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "spark",
          target: "self",
          when: (c) => use && c.kind === "charged",
          effect: () => ({ modifiers: { extraBonus: 0.5 } }),
        }),
        kit.buff(1, {
          id: "chain",
          target: "self",
          when: (c) =>
            upgraded &&
            (within(s.previous, 12) || (!!c1 && c.kind === "burst")),
          effect: () => ({ stats: { atkPct: 0.6 } }),
        }),
        kit.buff(2, {
          id: "frags",
          target: "team",
          when: () => within(s.shred, 10),
          effect: () => ({ modifiers: { defReduction: 0.23 } }),
        }),
        kit.buff(4, {
          id: "blast",
          target: "self",
          when: () => end && explosion,
          effect: () => ({ modifiers: { extraBonus: 1 } }),
        }),
        kit.buff(6, {
          id: "delight",
          target: "self",
          when: () => pyro,
          effect: () => ({ modifiers: { extraBonus: upgraded ? 0.5 : 0.1 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
