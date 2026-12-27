import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2], [3], [4, 4, 4], [7]], 10);
export default {
  stats: ["atk"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    dash: { label: "Senho exit" },
    skill: { label: "Hyouka" },
    cut: { label: "Soumetsu cut" },
    bloom: { label: "Soumetsu bloom" },
  },
  fields: {
    dashAge: ageField("Senho exit"),
    contact: ageField("Senho hit at attack or cast"),
    dashTime: { label: "Sprint duration (s)", initial: 0, min: 0 },
    dashHit: countField("Exit applies Cryo (0 or 1)", 1, 1),
    skillAge: ageField("Hyouka cast"),
    lastProc: ageField("Last C1 trigger"),
    proc: countField("Successful C1 roll (0 or 1)", 0, 1),
    stormAge: ageField("Previous storm hit on target"),
    main: countField("Main storm connects (1 yes)", 1, 1),
    sideFirst: countField("Side storms hit before main (1 yes)", 0, 1),
    sequential: countField("C4 applies between storm hits (1 yes)", 0, 1),
    small: countField("Smaller storms also hitting", 0, 2),
    lastCharged: ageField("First hit of previous enhanced charged attack"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const d = kit.talent("combatsp").parameters;
    const element = within(s.dashAge, d.param3) ? "Cryo" : "Physical";
    const packets = attacks.packets(action, n, element);
    if (action === "charged") {
      for (let i = 1; i <= 3; i++)
        packets.push(talentHit("Slash " + i, "charged", element, n.param8));
      facts.push({ label: "Stamina cost", value: n.param9 });
    }
    if (["normal", "charged"].includes(packets[0]?.kind))
      facts.push({
        label: "Skill cooldown reduction",
        value:
          kit.has(1) && element === "Cryo" && s.proc && !within(s.lastProc, 0.1)
            ? 0.3
            : 0,
        unit: "s",
      });
    if (action === "dash")
      facts.push(
        { label: "Stamina spent", value: d.param1 + s.dashTime * d.param2 },
        {
          label: "Stamina restored",
          value: kit.talent("passive2").unlocked && s.dashHit ? 10 : 0,
        },
        { label: "Infusion", value: d.param3, unit: "s" },
      );
    if (action === "skill") {
      packets.push(talentHit("Hyouka", "skill", "Cryo", e.param1));
      facts.push({ label: "Cooldown", value: e.param2, unit: "s" });
    }
    if (action === "cut" || action === "bloom") {
      const scale = action === "cut" ? q.param1 : q.param2;
      const main = talentHit("Main storm", "burst", "Cryo", scale);
      if (s.main && !s.sideFirst) packets.push(main);
      if (kit.has(2))
        for (let i = 1; i <= s.small; i++)
          packets.push(
            talentHit("Side storm " + i, "burst", "Cryo", scale * 0.2),
          );
      if (s.main && s.sideFirst) packets.push(main);
      facts.push(
        { label: "Cuts per full storm", value: 19 },
        { label: "Duration", value: q.param3, unit: "s" },
        { label: "Cooldown", value: q.param4, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      );
    }
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "sanctification",
          target: "self",
          when: (c) =>
            within(s.skillAge, 6) && ["charged", "normal"].includes(c.kind),
          effect: () => ({ modifiers: { extraBonus: 0.3 } }),
        }),
        kit.buff("passive2", {
          id: "blessing",
          target: "self",
          element: "Cryo",
          when: () => within(s.contact, 10),
          effect: () => ({ modifiers: { extraBonus: 0.18 } }),
        }),
        kit.buff(4, {
          id: "ebb",
          target: "team",
          when: (c) =>
            within(s.stormAge, 6) ||
            (!!s.sequential && c.actor === "kamisatoayaka" &&
              c.kind === "burst" && (c.kindIndex ?? 0) > 0),
          effect: () => ({ modifiers: { defReduction: 0.3 } }),
        }),
        kit.buff(6, {
          id: "dance",
          target: "self",
          kind: "charged",
          when: () => s.lastCharged < 0.5 || s.lastCharged >= 10.5,
          effect: () => ({ modifiers: { extraBonus: 2.98 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
