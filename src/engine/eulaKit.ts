import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2], [3, 3], [4], [5, 5]], 10);
export default {
  stats: ["atk", "baseDef", "def"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged strike" },
    finish: { label: "Charged finisher" },
    tap: { label: "Icetide Vortex press" },
    hold: { label: "Hold and follow-ups" },
    burst: { label: "Glacial Illumination cast" },
    lightfall: { label: "Lightfall detonation" },
  },
  fields: {
    hearts: countField("Grimheart stacks", 0, 2),
    heartAge: { label: "Last Grimheart gain (s ago)", initial: 1, min: 0 },
    spent: countField("Stacks consumed by previous hold", 0, 2),
    holdAge: ageField("Previous hold"),
    enemyHp: { label: "Target HP (%)", initial: 100, min: 0, max: 100 },
    hits: countField("Qualifying hits spaced at least 0.1s apart", 0, 30),
    rolls: countField("Successful C6 extra stacks", 0, 30),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets = attacks.packets(action, n, "Physical");
    let hearts = s.heartAge < e.param13 ? s.hearts : 0;
    const used = action === "hold" ? hearts : 0;
    if (action === "spin" || action === "finish") {
      packets.push(
        talentHit(
          "Charged",
          "charged",
          "Physical",
          action === "spin" ? n.param6 : n.param7,
        ),
      );
      facts.push(
        { label: "Stamina per second", value: n.param8 },
        { label: "Maximum duration", value: n.param9, unit: "s" },
      );
    }
    if (action === "tap" || action === "hold") {
      const tap = action === "tap";
      packets.push(
        talentHit("Icetide Vortex", "skill", "Cryo", tap ? e.param1 : e.param2),
      );
      if (tap && s.heartAge >= 0.3) hearts++;
      if (!tap) hearts = 0;
      facts.push({
        label: "Skill cooldown",
        value: tap || kit.has(2) ? e.param7 : e.param8,
        unit: "s",
      });
      for (let i = 1; i <= used; i++)
        packets.push(
          talentHit("Icewhirl Brand " + i, "skill", "Cryo", e.param3),
        );
      if (used === 2 && kit.talent("passive1").unlocked)
        packets.push(
          talentHit("Shattered Lightfall", "burst", "Physical", q.param2 * 0.5),
        );
      if (used)
        facts.push(
          { label: "RES reduction duration", value: e.param6, unit: "s" },
          {
            label: "Physical bonus duration",
            value: kit.has(1) ? 6 + 6 * used : 0,
            unit: "s",
          },
        );
    }
    if (action === "burst") {
      packets.push(talentHit("Initial slash", "burst", "Cryo", q.param1));
      const reset = kit.talent("passive2").unlocked;
      if (reset) hearts++;
      facts.push(
        { label: "Skill cooldown reset", value: Number(reset) },
        { label: "Maximum sword duration", value: 7, unit: "s" },
        { label: "Cooldown", value: q.param5, unit: "s" },
        { label: "Energy cost", value: q.param6 },
      );
    }
    if (action === "lightfall") {
      if (kit.has(6) && s.rolls > s.hits)
        throw RangeError("C6 successes exceed qualifying hits");
      const stacks = Math.min(
        q.param4,
        s.hits + (kit.has(6) ? 5 + s.rolls : 0),
      );
      packets.push(
        talentHit(
          "Lightfall Sword",
          "burst",
          "Physical",
          q.param2 + stacks * q.param3,
        ),
      );
      facts.push({ label: "Sword stacks", value: stacks });
    }
    hearts = Math.min(2, hearts);
    facts.push(
      { label: "Grimheart after action", value: hearts },
      {
        label: "DEF after action",
        value: s.def + hearts * e.param9 * s.baseDef,
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("combat2", {
          id: "vortex",
          target: "team",
          when: (c) =>
            ["Physical", "Cryo"].includes(c.element) &&
            ((s.spent > 0 && within(s.holdAge, e.param6)) ||
              (used > 0 && !(c.kind === "skill" && c.kindIndex === 0))),
          effect: (c) => ({
            modifiers: {
              resReduction: c.element === "Cryo" ? e.param5 : e.param4,
            },
          }),
        }),
        kit.buff(1, {
          id: "tide",
          target: "self",
          element: "Physical",
          when: () =>
            used > 0 || (s.spent > 0 && within(s.holdAge, 6 + 6 * s.spent)),
          effect: () => ({ modifiers: { extraBonus: 0.3 } }),
        }),
        kit.buff(4, {
          id: "inferiors",
          target: "self",
          element: "Physical",
          kind: "burst",
          when: () => s.enemyHp < 50,
          effect: () => ({ modifiers: { extraBonus: 0.25 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
