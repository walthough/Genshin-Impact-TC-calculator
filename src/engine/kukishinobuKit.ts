import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = physicalAttacks(4, 8, [5, 6]);
export default {
  stats: ["atk", "hp", "hpPercent", "em", "healingBonus"],
  actions: {
    ...attacks.actions,
    skill: { label: "Sanctifying Ring" },
    pulse: { label: "Ring pulse" },
    mark: { label: "Ring wearer lands weapon attack" },
    burst: { label: "Gyoei Narukami Kariyama Rite" },
    lethal: { label: "Lethal hit" },
    loss: { label: "HP loss event" },
  },
  fields: {
    ringAge: ageField("Ring age"),
    lastPulse: ageField("Last ring pulse"),
    lastMark: ageField("Last Thundergrass Mark"),
    lastSave: ageField("Last lethal protection"),
    lastEm: ageField("Last C6 EM activation"),
    before: {
      label: "HP before external loss (%)",
      initial: 100,
      min: 0,
      max: 100,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];
    const packets = attacks.packets(action, n, facts);

    const duration = e.param6 + (kit.has(2) ? 3 : 0);
    const ring = within(s.ringAge, duration);
    const save = action === "lethal" && kit.has(6) && !within(s.lastSave, 60);
    const hp = (s.hp * s.hpPercent) / 100;
    const cost =
      action === "skill"
        ? Math.min(hp * e.param5, Math.max(0, hp - 0.2 * s.hp))
        : 0;
    const prior = action === "loss" ? s.before : s.hpPercent;
    const after = save ? 1 : hp - cost;
    const trigger =
      kit.has(6) &&
      (action === "loss" || save || action === "skill") &&
      prior >= 25 &&
      after < 0.25 * s.hp &&
      !within(s.lastEm, 60);
    const emAge = trigger ? 0 : s.lastEm;
    const em = s.em + (kit.has(6) && within(emAge, 15) ? 150 : 0);
    const a4 = kit.talent("passive2").unlocked;
    const low = s.hpPercent <= 50;
    if (
      action === "skill" ||
      (action === "pulse" && ring && !within(s.lastPulse, 1.5))
    ) {
      const cast = action === "skill";
      packets.push({
        ...talentHit(
          cast ? "Cast" : "Ring pulse",
          "skill",
          "Electro",
          cast ? e.param1 : e.param4,
        ),
        additionalScaling: a4 ? [{ stat: "em", coefficient: 0.25 }] : [],
      });
      if (cast)
        facts.push(
          { label: "HP cost", value: cost },
          { label: "Ring duration", value: duration, unit: "s" },
          { label: "Skill cooldown", value: e.param7, unit: "s" },
        );
      else
        facts.push({
          label: "Active character healing",
          value:
            (s.hp * e.param2 + e.param3 + (a4 ? 0.75 * em : 0)) *
            (1 +
              s.healingBonus / 100 +
              (low && kit.talent("passive1").unlocked ? 0.15 : 0)),
        });
    }
    if (action === "mark" && kit.has(4) && ring && !within(s.lastMark, 5))
      packets.push(
        talentHit("Thundergrass Mark", "skill", "Electro", 0.097, "hp"),
      );
    if (action === "burst") {
      for (let i = 1; i <= (low ? 12 : 7); i++)
        packets.push(
          talentHit("Rite " + i, "burst", "Electro", q.param1, "hp"),
        );
      facts.push(
        { label: "Duration", value: low ? q.param5 : q.param4, unit: "s" },
        { label: "Additional AoE", value: kit.has(1) ? 50 : 0, unit: "%" },
        { label: "Burst cooldown", value: q.param6, unit: "s" },
        { label: "Energy cost", value: q.param7 },
      );
    }
    if (action === "lethal")
      facts.push({ label: "HP after lethal hit", value: save ? 1 : 0 });
    facts.push({ label: "Current EM", value: em });
    return {
      packets,
      facts,
      buffs: [
        kit.buff(6, {
          id: "ward",
          target: "self",
          duration: 15,
          events: emAge >= 0 ? [{ time: -emAge }] : [],
          effect: () => ({ stats: { em: 150 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
