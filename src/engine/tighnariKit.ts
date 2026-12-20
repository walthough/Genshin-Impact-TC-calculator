import {
  aimedFlight,
  aimedArrow,
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2], [3, 3], [4]], 9);
export default {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    aim: { label: "Aimed Shot" },
    charge: { label: "Level 1" },
    wreath: { label: "Wreath Arrow and Clusterblooms" },
    skill: { label: "Vijnana-Phala Mine" },
    burst: { label: "Fashioner’s Tanglevine Shaft" },
  },
  fields: {
    flight: aimedFlight,
    weakPoint: countField("Arrow hits weak point (0 or 1)", 0, 1),
    clusters: countField("Regular Clusterblooms hitting target", 4, 4),
    extra: countField("C6 Clusterbloom connects (0 or 1)", 1, 1),
    skillAge: ageField("Mine cast"),
    used: countField("Wreath shots since Mine", 0, 3),
    previous: ageField("Prior Wreath release"),
    occupied: countField("Field currently occupied (0 or 1)", 0, 1),
    empty: ageField("Last occupied field ended or emptied"),
    burstAge: ageField("Previous Burst"),
    reaction: ageField("Qualifying C4 reaction from previous Burst"),
    primary: countField("Initial shafts hitting target", 6, 6),
    secondary: countField("Secondary shafts hitting target", 6, 6),
    boosted: countField("Shaft hits after C4 reaction this cast", 0, 12),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets = attacks.packets(action, n, "Physical");
    const burst = action === "burst",
      wreath = action === "wreath";
    if (action === "aim" || action === "charge" || wreath) {
      packets.push(
        aimedArrow(
          s,
          "Arrow",
          action === "aim" ? "Physical" : "Dendro",
          wreath ? n.param7 : action === "aim" ? n.param5 : n.param6,
        ),
      );
      if (wreath) {
        for (let i = 1; i <= s.clusters; i++)
          packets.push(
            talentHit("Clusterbloom " + i, "charged", "Dendro", n.param8),
          );
        if (kit.has(6) && s.extra)
          packets.push(
            talentHit("Extra Clusterbloom", "charged", "Dendro", 1.5),
          );
        facts.push({
          label: "Charge time reduction",
          value:
            (within(s.skillAge, e.param3) && s.used < 3 ? 2.4 : 0) +
            (kit.has(6) ? 0.9 : 0),
          unit: "s",
        });
      }
    }
    if (action === "skill") {
      packets.push(talentHit("Mine", "skill", "Dendro", e.param1));
      facts.push(
        { label: "Field duration", value: e.param2, unit: "s" },
        { label: "Suffusion duration", value: e.param3, unit: "s" },
        { label: "Cooldown", value: e.param4, unit: "s" },
      );
    }
    if (burst) {
      for (let i = 1; i <= s.primary; i++)
        packets.push(talentHit("Shaft " + i, "burst", "Dendro", q.param1));
      for (let i = 1; i <= s.secondary; i++)
        packets.push(talentHit("Secondary " + i, "burst", "Dendro", q.param2));
      if (s.boosted > packets.length)
        throw RangeError("Boosted hits exceed connected shafts");
      facts.push(
        { label: "Cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      );
    }
    const a1 = within(s.previous, 4);
    const team = (i: number) =>
      burst
        ? i >= packets.length - s.boosted
          ? 120
          : 60
        : within(s.reaction, 8)
          ? 120
          : within(s.burstAge, 8)
            ? 60
            : 0;
    const em = (i: number) =>
      s.em +
      (kit.talent("passive1").unlocked && a1 ? 50 : 0) +
      (kit.has(4) ? team(i) : 0);
    if (kit.has(4))
      facts.push({
        label: "Party EM after action",
        value: team(packets.length - 1),
      });
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "sight",
          target: "self",
          when: () => a1,
          effect: () => ({ stats: { em: 50 } }),
        }),
        kit.buff("passive2", {
          id: "scholarly",
          target: "self",
          when: (c) => c.kind === "charged" || c.kind === "burst",
          effect: (c) => ({
            modifiers: {
              extraBonus: Math.min(0.6, 0.0006 * em(c.kindIndex ?? 0)),
            },
          }),
        }),
        kit.buff(1, {
          id: "beginnings",
          target: "self",
          kind: "charged",
          effect: () => ({ stats: { critRate: 0.15 } }),
        }),
        kit.buff(2, {
          id: "origins",
          target: "self",
          element: "Dendro",
          when: () => !!s.occupied || within(s.empty, 6),
          effect: () => ({ modifiers: { extraBonus: 0.2 } }),
        }),
        kit.buff(4, {
          id: "leaves",
          target: "team",
          effect: (c) => ({ stats: { em: team(c.kindIndex ?? 0) } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
