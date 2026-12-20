import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

import { revelationFields, stellarBolt } from "./electroRevelation";
const basic = physicalAttacks([[1], [2], [3, 4], [5]], 8, [6]);
const wolf = physicalAttacks([[1], [2], [3], [4, 5], [6]], 9, [7]);
export default {
  stats: ["atk", "em"],
  actions: {
    ...wolf.actions,
    skill: { label: "Chasmic Soulfarer" },
    burst: { label: "Wolf’s Swiftness" },
    reaction: { label: "Cyno triggers listed reaction" },
    ally: { label: "Swapped ally triggers listed reaction" },
  },
  fields: {
    ...revelationFields,
    age: ageField("Pactsworn entry"),
    short: countField("Entered via Revelation Skill (0 or 1)", 0, 1),
    extensions: countField("Prior Burst extensions", 0, 2),
    eye: countField("Endseer active (0 or 1)", 0, 1),
    judge: ageField("Latest Judication"),
    stacks: countField("Electro bonus stacks", 0, 5),
    last: ageField("Last C2 normal stack"),
    jackal: countField("Jackal stacks", 0, 8),
    gain: ageField("Latest Jackal grant"),
    bolt: ageField("Last C6 bolt"),
    refunds: countField("Previous C4 party refunds", 0, 5),
    refund: ageField("Previous C4 return to Cyno"),
    together: countField("Entered in Polestar Field (0 or 1)", 0, 1),
    stars: countField("Together We Rise stacks before hit", 0, 5),
    starAge: ageField("Previous Stellar stack"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const cast = action === "burst",
      skill = action === "skill",
      ally = action === "ally";
    const short = !!s.short && !cast && !!s.revelation;
    const span = short
      ? 6
      : Math.min(18, q.param13 + (cast ? 0 : s.extensions) * e.param3);
    const active = cast || within(s.age, span);
    const enters = skill && !active && !!s.revelation;
    const a1 = kit.talent("passive1").unlocked,
      a4 = kit.talent("passive2").unlocked;
    const judge = active && skill && a1 && !!s.eye;
    const together =
      !!s.revelation && active && kit.has(1) && (cast ? s.field : s.together);
    const stars = together && kit.has(2) ? s.stars : 0;
    const packets = active
      ? wolf.packets(action, q, facts)
      : basic.packets(action, n, facts);
    if (active)
      for (const p of packets) {
        p.element = "Electro";
        if (p.kind === "normal" && a4)
          p.additionalScaling = [{ stat: "em", coefficient: 1.5 }];
      }
    if (action === "n5" && !active)
      facts.push({ label: "Normal 5", value: "Requires Pactsworn" });
    const normal = packets[0]?.kind === "normal";
    const charge = packets[0]?.kind === "charged";
    function bolt(stellar: boolean, index: number) {
      const p = stellar
        ? stellarBolt("Starsame " + index, s, 2, 0.16 * stars)
        : talentHit("Duststalker " + index, "skill", "Electro", 1);
      if (a4)
        p.additionalScaling = [{ stat: "em", coefficient: stellar ? 6 : 2.5 }];
      packets.push(p);
    }
    if (skill) {
      packets.push(
        talentHit(
          active ? "Mortuary Rite" : "Thrust",
          "skill",
          "Electro",
          active ? e.param2 : e.param1,
        ),
      );
      if (judge)
        for (let i = 1; i <= 3; i++) bolt(!!s.revelation && !!s.field, i);
      facts.push({
        label: "Skill cooldown",
        value: active ? e.param5 : e.param4,
        unit: "s",
      });
    }
    if (cast)
      facts.push(
        { label: "Cooldown", value: q.param14, unit: "s" },
        { label: "Energy cost", value: q.param15 },
      );
    const jackal = active && a1 && kit.has(6);
    let stacks = jackal && !cast && within(s.gain, 8) ? s.jackal : 0;
    if (jackal && (cast || judge)) stacks = Math.min(8, stacks + 4);
    if (normal && stacks && !within(s.bolt, 0.4)) {
      bolt(!!together, 1);
      stacks--;
    }
    const electro = kit.has(2) && within(s.last, 4) ? s.stacks : 0;
    const speed =
      a1 &&
      kit.has(1) &&
      (cast || judge || within(s.judge, 10) || (!short && within(s.age, 10)));
    facts.push(
      {
        label: "Pactsworn duration after action",
        value: ally
          ? 0
          : enters
            ? 6
            : active
              ? Math.min(18, span + (skill && !short ? e.param3 : 0))
              : 0,
        unit: "s",
      },
      { label: "Jackal stacks after action", value: ally ? 0 : stacks },
      { label: "Normal attack speed bonus", value: speed ? 20 : 0, unit: "%" },
      {
        label: "Electro stacks after action",
        value: Math.min(
          5,
          electro + Number(kit.has(2) && normal && !within(s.last, 0.1)),
        ),
      },
      { label: "Together We Rise EM", value: together ? 200 : 0 },
      {
        label: "Stellar bonus after action",
        value:
          16 *
          Math.min(
            5,
            stars +
              Number(
                together &&
                  kit.has(2) &&
                  (normal || charge) &&
                  !within(s.starAge, 0.1),
              ),
          ),
        unit: "%",
      },
    );
    if (action === "reaction")
      facts.push({
        label: "Energy per ally",
        value: active && kit.has(4) && s.refunds < 5 ? 3 : 0,
      });
    if (ally)
      facts.push({
        label: "Energy returned to Cyno",
        value: together && kit.has(4) && !within(s.refund, 18) ? 20 : 0,
      });
    return {
      packets,
      facts,
      onField: !ally,
      buffs: [
        kit.buff("combat3", {
          id: "wolf",
          target: "self",
          when: () => active && !ally,
          effect: () => ({ stats: { em: q.param12 } }),
        }),
        kit.buff("passive1", {
          id: "judication",
          target: "self",
          kind: "skill",
          when: (c) => judge && c.kindIndex === 0,
          effect: () => ({ modifiers: { extraBonus: 0.35 } }),
        }),
        kit.buff(1, {
          id: "rise",
          target: "active",
          when: () => !!together,
          effect: () => ({ stats: { em: 200 } }),
        }),
        kit.buff(2, {
          id: "ceremony",
          target: "self",
          element: "Electro",
          effect: () => ({ modifiers: { extraBonus: 0.1 * electro } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
