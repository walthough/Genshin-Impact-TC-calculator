import { inventionBonus } from "./ainoC6";
import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2], [3, 3]], 8);
export default {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged spin" },
    finish: { label: "Charged finisher" },
    skill: { label: "Musecatcher tap or hold" },
    burst: { label: "Precision Hydronic Cooler" },
    ball: { label: "Water ball" },
    follow: { label: "Active character hits (C2)" },
  },
  fields: {
    other: countField("Other Moonsign levels", 0, 3),
    skillAge: ageField("Musecatcher cast"),
    burstAge: ageField("Cooler cast"),
    first: countField("First Skill hit connects (0 or 1)", 1, 1),
    second: countField("Second Skill hit connects (0 or 1)", 1, 1),
    last: ageField("Previous C2 ball"),
    refund: ageField("Previous C4 refund"),
    off: countField("Aino off field for water ball (0 or 1)", 1, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets = attacks.packets(action, n, "Physical");
    const skill = action === "skill",
      cast = action === "burst";
    const age = cast ? 0 : s.burstAge;
    const gleam = s.other >= 1;
    const enhanced = gleam && kit.talent("passive1").unlocked;
    const shared = skill || within(s.skillAge, 15) || within(age, 15);
    const off = !!s.off && ["ball", "follow"].includes(action);
    const bonus = inventionBonus(gleam);
    if (action === "spin" || action === "finish") {
      packets.push(
        talentHit(
          "Charged",
          "charged",
          "Physical",
          action === "spin" ? n.param4 : n.param5,
        ),
      );
      facts.push(
        { label: "Stamina per second", value: n.param6 },
        { label: "Maximum duration", value: n.param7, unit: "s" },
      );
    }
    if (skill) {
      if (s.first) packets.push(talentHit("Throw", "skill", "Hydro", e.param1));
      if (s.second)
        packets.push(talentHit("Landing", "skill", "Hydro", e.param2));
      facts.push(
        { label: "Cooldown", value: e.param3, unit: "s" },
        {
          label: "Energy restored",
          value: kit.has(4) && packets.length && !within(s.refund, 10) ? 10 : 0,
        },
      );
    }
    if (cast)
      facts.push(
        { label: "Duration", value: q.param2, unit: "s" },
        { label: "Cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      );
    const follow = action === "follow";
    if (
      within(age, q.param2) &&
      (action === "ball" || (follow && off && kit.has(2) && !within(s.last, 5)))
    ) {
      packets.push({
        ...talentHit(
          follow ? "Coordinated ball" : "Water ball",
          "burst",
          "Hydro",
          follow ? 0.25 : q.param1,
        ),
        additionalScaling: [
          {
            stat: "em",
            coefficient:
              Number(follow) + (kit.talent("passive2").unlocked ? 0.5 : 0),
          },
        ],
      });
    }
    facts.push(
      { label: "Moonsign", value: gleam ? "Ascendant Gleam" : "Nascent Gleam" },
      {
        label: "Water ball frequency and area",
        value: enhanced ? "Faster, wider" : "Standard",
      },
      {
        label: "Aino and active ally EM bonus",
        value: shared && kit.has(1) ? 80 : 0,
      },
      {
        label: "Active Electro-Charged, Bloom and Lunar reaction bonus",
        value: kit.has(6) && within(age, 15) ? 100 * bonus : 0,
        unit: "%",
      },
    );
    return {
      packets,
      facts,
      onField: !off,
      buffs: [
        kit.buff(1, {
          id: "mind",
          target: "team",
          when: (c) => shared && (c.actor === "aino" || c.actor === c.active),
          effect: () => ({ stats: { em: 80 } }),
        }),
        kit.buff(6, {
          id: "invention",
          target: "active",
          duration: 15,
          events: age >= 0 ? [{ time: -age }] : [],
          effect: () => ({
            reactionBonuses: { "Electro-Charged": bonus, Bloom: bonus },
            directBonuses: {
              "Lunar-Charged": bonus,
              "Lunar-Bloom": bonus,
              "Lunar-Crystallize": bonus,
            },
          }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
