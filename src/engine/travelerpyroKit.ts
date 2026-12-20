import {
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
  stats: ["atk", "baseAtk"],
  actions: {
    ...travelerActions,
    tap: { label: "Cast Blazing Threshold" },
    hold: { label: "Cast Scorching Threshold" },
    blazing: { label: "Blazing pulse" },
    scorching: { label: "Coordinated Scorching hit" },
    burst: { label: "Plains Scorcher" },
    restore: { label: "Burst restoration tick" },
    reaction: { label: "Party Pyro reaction" },
    night: { label: "Party Nightsoul Burst" },
  },
  fields: {
    ...travelerFields("Pyro"),
    skillAge: ageField("Time since Skill"),
    points: countField("Nightsoul points before event", 0, 80),
    last: ageField("Previous hit of this Threshold"),
    burstAge: ageField("Time since Burst"),
    restored: countField("C2 grants this Skill", 0, 2),
    lastEnergy: ageField("Last A4 Pyro energy trigger"),
    inside: countField(
      "Reaction by active character inside Threshold (0 or 1)",
      1,
      1,
    ),
    off: countField("Traveler off field for Threshold hit (0 or 1)", 0, 1),
    blessing: countField("Active ally in Nightsoul’s Blessing (0 or 1)", 0, 1),
  },
  evaluate(kit, action, s) {
    const e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;

    const cast = action === "tap" || action === "hold";
    const age = cast ? 0 : s.skillAge;
    const window = age >= 0 && age < 12;
    const points = cast ? 42 : s.points;
    const active = window && points > 0;
    const threshold = action === "blazing" || action === "scorching";
    const onField = !threshold || !s.off;
    const { packets, buffs, facts } = travelerAttack(
      "Pyro",
      kit,
      action,
      s,
      active && kit.has(6) ? "Pyro" : "Physical",
    );
    const a4 = kit.talent("passive2").unlocked;
    if (cast) {
      if (action === "hold")
        packets.push(talentHit("Hold hit", "skill", "Pyro", e.param2));
      facts.push({ label: "Skill cooldown", value: e.param5, unit: "s" });
    }
    if (threshold) {
      const tap = action === "blazing";
      if (active && (s.last < 0 || s.last >= (tap ? 1 : 3)))
        packets.push(
          talentHit(
            tap ? "Blazing" : "Scorching",
            "skill",
            "Pyro",
            tap ? e.param1 : e.param3,
          ),
        );
      facts.push({
        label: "Enlarged area after hit",
        value:
          packets.length && points > 20 && kit.talent("passive1").unlocked
            ? "Yes"
            : "No",
      });
    }
    if (action === "burst") {
      packets.push(talentHit("Plains Scorcher", "burst", "Pyro", q.param1));
      facts.push(
        { label: "Burst cooldown", value: q.param2, unit: "s" },
        { label: "Energy cost", value: q.param3 },
        { label: "Scheduled points over four seconds", value: 28 },
      );
    }
    let gain = 0;
    if (action === "reaction" && active && kit.has(2) && s.restored < 2)
      gain = 14;
    if (
      action === "restore" &&
      active &&
      s.burstAge >= 1 &&
      s.burstAge <= 4 &&
      Number.isInteger(s.burstAge)
    )
      gain = 7;
    if (action === "reaction" || action === "night") {
      const eligible =
        active && s.inside && (s.lastEnergy < 0 || s.lastEnergy >= 12);
      facts.push({
        label: "Energy restored",
        value: !a4 ? 0 : action === "night" ? 4 : eligible ? 5 : 0,
      });
    }
    facts.push({
      label: "Nightsoul points after event",
      value: active ? Math.min(e.param4, points + gain) : 0,
    });
    buffs.push(
      kit.buff(1, {
        id: "starfire",
        target: "active",
        when: () => active,
        effect: ({ actor }) => ({
          modifiers: {
            extraBonus: actor === "travelerpyro" || s.blessing ? 0.15 : 0.06,
          },
        }),
      }),
      kit.buff(4, {
        id: "searing-flame",
        target: "self",
        element: "Pyro",
        duration: 9,
        events: s.burstAge >= 0 ? [{ time: -s.burstAge }] : [],
        effect: () => ({ modifiers: { extraBonus: 0.2 } }),
      }),
      kit.buff(6, {
        id: "sacred-flame",
        target: "self",
        when: ({ kind }) =>
          active && ["normal", "charged", "plunge"].includes(kind),
        effect: () => ({ stats: { critDamage: 0.4 } }),
      }),
    );
    return { packets, buffs, facts, onField };
  },
} satisfies CombatAdapter;
