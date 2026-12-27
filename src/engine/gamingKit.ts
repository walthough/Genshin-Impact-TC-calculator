import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(4, 9);
export default {
  stats: ["atk", "baseAtk", "hp", "hpPercent", "healingBonus"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged spin" },
    finish: { label: "Charged finisher" },
    pounce: { label: "Pounce without plunge" },
    cloud: { label: "Charmed Cloudstrider" },
    burst: { label: "Suanni’s Gilded Dance" },
    link: { label: "Man Chai returns" },
    heal: { label: "A1 recovery sequence" },
  },
  fields: {
    burstAge: ageField("Wushou Stance, reset to −1 after swapping"),
    away: countField("Man Chai already on field (0 or 1)", 0, 1),
    overflow: ageField("Latest overheal"),
    last: ageField("Last C4 refund"),
    ticks: countField("A1 ticks to evaluate", 4, 4),
    hit: countField("Cloudstrider connects (0 or 1)", 1, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets = attacks.packets(action, n, "Physical");
    const cloud = action === "cloud",
      cast = action === "burst";
    const stance = cast || within(s.burstAge, q.param3);
    facts.push(
      { label: "Brief Pyro application to Gaming", value: cast ? "Yes" : "No" },
      {
        label: "Interruption resistance",
        value: stance ? "Increased" : "Unchanged",
      },
    );
    const a4 = kit.talent("passive2").unlocked;
    let hp = (s.hpPercent / 100) * s.hp,
      over = false;
    function heal(rate: number, count: number) {
      let total = 0;
      for (let i = 0; i < count; i++) {
        const amount =
          rate *
          s.hp *
          (1 + s.healingBonus / 100) *
          (a4 && hp < s.hp * 0.5 ? 1.2 : 1);
        total += amount;
        over ||= hp + amount > s.hp;
        hp = Math.min(s.hp, hp + amount);
      }
      facts.push(
        { label: "Gross healing", value: total },
        { label: "C2 triggered", value: Number(kit.has(2) && over) },
      );
    }
    if (action === "spin" || action === "finish") {
      packets.push(
        talentHit(
          "Charged",
          "charged",
          "Physical",
          action === "spin" ? n.param5 : n.param6,
        ),
      );
      facts.push(
        { label: "Stamina per second", value: n.param7 },
        { label: "Maximum duration", value: n.param8, unit: "s" },
      );
    }
    if (cloud || action === "pounce") {
      facts.push(
        { label: "Skill cooldown", value: e.param3, unit: "s" },
        {
          label: "Summon Man Chai",
          value: Number(stance && !s.away && s.hpPercent > 50),
        },
      );
      if (cloud) {
        if (s.hit)
          packets.push(talentHit("Cloudstrider", "plunge", "Pyro", e.param1));
        hp -= Math.max(0, Math.min(e.param2 * s.hp, hp - 0.1 * s.hp));
        facts.push(
          {
            label: "Energy restored",
            value: kit.has(4) && s.hit && !within(s.last, 0.2) ? 2 : 0,
          },
          {
            label: "Recovery ticks",
            value: s.hit && kit.talent("passive1").unlocked ? 4 : 0,
          },
        );
      }
    }
    if (cast) {
      heal(q.param2, 1);
      packets.push(talentHit("Man Chai Smash", "burst", "Pyro", q.param1));
      facts.push(
        { label: "Duration", value: q.param3, unit: "s" },
        { label: "Cooldown", value: q.param4, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      );
    }
    if (action === "link") {
      facts.push({ label: "Skill cooldown reset", value: Number(stance) });
      if (kit.has(1) && stance) heal(0.15, 1);
    }
    if (action === "heal" && kit.talent("passive1").unlocked)
      heal(0.015, s.ticks);
    facts.push({ label: "HP after action", value: hp });
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive2", {
          id: "prosperity",
          target: "self",
          when: () => cloud && s.hpPercent >= 50,
          effect: () => ({ modifiers: { extraBonus: 0.2 } }),
        }),
        kit.buff(2, {
          id: "blossoms",
          target: "self",
          when: () => over || within(s.overflow, 5),
          effect: () => ({ stats: { atkPct: 0.2 } }),
        }),
        kit.buff(6, {
          id: "beasts",
          target: "self",
          when: () => cloud,
          effect: () => ({ stats: { critRate: 0.2, critDamage: 0.4 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
