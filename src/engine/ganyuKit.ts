import {
  aimedArrow,
  aimedFlight,
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(6, 11);
export default {
  stats: ["atk", "hp"],
  actions: {
    ...attacks.actions,
    aim: { label: "Aimed Shot" },
    charge: { label: "Charge level 1" },
    arrow: { label: "Frostflake Arrow and Bloom" },
    bloom: { label: "Bloom only (arrow missed)" },
    skill: { label: "Trail of the Qilin" },
    lotus: { label: "Ice Lotus explosion" },
    shard: { label: "Celestial Shower shard" },
    targeting: { label: "Next Shower drop against enemy 1" },
  },
  fields: {
    flight: aimedFlight,
    previous: ageField("Previous Frostflake release"),
    shred: ageField("Previous Frostflake hit on target"),
    lotusAge: ageField("Unused C6 Skill cast"),
    fieldAge: ageField("Inside own Shower at cast or release, field age"),
    exposure: ageField("Target time in Shower at hit or exit"),
    exit: ageField("Since target left Shower"),
    weak: countField("Arrow hits weak point (0 or 1)", 0, 1),
    enemies: countField("Enemies in Shower (IDs 1 through N)", 1),
    oldest: countField("Target four drops ago (0 for none)"),
    older: countField("Target three drops ago (0 for none)"),
    previousTwo: countField("Target two drops ago (0 for none)"),
    latest: countField("Last drop target (0 for none)"),
    pick: {
      label: "Random choice among eligible IDs in ascending order",
      initial: 1,
      min: 1,
      step: 1,
    },
    splash: countField("Other placement hits enemy 1 via AoE", 0, 1),
    dodge: countField("Enemy 1 evades a direct drop", 0, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets = attacks.packets(action, n, "Physical");
    const frost = action === "arrow" || action === "bloom";
    if (["aim", "charge", "arrow"].includes(action))
      packets.push(
        aimedArrow(
          s,
          "Arrow",
          action === "aim" ? "Physical" : "Cryo",
          action === "aim"
            ? n.param7
            : action === "charge"
              ? n.param8
              : n.param9,
          s.weak,
        ),
      );
    if (frost) {
      packets.push(talentHit("Bloom", "charged", "Cryo", n.param10));
      facts.push(
        { label: "Energy restored", value: kit.has(1) ? 2 : 0 },
        {
          label: "Instant shot consumed",
          value: Number(kit.has(6) && within(s.lotusAge, 30)),
        },
      );
    }
    if (action === "skill" || action === "lotus") {
      packets.push(
        talentHit(
          action === "skill" ? "Cast" : "Explosion",
          "skill",
          "Cryo",
          e.param2,
        ),
      );
      facts.push(
        { label: "Lotus HP", value: e.param1 * s.hp },
        { label: "Taunt duration", value: e.param3, unit: "s" },
        { label: "Charge recovery", value: e.param4, unit: "s" },
        { label: "Charges", value: kit.has(2) ? 2 : 1 },
      );
    }
    if (action === "shard" || action === "targeting") {
      let hit = true;
      if (action === "targeting") {
        if (!s.enemies)
          throw new RangeError("Shower targeting requires at least one enemy");
        const history = [s.oldest, s.older, s.previousTwo, s.latest];
        const blocked = history.filter(Boolean).sort((a, b) => a - b);
        if (
          blocked.some((id) => id > s.enemies) ||
          new Set(blocked).size !== blocked.length
        )
          throw new RangeError(
            "Use distinct enemy IDs in the field or 0 for untargeted drops",
          );
        const eligible = s.enemies - blocked.length;
        if (eligible && s.pick > eligible)
          throw new RangeError("Random choice exceeds eligible enemies");
        // Skip blocked IDs without allocating a list proportional to enemy count.
        let target = eligible ? s.pick : 0;
        for (const id of blocked) if (id <= target) target++;
        hit = target === 1 ? !s.dodge : !!s.splash;
        facts.push(
          { label: "Drop interval", value: 0.3, unit: "s" },
          { label: "Eligible enemies", value: eligible },
          { label: "Target ID (0 for random location)", value: target },
          {
            label: "Next history, oldest first",
            value: [...history.slice(1), target].join(", "),
          },
        );
      }
      if (hit) packets.push(talentHit("Ice shard", "burst", "Cryo", q.param1));
      facts.push(
        { label: "Duration", value: q.param2, unit: "s" },
        { label: "Cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      );
    }
    const exposure = Math.min(q.param2, s.exposure);
    const linger = s.exit < 0 ? Math.max(0, s.exposure - q.param2) : s.exit;
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "undivided",
          target: "self",
          kind: "charged",
          when: () => frost && within(s.previous, 5),
          effect: () => ({ stats: { critRate: 0.2 } }),
        }),
        kit.buff("passive2", {
          id: "harmony",
          target: "active",
          element: "Cryo",
          when: () => within(s.fieldAge, q.param2),
          effect: () => ({ modifiers: { extraBonus: 0.2 } }),
        }),
        kit.buff(1, {
          id: "dew",
          target: "team",
          element: "Cryo",
          when: (c) =>
            within(s.shred, 6) ||
            (action === "arrow" &&
              c.actor === "ganyu" &&
              c.kind === "charged" &&
              c.kindIndex === 1),
          effect: () => ({ modifiers: { resReduction: 0.15 } }),
        }),
        kit.buff(4, {
          id: "sojourn",
          target: "team",
          when: () => exposure >= 0 && linger < 3,
          effect: () => ({
            modifiers: {
              extraBonus: 0.05 * Math.min(5, 1 + Math.floor(exposure / 3)),
            },
          }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
