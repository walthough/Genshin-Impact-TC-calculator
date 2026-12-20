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

const attacks = standardAttacks(4, 7);
export default {
  stats: ["atk"],
  actions: {
    ...attacks.actions,
    aim: { label: "Aimed Shot" },
    charged: { label: "Fully charged" },
    out: { label: "Floral Ring outbound" },
    back: { label: "Floral Ring return" },
    sprout: { label: "Sprout tick" },
    burst: { label: "Trump-Card Kitty" },
    leap: { label: "Cuilein-Anbar leap" },
  },
  fields: {
    flight: aimedFlight,
    weakPoint: countField("Arrow hits weak point (0 or 1)", 0, 1),
    firstHit: countField("First connected ring hit this cast (0 or 1)", 1, 1),
    reaction: countField(
      "Qualifying party reaction (0 none, 1 before return, 2 during initial Sprout)",
      0,
      2,
    ),
    returnAge: { label: "Time since return (s)", initial: 0, min: 0 },
    zoneReactions: countField("Qualifying reactions inside zone"),
    burstAge: ageField("Trump-Card Kitty cast"),
    off: countField("Collei off field at tick (0 or 1)", 0, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets = attacks.packets(action, n, "Physical");
    if (action === "aim" || action === "charged") {
      const full = action === "charged";
      packets.push(
        aimedArrow(
          s,
          "Aimed Shot",
          full ? "Dendro" : "Physical",
          full ? n.param6 : n.param5,
        ),
      );
    }
    const sprout =
      kit.talent("passive1").unlocked && (s.reaction === 1 || kit.has(2))
        ? kit.has(2) && s.reaction
          ? 6
          : 3
        : 0;
    if (action === "out" || action === "back") {
      packets.push(talentHit("Floral Ring", "skill", "Dendro", e.param1));
      if (kit.has(6) && s.firstHit)
        packets.push(talentHit("Miniature Cuilein-Anbar", "proc", "Dendro", 2));
      facts.push({ label: "Cooldown", value: e.param2, unit: "s" });
    }
    if (action === "back" || action === "sprout")
      facts.push({ label: "Sprout duration", value: sprout, unit: "s" });
    if (action === "sprout" && within(s.returnAge, sprout))
      packets.push(talentHit("Sprout", "skill", "Dendro", 0.4));
    const duration =
      q.param3 +
      (kit.talent("passive2").unlocked ? Math.min(3, s.zoneReactions) : 0);
    const cast = action === "burst";
    if (cast || action === "leap") {
      facts.push(
        { label: "Zone duration", value: duration, unit: "s" },
        { label: "Cooldown", value: q.param4, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      );
      if (cast || within(s.burstAge, duration))
        packets.push(
          talentHit(
            cast ? "Explosion" : "Leap",
            "burst",
            "Dendro",
            cast ? q.param1 : q.param2,
          ),
        );
    }
    const off = !!s.off && ["back", "sprout", "leap"].includes(action);
    const shared = cast || within(s.burstAge, 12);
    facts.push(
      { label: "ER bonus", value: off && kit.has(1) ? 20 : 0, unit: "%" },
      { label: "Ally EM", value: kit.has(4) && shared ? 60 : 0 },
    );
    return {
      packets,
      facts,
      onField: !off,
      buffs: [
        kit.buff(4, {
          id: "gift",
          target: "allies",
          when: () => shared,
          effect: () => ({ stats: { em: 60 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
