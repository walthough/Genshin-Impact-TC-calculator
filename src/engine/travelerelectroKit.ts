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
    skill: { label: "Lightning Blade" },
    pickup: { label: "Collect one Abundance Amulet" },
    burst: { label: "Bellowing Thunder" },
    thunder: { label: "Active Normal or Charged hit" },
  },
  fields: {
    ...travelerFields("Electro"),
    hits: countField("Blades hitting this opponent", 3, 3),
    others: countField("Additional blade hits on other opponents"),
    er: { label: "ER before kit bonuses (%)", initial: 100, min: 0 },
    amuletAge: ageField("Age of available Amulet"),
    ally: countField("Another character collects (0 or 1)", 1, 1),
    energy: {
      label: "Collector Energy before pickup (%)",
      initial: 0,
      min: 0,
      max: 100,
    },
    burstAge: ageField("Bellowing Thunder age"),
    last: ageField("Last Falling Thunder trigger"),
    previous: countField("Prior Falling Thunder attacks this Burst"),
    shredAge: ageField("Previous Falling Thunder hit on target"),
  },
  evaluate(kit, action, s) {
    const e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;

    const { packets, buffs, facts, er } = travelerAttack(
      "Electro",
      kit,
      action,
      s,
    );
    if (action === "skill") {
      for (let i = 1; i <= s.hits; i++)
        packets.push(
          talentHit("Lightning Blade " + i, "skill", "Electro", e.param1),
        );
      facts.push(
        {
          label: "New Amulets",
          value: Math.min(kit.has(1) ? 3 : 2, s.hits + s.others),
        },
        { label: "Skill cooldown", value: e.param6, unit: "s" },
        { label: "Amulet lifetime", value: e.param3, unit: "s" },
      );
    }
    if (action === "pickup") {
      const valid = s.amuletAge >= 0 && s.amuletAge < e.param3;
      const bonus = valid
        ? e.param4 + (kit.talent("passive2").unlocked ? (s.er + er) * 0.001 : 0)
        : 0;
      facts.push(
        {
          label: "Energy restored",
          value: valid ? e.param2 * (kit.has(4) && s.energy < 35 ? 2 : 1) : 0,
        },
        { label: "Collector ER bonus", value: 100 * bonus, unit: "%" },
        { label: "ER duration", value: valid ? e.param5 : 0, unit: "s" },
        {
          label: "Skill cooldown reduction",
          value: valid && s.ally && kit.talent("passive1").unlocked ? 1.5 : 0,
          unit: "s",
        },
      );
      buffs.push(
        kit.buff("combat2", {
          id: "amulet",
          target: s.ally ? "active" : "self",
          duration: e.param5,
          events: valid ? [{ time: 0 }] : [],
          when: ({ actor }) => !s.ally || actor !== "travelerelectro",
          effect: () => ({ stats: { er: bonus } }),
        }),
      );
    }
    if (action === "burst") {
      packets.push(
        talentHit("Bellowing Thunder", "burst", "Electro", q.param1),
      );
      facts.push(
        { label: "Burst cooldown", value: q.param5, unit: "s" },
        { label: "Energy cost", value: q.param6 },
        { label: "Duration", value: q.param4, unit: "s" },
      );
    }
    if (action === "thunder") {
      const trigger =
        s.burstAge >= 0 &&
        s.burstAge < q.param4 &&
        (s.last < 0 || s.last >= 0.5);
      const double = kit.has(6) && s.previous % 3 === 2;
      if (trigger)
        packets.push({
          ...talentHit(
            "Falling Thunder",
            "burst",
            "Electro",
            q.param2 * (double ? 2 : 1),
          ),
          castAge: s.burstAge,
        });
      facts.push({
        label: "Active character Energy",
        value: trigger ? q.param3 + Number(double) : 0,
      });
    }
    buffs.push(
      kit.buff(2, {
        id: "violet-vehemence",
        target: "team",
        element: "Electro",
        duration: 8,
        events: s.shredAge >= 0 ? [{ time: -s.shredAge }] : [],
        effect: () => ({ modifiers: { resReduction: 0.15 } }),
      }),
    );
    return { packets, buffs, facts };
  },
} satisfies CombatAdapter;
