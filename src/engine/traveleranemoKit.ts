import {
  absorbableElements,
  elementField,
  ageField,
  countField,
  talentHit,
  type CombatAdapter,
} from "./characterCombatDefinition";
import {
  travelerActions,
  travelerFields,
  travelerAttack,
} from "./travelerCombat";

export default {
  stats: ["atk", "baseAtk", "hp", "baseHp", "healingBonus", "em"],
  actions: {
    ...travelerActions,
    skill: { label: "Palm Vortex (tap or hold)" },
    burst: { label: "One Gust Surge tick" },
  },
  fields: {
    ...travelerFields("Anemo"),
    lumine: countField("Lumine hit order (0 Aether, 1 Lumine)", 0, 1),
    cuts: countField("Cutting hits before release (0 tap, 6 full hold)", 0, 6),
    absorb: elementField("Absorbed element"),
    first: countField(
      "First absorbed cutting hit (0 release only, 1–6 index)",
      0,
      6,
    ),
    kill: countField("Palm Vortex defeat (0 or 1)", 0, 1),
    healAge: ageField("Previous Second Wind"),
    shredAge: ageField("Last Gust Surge hit on target"),
    previous: elementField("Previous Gust Surge absorption"),
    swirl: elementField("One triggered Swirl"),
  },
  evaluate(kit, action, s) {
    const e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;

    const { packets, facts, buffs, hp, er } = travelerAttack(
      "Anemo",
      kit,
      action,
      s,
    );
    const absorbed = absorbableElements[s.absorb - 1];
    if (action === "n5" && kit.talent("passive1").unlocked)
      packets.splice(
        s.lumine,
        0,
        talentHit("Wind blade", "normal", "Anemo", 0.6),
      );
    if (action === "skill") {
      const max = s.cuts > 2;
      for (let i = 1; i <= s.cuts; i++) {
        const coefficient = i <= 2 ? e.param1 : e.param2;
        packets.push(talentHit("Cut " + i, "skill", "Anemo", coefficient));
        if (absorbed && s.first && i >= s.first && i !== 1)
          packets.push(
            talentHit(
              "Absorbed cut " + i,
              "skill",
              absorbed,
              0.25 * coefficient,
            ),
          );
      }
      const release = max ? e.param4 : e.param3;
      packets.push(talentHit("Storm", "skill", "Anemo", release));
      if (absorbed && s.cuts)
        packets.push(
          talentHit("Absorbed storm", "skill", absorbed, 0.25 * release),
        );
      const heal =
        s.kill &&
        kit.talent("passive2").unlocked &&
        (s.healAge < 0 || s.healAge >= 5);
      facts.push(
        {
          label: "Skill cooldown",
          value: max ? e.param6 : e.param5,
          unit: "s",
        },
        { label: "C1 pull radius", value: kit.has(1) ? 5 : 0, unit: "m" },
        {
          label: "Damage reduction while casting",
          value: kit.has(4) ? 10 : 0,
          unit: "%",
        },
        {
          label: "Second Wind per tick",
          value: heal ? 0.02 * hp * (1 + s.healingBonus / 100) : 0,
        },
        { label: "Healing duration", value: heal ? 5 : 0, unit: "s" },
      );
    }
    if (action === "burst") {
      packets.push(talentHit("Tornado", "burst", "Anemo", q.param1));
      if (absorbed)
        packets.push(talentHit("Absorbed hit", "burst", absorbed, q.param2));
      facts.push(
        { label: "Duration", value: q.param3, unit: "s" },
        { label: "Burst cooldown", value: q.param4, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      );
    }
    buffs.push(
      kit.buff(2, {
        id: "uprising",
        target: "self",
        effect: () => ({ stats: { er: 0.16 } }),
      }),
      kit.buff(6, {
        id: "intertwined-winds",
        target: "team",
        duration: 10,
        events: s.shredAge >= 0 ? [{ time: -s.shredAge }] : [],
        when: ({ element }) =>
          element === "Anemo" || element === absorbableElements[s.previous - 1],
        effect: () => ({ modifiers: { resReduction: 0.2 } }),
      }),
    );
    facts.push({
      label: "Total kit ER bonus",
      value: er + (kit.has(2) ? 16 : 0),
      unit: "%",
    });
    return {
      packets,
      facts,
      buffs,
      swirl: packets.some((p) => p.element === "Anemo")
        ? absorbableElements[s.swirl - 1]
        : undefined,
    };
  },
} satisfies CombatAdapter;
