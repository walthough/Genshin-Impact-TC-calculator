import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
import { swirlFields, swirlRadiance } from "./cryoRadiance";
const attacks = physicalAttacks([[1], [2], [3, 3], [4], [5], [6]], 9, [7]);
export default {
  stats: ["atk", "baseAtk", "em"],
  actions: {
    ...attacks.actions,
    skill: { label: "The Art of Victory" },
    sword: { label: "Windborne Sword" },
    burst: { label: "For the Tsaritsa!" },
    transpose: { label: "Transpose" },
  },
  fields: {
    mode: ageField("Active Armed for Action"),
    uses: countField("Previous Sword casts this mode", 0, 6),
    quarters: countField("Sword Essence in quarter stacks", 8, 20),
    last: ageField("Unspent Lv. 3 Transpose window"),
    wind: countField("Other Anemo or Cryo allies", 0, 3),
    others: countField("Other elements", 0, 3),
    ...swirlFields,
    stellar: { label: "Other Stellar Swirl bonus (%)", initial: 0, min: 0 },
    ...Object.fromEntries(
      Array.from({ length: 6 }, (_, i) => [
        "stack" + i,
        ageField("Disciplinary Action " + (i + 1) + " since reset"),
      ]),
    ),
  },
  evaluate(k, a, s) {
    if (s.wind + s.others > 3) throw RangeError("Too many allies");
    const n = k.talent("combat1").parameters,
      e = k.talent("combat2").parameters,
      q = k.talent("combat3").parameters;
    const facts: Fact[] = [],
      packets = attacks.packets(a, n, facts);
    const limit = k.has(1) ? 6 : 5,
      live = within(s.mode, e.param12) && s.uses < limit,
      level = Math.min(3, 1 + s.uses);
    const free = k.has(1) && s.uses === 2,
      sword = a === "sword" && live && (free || s.quarters >= 4),
      cast = a === "skill",
      burst = a === "burst",
      transpose = a === "transpose" && k.has(6) && within(s.last, 5);
    const radiant = swirlRadiance(s),
      factor =
        radiant && k.talent("passive2").unlocked ? (k.has(4) ? 3 : 1) : 0;
    const prior = Array.from({ length: 6 }, (_, i) => s["stack" + i]).filter(
      (x) => within(x, 20),
    ).length;
    const stacks = !k.talent("passive1").unlocked
      ? 0
      : cast
        ? k.has(2)
          ? 6
          : 0
        : live && k.has(2)
          ? 6
          : Math.min(6, prior + Number(sword || burst));
    const pct =
        0.06 * factor * (1 + s.wind) + (k.has(2) && stacks === 6 ? 0.4 : 0),
      em = 25 * factor * s.others;
    const baseBonus = Math.min(0.14, 0.00007 * (s.atk + s.baseAtk * pct));
    function blade(label: string, ordinary: number, stellar: number) {
      const p = talentHit(
        label,
        radiant ? "proc" : burst ? "burst" : "skill",
        "Anemo",
        (radiant ? stellar : ordinary) * (1 + 0.1 * stacks),
      );
      if (radiant)
        p.direct = {
          event: { name: "Stellar Swirl", element: "Anemo" },
          baseBonus,
          reactionBonus: s.stellar / 100 + (live && k.has(1) ? 0.2 : 0),
          elevation: k.has(6) ? 0.2 : 0,
        };
      packets.push(p);
    }
    const pinion = live && (packets.length > 0 || transpose);
    if (live) for (const p of packets) p.element = "Anemo";
    if (cast) packets.push(talentHit("Victory", "skill", "Anemo", e.param1));
    if (sword) {
      if (level < 3)
        packets.push(
          talentHit(
            "Windborne Sword",
            "skill",
            "Anemo",
            level === 1 ? e.param2 : e.param3,
          ),
        );
      if (level === 2) blade("Spirit Blade", e.param4, e.param5);
      if (level === 3) {
        for (let i = 1; i <= 4; i++) blade("Blade " + i, e.param6, e.param7);
        blade("Finisher", e.param8, e.param9);
      }
    }
    if (burst) blade("Burst blade", q.param1, q.param2);
    if (transpose) {
      packets.push(talentHit("Transpose", "skill", "Anemo", 1.5));
      blade("Transpose blade", 2, 2);
    }
    if (pinion)
      packets.push(talentHit("Wind pinion", "skill", "Anemo", e.param10));
    const exit = sword && s.uses + 1 === limit;
    const gain = burst ? 4 : pinion ? (a === "charged" ? 2 : 1) : 0;
    facts.push(
      {
        label: "Interruption resistance after action",
        value: Number(cast || (live && !exit)),
      },
      {
        label: "Next Sword level",
        value: cast ? 1 : live && !exit ? Math.min(3, level + Number(sword)) : 0,
      },
      { label: "Sword level used", value: sword ? level : 0 },
      {
        label: "Essence after",
        value: cast
          ? 2
          : exit || !live
            ? 0
            : Math.min(5, (s.quarters + gain) / 4 - Number(sword && !free)),
      },
      { label: "Armed after", value: Number(cast || (live && !exit)) },
      { label: "Disciplinary Action", value: stacks },
      { label: "EM gained", value: em },
      {
        label: "Party Stellar Swirl base bonus",
        value: 100 * baseBonus,
        unit: "%",
      },
      { label: "Skill cooldown", value: e.param14, unit: "s" },
      { label: "Burst cooldown", value: q.param3, unit: "s" },
      { label: "Energy cost", value: q.param4 },
    );
    return {
      packets,
      facts,
      buffs: [
        k.buff("combat2", {
          id: "discipline",
          target: "self",
          effect: () => ({ stats: { atkPct: pct, em } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
