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
const attacks = standardAttacks([[1, 1], [2], [3], [4, 4], [5], [6]], 9);
export default {
  stats: ["atk"],
  actions: {
    ...attacks.actions,
    aim: { label: "Aimed shot" },
    charged: { label: "Wind arrow" },
    press: { label: "Press Sonnet" },
    hold: { label: "Hold Sonnet" },
    burst: { label: "Stormeye cast" },
    tick: { label: "Anemo tick" },
    absorb: { label: "Absorbed tick" },
    end: { label: "Stormeye ends" },
  },
  fields: {
    flight: aimedFlight,
    weakPoint: countField("Main arrow weak point", 0, 1),
    side: countField("Side arrows landing", 2, 2),
    homework: countField("Witch homework complete", 0, 1),
    hexerei: countField("Second Hexerei present", 0, 1),
    age: ageField("Stormeye cast"),
    extensions: countField("Prior extensions", 0, 2),
    extend: ageField("Last extension"),
    swirlAge: ageField("Active character Swirl during Stormeye"),
    own: countField("Venti triggered Swirl", 1, 1),
    tracked: ageField("Last C1 tracking arrows"),
    breeze: ageField("Unspent Breeze"),
    roll: countField("Windsunder Breeze roll succeeds (25%)", 0, 1),
    sonnet: ageField("Previous Skill hit"),
    air: countField("Still airborne from Sonnet", 0, 1),
    c4: ageField("C4 trigger (at cast for ticks)"),
    anemo: ageField("Prior Anemo tick on target"),
    converted: ageField("Prior converted tick on target"),
    absorbed: countField(
      "Absorption (0 none, 1 Pyro, 2 Hydro, 3 Electro, 4 Cryo)",
      0,
      4,
    ),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const upgraded = !!s.homework,
      rite = upgraded && !!s.hexerei;
    const burst = action === "burst",
      press = action === "press",
      hold = action === "hold",
      tick = action === "tick" || action === "absorb";
    const prior = rite && !burst ? s.extensions : 0;
    const live = !burst && within(s.age, q.param3 + prior);
    const wind = rite && live && action.startsWith("n");
    const extra =
      wind && !within(s.extend, 0.1) ? Math.min(2, prior + 1) : prior;
    const song = rite && live && within(s.swirlAge, 4) && s.swirlAge <= s.age;
    const packets = attacks.packets(action, n, wind ? "Anemo" : "Physical"),
      facts: Fact[] = [];
    if (wind) {
      for (const p of packets) p.coefficient *= n.param12;
      if (kit.has(1) && !within(s.tracked, 0.25))
        for (let j = 1; j <= 2; j++)
          packets.push(
            talentHit(
              "Tracking arrow " + j,
              "normal",
              "Anemo",
              packets[0].coefficient * 0.2,
            ),
          );
    }
    if (action === "aim" || action === "charged") {
      const charged = action === "charged",
        element = charged ? "Anemo" : "Physical",
        coef = charged ? n.param8 : n.param7;
      packets.push(aimedArrow(s, "Aimed shot", element, coef));
      if (kit.has(1))
        for (let j = 1; j <= s.side; j++)
          packets.push(
            aimedArrow(s, "Side arrow " + j, element, coef * 0.33, 0),
          );
    }
    const breeze = kit.has(2) && upgraded && within(s.breeze, 15);
    if (press || hold) {
      packets.push(
        talentHit(
          "Skyward Sonnet",
          "skill",
          "Anemo",
          hold ? e.param3 : e.param1 * (breeze ? 3 : 1),
        ),
      );
      facts.push({
        label: "Cooldown",
        value: hold ? e.param4 : e.param2,
        unit: "s",
      });
      if (hold && kit.talent("passive1").unlocked)
        facts.push({ label: "Upcurrent", value: 20, unit: "s" });
    }
    if (burst)
      facts.push(
        { label: "Energy cost", value: q.param5 },
        { label: "Skill reset", value: Number(kit.has(2) && upgraded) },
      );
    const element = ([undefined, "Pyro", "Hydro", "Electro", "Cryo"] as const)[
      s.absorbed
    ];
    if (tick && live) {
      const type = action === "tick" ? "Anemo" : element;
      if (type)
        packets.push(
          talentHit(
            "Stormeye",
            "burst",
            type,
            (type === "Anemo" ? q.param1 : q.param2) * (song ? 1.35 : 1),
          ),
        );
    }
    if (action === "end" && kit.talent("passive2").unlocked)
      facts.push(
        { label: "Venti Energy", value: 15 },
        { label: "Energy per matching ally", value: element ? 15 : 0 },
      );
    facts.push(
      { label: "Stormeye duration", value: q.param3 + extra, unit: "s" },
      { label: "Burst cooldown", value: q.param4 + extra * 0.5, unit: "s" },
      {
        label: "Breeze after action",
        value: Number(
          kit.has(2) &&
            upgraded &&
            (burst || (wind && s.roll) || (breeze && !press)),
        ),
      },
      { label: "Swirl owner DMG bonus", value: song ? 50 : 0, unit: "%" },
    );
    const c2 = within(s.sonnet, 10) ? (upgraded || s.air ? 0.24 : 0.12) : 0;
    const anemo = within(s.anemo, 10),
      absorbed = !!element && within(s.converted, 10);
    return {
      packets,
      facts,
      buffs: [
        kit.buff("combat3", {
          id: "eulogy",
          target: "self",
          when: (c) => song && !!s.own && c.kind !== "burst",
          effect: () => ({ modifiers: { extraBonus: 0.5 } }),
        }),
        kit.buff(2, {
          id: "sonnet",
          target: "team",
          when: (c) => c.element === "Physical" || c.element === "Anemo",
          effect: () => ({ modifiers: { resReduction: c2 } }),
        }),
        kit.buff(4, {
          id: "orb",
          target: "self",
          when: (c) => within(s.c4, 10) && c.element === "Anemo",
          effect: () => ({ modifiers: { extraBonus: 0.25 } }),
        }),
        kit.buff(6, {
          id: "storm",
          target: "team",
          when: (c) =>
            (c.element === "Anemo" && anemo) ||
            (c.element === element && absorbed),
          effect: () => ({ modifiers: { resReduction: 0.2 } }),
        }),
        kit.buff(6, {
          id: "crit",
          target: "self",
          when: () => upgraded && (anemo || absorbed),
          effect: () => ({ stats: { critDamage: 1 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
