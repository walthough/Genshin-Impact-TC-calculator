import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = physicalAttacks([[1], [2], [3, 4]], 7, [5]);
export default {
  stats: ["atk", "healingBonus"],
  actions: {
    ...attacks.actions,
    skill: { label: "Cold Storage" },
    hold: { label: "Off-the-Cuff Cookery" },
    parfait: { label: "Frosty Parfait" },
    burst: { label: "Scoring Cuts" },
    heal: { label: "Rehab Diet tick" },
    ally: { label: "Other active character’s Cryo hit" },
  },
  fields: {
    team: countField("Hydro or Cryo teammates", 3, 3),
    mek: ageField("Cold Storage age"),
    previousShot: ageField("Previous regular Parfait fired by this Mek"),
    blade: ageField("Previous Ousia blade"),
    shred: ageField("Prior Skill or Burst hit on target"),
    cast: ageField("Latest Skill or Burst cast"),
    tick: {
      label: "Rehab Diet tick (one per second)",
      initial: 1,
      min: 1,
      max: 15,
      step: 1,
    },
    wins: countField("Prior doubled heals this Burst", 0, 7),
    roll: { label: "C4 roll (%)", initial: 50, min: 0, max: 99.999 },
    spent: countField("Cold Dish stacks spent", 0, 5),
    targets: { label: "Opponents hit by ally", initial: 1, min: 1, step: 1 },
    ability: countField(
      "Ally used Skill or Burst instead of weapon attack (1 yes)",
      0,
      1,
    ),
    last: ageField("Last special Parfait"),
    count: countField("Special Parfaits fired this Mek", 0, 6),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];
    const packets = attacks.packets(action, n, facts);
    const skill = action === "skill",
      burst = action === "burst",
      hold = action === "hold",
      ally = action === "ally";
    const mek = within(s.mek, e.param3);
    const a4 = kit.talent("passive2").unlocked;
    const shred = a4 ? [0.05, 0.1, 0.15, 0.55][s.team] : 0;
    const crit =
      a4 &&
      s.team === 3 &&
      kit.has(1) &&
      (skill || hold || burst || within(s.cast, 15) || within(s.mek, 15));
    const healing = 1 + s.healingBonus / 100;
    if (skill) {
      packets.push(talentHit("Cold Storage", "skill", "Cryo", e.param1));
      if (!within(s.blade, e.param5))
        packets.push(talentHit("Ousia blade", "skill", "Cryo", e.param4));
      facts.push({ label: "Duration", value: e.param3, unit: "s" });
    }
    if (skill || hold)
      facts.push({
        label: "Cooldown",
        value: hold ? e.param7 : e.param6,
        unit: "s",
      });
    if (action === "parfait" && mek && !within(s.previousShot, 1))
      packets.push(talentHit("Frosty Parfait", "skill", "Cryo", e.param2));
    if (burst) {
      packets.push(talentHit("Scoring Cuts", "burst", "Cryo", q.param1));
      facts.push(
        {
          label: "Healing per party member",
          value: (s.atk * q.param2 + q.param3) * healing,
        },
        { label: "Cooldown", value: q.param4, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      );
    }
    const ticks = kit.talent("passive1").unlocked ? (kit.has(4) ? 15 : 9) : 0;
    if (action === "heal") {
      if (s.wins >= s.tick) throw RangeError("Too many prior doubled heals");
      const chance =
        kit.has(4) && s.wins < 7 && s.tick <= ticks
          ? Math.min(1, s.critRate / 100)
          : 0;
      const doubled = s.roll < chance * 100;
      const base = s.tick <= ticks ? s.atk * 1.3824 * healing : 0;
      facts.push(
        { label: "Active healing", value: base * (doubled ? 2 : 1) },
        { label: "Expected healing this tick", value: base * (1 + chance) },
        { label: "Energy restored", value: doubled ? 2 : 0 },
      );
    }
    const trigger = ally
      ? !s.ability
      : ["normal", "charged", "plunge"].includes(packets[0]?.kind);
    if (trigger && mek && kit.has(6) && s.count < 6 && !within(s.last, 0.5))
      packets.push(
        talentHit("Special-Grade Frosty Parfait", "skill", "Cryo", 5),
      );
    const stock = kit.has(2)
      ? skill
        ? 5
        : within(s.mek, 15)
          ? 5 - s.spent
          : 0
      : 0;
    const used = ally ? Math.min(stock, s.targets) : 0;
    const applied = packets.some(
      (p) => p.kind === "skill" || p.kind === "burst",
    );
    facts.push(
      { label: "Rehab Diet ticks", value: ticks },
      { label: "Cold Dish stacks remaining", value: stock - used },
      { label: "Buffed opponents", value: used },
      {
        label: "Added base damage per buffed opponent",
        value: used ? 2.4 * s.atk : 0,
      },
      { label: "Cryo CRIT DMG bonus", value: crit ? 60 : 0, unit: "%" },
      {
        label: "Hydro and Cryo RES reduction after hit",
        value: applied || within(s.shred, 12) ? shred * 100 : 0,
        unit: "%",
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive2", {
          id: "seasoning",
          target: "team",
          when: (c) =>
            ["Hydro", "Cryo"].includes(c.element) &&
            (within(s.shred, 12) ||
              (skill && c.actor === "escoffier" && c.kindIndex === 1)),
          effect: () => ({ modifiers: { resReduction: shred } }),
        }),
        kit.buff(1, {
          id: "culinary",
          target: "team",
          element: "Cryo",
          when: () => crit,
          effect: () => ({ stats: { critDamage: 0.6 } }),
        }),
        kit.buff(2, {
          id: "dish",
          target: "allies",
          element: "Cryo",
          when: (c) =>
            stock > 0 &&
            c.actor === c.active &&
            ["normal", "charged", "plunge", "skill", "burst"].includes(c.kind),
          effect: () => ({ modifiers: { flatBonus: 2.4 * s.atk } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
