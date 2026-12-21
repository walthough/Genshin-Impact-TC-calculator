import {
  absorbableElements,
  ageField,
  countField,
  elementField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks([[1], [2], [3, 4], [5], [6, 6, 6]], 10);
const captured = { initial: 0, min: 0 };
export default {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged slashes" },
    press: { label: "Press Chihayaburu" },
    hold: { label: "Hold Chihayaburu" },
    burst: { label: "Kazuha Slash" },
    tick: { label: "Whirlwind pulse" },
    swirl: { label: "Kazuha Swirl" },
    stellar: { label: "Stellar Swirl A4 grant" },
    glide: { label: "One second gliding" },
  },
  fields: {
    skillAge: ageField("Most recent Skill"),
    air: countField("Still airborne from Skill", 0, 1),
    burstAge: ageField("Whirlwind cast"),
    inside: countField("Active teammate in field", 1, 1),
    absorbed: elementField("Absorbed by selected action"),
    swirled: elementField("Current Swirl"),
    energy: { label: "Current Energy", initial: 0, min: 0, max: 60 },
    ...Object.fromEntries(
      absorbableElements.flatMap((el) => [
        [el, ageField(el + " A4 grant")],
        [el + "EM", { ...captured, label: el + " eligible EM at grant" }],
      ]),
    ),
    snapshot: {
      ...captured,
      label: "Absorbed element A4 bonus at Burst cast (%)",
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const burst = action === "burst",
      tick = action === "tick",
      hold = action === "hold",
      skill = hold || action === "press";
    const field = burst || within(s.burstAge, q.param4);
    const c2 = kit.has(2) && field ? 200 : 0,
      em = s.em + c2;
    const c6 = kit.has(6) && (within(s.skillAge, 5) || within(s.burstAge, 5));
    const midare =
      s.air &&
      within(s.skillAge, 10) &&
      ["collision", "high", "low"].includes(action);
    const element = midare || c6 ? "Anemo" : "Physical";
    const packets = attacks.packets(action, n, element),
      facts: Fact[] = [];
    const absorbed = absorbableElements[s.absorbed - 1],
      swirled = absorbableElements[s.swirled - 1];
    if (
      midare &&
      action !== "collision" &&
      absorbed &&
      kit.talent("passive1").unlocked
    )
      packets.unshift(talentHit("Soumon Swordsmanship", "plunge", absorbed, 2));
    if (action === "charged") {
      packets.push(
        talentHit("First slash", "charged", element, n.param7),
        talentHit("Second slash", "charged", element, n.param8),
      );
      facts.push({ label: "Stamina cost", value: n.param9 });
    }
    if (skill) {
      packets.push(
        talentHit("Chihayaburu", "skill", "Anemo", hold ? e.param3 : e.param1),
      );
      facts.push({
        label: "Cooldown",
        value: (hold ? e.param4 : e.param2) * (kit.has(1) ? 0.9 : 1),
        unit: "s",
      });
    }
    if (skill || action === "glide")
      facts.push({
        label: "Energy restored",
        value: kit.has(4) && s.energy < 45 ? (skill ? (hold ? 4 : 3) : 2) : 0,
      });
    if (burst) {
      packets.push(talentHit("Kazuha Slash", "burst", "Anemo", q.param1));
      facts.push(
        { label: "Skill reset", value: Number(kit.has(1)) },
        { label: "Whirlwind duration", value: q.param4, unit: "s" },
        { label: "Cooldown", value: q.param5, unit: "s" },
        { label: "Energy cost", value: q.param6 },
      );
    }
    if (tick && field) {
      if (absorbed)
        packets.push(talentHit("Absorbed pulse", "burst", absorbed, q.param3));
      packets.push(talentHit("Whirlwind", "burst", "Anemo", q.param2));
    }
    const grant = action === "swirl" || action === "stellar";
    const sharing = kit.talent("passive2").unlocked;
    facts.push(
      { label: "Kazuha EM", value: em },
      { label: "Active ally EM bonus", value: s.inside ? c2 : 0 },
    );
    const bonuses = absorbableElements.map((el) => {
      const amount =
        grant && swirled === el ? em : within(s[el], 8) ? s[el + "EM"] : 0;
      facts.push({
        label: el + " bonus",
        value: sharing ? amount * 0.04 : 0,
        unit: "%",
      });
      return kit.buff("passive2", {
        id: "poetics-" + el,
        target: "team",
        element: el,
        effect: () => ({
          modifiers: { extraBonus: tick ? s.snapshot / 100 : amount * 0.0004 },
        }),
      });
    });
    return {
      packets,
      facts,
      swirl: action === "swirl" ? swirled : undefined,
      buffs: [
        ...bonuses,
        kit.buff(2, {
          id: "field",
          target: "self",
          effect: () => ({ stats: { em: c2 } }),
        }),
        kit.buff(6, {
          id: "momiji",
          target: "self",
          when: (c) => c6 && ["normal", "charged", "plunge"].includes(c.kind),
          effect: () => ({ modifiers: { extraBonus: em * 0.002 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
