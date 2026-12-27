import {
  absorbableElements,
  ageField,
  aimedArrow,
  aimedFlight,
  countField,
  elementField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks([[1], [2, 2], [3]], 6);
// Both A1 ties and simultaneous enemy auras use this order, unlike field IDs.
const priority = ["Pyro", "Hydro", "Electro", "Cryo"] as const;
export default {
  stats: ["atk", "healingBonus"],
  actions: {
    ...attacks.actions,
    aim: { label: "Aimed shot" },
    charged: { label: "Anemo arrow" },
    miss: { label: "Miss dash (Smoke Bomb)" },
    partial: { label: "Release unfilled Flask" },
    full: { label: "Fill Flask" },
    ball: { label: "Fluffy Meowball hit" },
    burst: { label: "Hidden Aces" },
    convert: { label: "Convert next robot" },
    robot: { label: "One converted robot volley" },
    heal: { label: "Robot healing tick" },
  },
  fields: {
    flight: aimedFlight,
    weakPoint: countField("Arrow weak point", 0, 1),
    gleam: countField("Ascendant Gleam", 0, 1),
    ...Object.fromEntries(
      absorbableElements.map((el) => [el, countField(el + " teammates", 0, 3)]),
    ),
    ...Object.fromEntries(
      priority.map((el) => ["aura" + el, countField(el + " aura at conversion", 0, 1)]),
    ),
    flask: elementField("Stored Flask element"),
    filled: ageField("Flask filled"),
    lastBall: ageField("Previous Meowball fired"),
    refund: ageField("Meowball Energy gain"),
    bounce: countField("C1 bounce hit (50% roll)", 0, 1),
    burstAge: ageField("Burst cast"),
    converted: countField("Robots already converted", 0, 3),
    element: elementField("Next conversion or selected robot"),
    targets: countField("Volley targets beyond first", 0, 2),
    health: {
      label: "Active HP at healing check (%)",
      initial: 100,
      min: 0,
      max: 100,
    },
    gift: ageField("Last qualifying heal on recipient"),
    active: countField("Jahoda active during periodic action", 0, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [],
      packets = attacks.packets(action, n, "Physical");
    if (action === "aim" || action === "charged")
      packets.push(
        aimedArrow(
          s,
          "Aimed shot",
          action === "aim" ? "Physical" : "Anemo",
          action === "aim" ? n.param4 : n.param5,
        ),
      );
    const gleam = !!s.gleam;
    if (absorbableElements.reduce((sum, el) => sum + s[el], 0) > 3)
      throw RangeError("At most three elemental teammates");
    const elements = priority
      .filter((el) => s[el])
      .sort((a, b) => s[b] - s[a])
      .slice(
        0,
        kit.talent("passive1").unlocked ? (gleam && kit.has(2) ? 2 : 1) : 0,
      );
    const robots = elements.includes("Electro") ? 3 : 2;
    const burst = action === "burst",
      age = burst ? 0 : s.burstAge,
      live = within(age, q.param3);
    const converted = burst || !live ? 0 : s.converted;
    if (converted > robots || (!gleam && converted))
      throw RangeError("Invalid converted robot count");
    const aura = priority.find((el) => s["aura" + el]);
    const element =
      (action === "convert" && aura) || absorbableElements[s.element - 1];
    const flask = (action === "full" && aura) || absorbableElements[s.flask - 1];
    const full = action === "full" && !!flask,
      filled = full ? 0 : s.filled;
    if (action === "full" && !flask)
      facts.push({ label: "Flask", value: "Select a stored element to fill" });
    if (action === "miss" || action === "partial" || full)
      packets.push(
        talentHit(
          action === "miss" ? "Smoke Bomb" : "Flask release",
          "skill",
          "Anemo",
          full ? e.param3 : action === "miss" ? e.param1 : e.param2,
        ),
      );
    const ball =
      action === "ball" &&
      gleam &&
      flask &&
      within(filled, e.param8) &&
      !within(s.lastBall, e.param7);
    if (ball) {
      packets.push(talentHit("Meowball", "skill", flask, e.param5));
      if (kit.has(1) && s.bounce)
        packets.push(talentHit("C1 bounce", "skill", flask, e.param5));
    }
    if (burst)
      packets.push(talentHit("Hidden Aces", "burst", "Anemo", q.param1));
    const convert =
      action === "convert" && live && gleam && !!element && converted < robots;
    if (convert || full)
      facts.push({ label: "Absorbed element", value: convert ? element! : flask! });
    if (action === "robot" && converted && element)
      for (let i = 1; i <= 1 + s.targets; i++)
        packets.push(
          talentHit(
            "Robot target " + i,
            "burst",
            element,
            q.param2 * (elements.includes("Pyro") ? 1.3 : 1),
          ),
        );
    const healing =
      action === "heal" && live
        ? (1 + s.healingBonus / 100) * (elements.includes("Hydro") ? 1.2 : 1)
        : 0;
    const qualifies = action === "heal" && live && s.health > 70;
    const gift = qualifies ? 0 : s.gift,
      em = kit.talent("passive2").unlocked && within(gift, 6) ? 100 : 0;
    const crit = kit.has(6) && gleam && within(filled, 20);
    facts.push(
      { label: "Moonsign levels added", value: 1 },
      { label: "Skill cooldown", value: e.param6, unit: "s" },
      { label: "Flask duration", value: e.param4, unit: "s" },
      {
        label: "Meowball Energy",
        value: ball && !within(s.refund, e.param10) ? e.param9 : 0,
      },
      { label: "Burst cost", value: q.param9 },
      { label: "Burst cooldown", value: q.param8, unit: "s" },
      { label: "Enhancements", value: elements.join(", ") || "None" },
      { label: "Robots deployed", value: live ? robots : 0 },
      { label: "Converted after action", value: converted + Number(convert) },
      { label: "C4 Energy", value: convert && kit.has(4) ? 4 : 0 },
      {
        label: "Attack interval multiplier",
        value: elements.includes("Cryo") ? 0.9 : 1,
      },
      {
        label: "Active healing",
        value: healing * (q.param4 * s.atk + q.param5),
      },
      {
        label: "Lowest HP additional healing",
        value: qualifies ? healing * (q.param6 * s.atk + q.param7) : 0,
      },
      { label: "Healed recipient EM", value: em },
      { label: "EM remaining", value: em ? 6 - gift : 0, unit: "s" },
      { label: "Moonsign CRIT Rate", value: crit ? 5 : 0, unit: "%" },
      { label: "Moonsign CRIT DMG", value: crit ? 40 : 0, unit: "%" },
    );
    return {
      facts,
      packets,
      onField:
        !["ball", "convert", "robot", "heal"].includes(action) || !!s.active,
      buffs: [
        kit.buff(6, {
          id: "moonsign",
          target: "self",
          when: () => crit,
          effect: () => ({ stats: { critRate: 0.05, critDamage: 0.4 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
