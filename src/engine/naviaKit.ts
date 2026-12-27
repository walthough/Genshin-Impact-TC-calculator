import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks([[1], [2], [3, 3, 3], [4]], 9);
// KQM Navia guide, Skill table indexed by the number that connect.
const contactScale = [1, 1.05, 1.1, 1.15, 1.2, 1.36, 1.4, 1.6, 5 / 3, 1.9, 2];
export default {
  stats: ["baseAtk", "atk"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged spin" },
    finish: { label: "Finishing slash" },
    pickup: { label: "Party collects shard" },
    lunar: { label: "Lunar-Crystallize" },
    skill: { label: "Gunbrella" },
    burst: { label: "Initial bombardment" },
    support: { label: "Cannon Fire Support hit" },
  },
  fields: {
    allies: countField("Pyro, Hydro, Electro or Cryo allies", 0, 3),
    stacks: countField("Crystal Shrapnel", 0, 6),
    age: { label: "Seconds since stack gain", initial: 0, min: 0 },
    hits: {
      ...countField("Shardshots hit (−1 = miss, 0 = all fired)", 0, 11),
      min: -1,
    },
    bladeMiss: countField("Surging Blade misses (1 yes)", 0, 1),
    held: countField("Shards collected while aiming", 0, 6),
    last: ageField("Last Lunar stack"),
    blade: ageField("Previous Surging Blade"),
    defer: countField("Resolve C2 cannon hit separately (0 or 1)", 0, 1),
    cannon: ageField("Previous cannon stack"),
    shred: ageField("Previous Burst hit"),
    shot: ageField("Previous Gunbrella shot"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const infused = kit.talent("passive1").unlocked && within(s.shot, 4);
    const element = infused ? "Geo" : "Physical";
    const packets = attacks.packets(action, n, element),
      facts: Fact[] = [];
    const skill = action === "skill",
      burst = action === "burst",
      cannon =
        action === "support" ||
        (skill && s.hits !== -1 && kit.has(2) && !s.defer);
    const prior = within(s.age, e.param3) ? s.stacks : 0;
    const used = skill ? Math.min(6, prior + s.held) : 0;
    const first = Math.min(3, used),
      extra = used - first;
    const gain =
      action === "pickup" ||
      (action === "lunar" && !within(s.last, 1)) ||
      ((burst || cannon) && !within(s.cannon, q.param6));
    const left = skill ? (kit.has(6) ? extra : 0) : prior;
    if (action === "spin" || action === "finish") {
      packets.push(
        talentHit(
          "Charged slash",
          "charged",
          element,
          action === "spin" ? n.param5 : n.param6,
        ),
      );
      facts.push(
        { label: "Stamina per second", value: n.param7 },
        { label: "Maximum duration", value: n.param8, unit: "s" },
      );
    }
    if (skill) {
      const fired = 5 + first * 2;
      const hits = s.hits === -1 ? 0 : s.hits || fired;
      if (hits > fired) throw new Error(`Only ${fired} Shardshots fired`);
      if (hits)
        packets.push(
          talentHit(
            "Rosula Shardshots",
            "skill",
            "Geo",
            e.param1 * contactScale[hits - 1],
          ),
        );
      if (!s.bladeMiss && !within(s.blade, e.param6))
        packets.push(talentHit("Surging Blade", "skill", "Geo", e.param5));
      facts.push(
        { label: "Shardshots fired", value: fired },
        { label: "Shardshots hit", value: hits },
        { label: "Charges", value: 2 },
        { label: "Charge cooldown", value: e.param4, unit: "s" },
        { label: "Energy restored", value: kit.has(1) ? first * 3 : 0 },
        {
          label: "Burst cooldown reduction",
          value: kit.has(1) ? first : 0,
          unit: "s",
        },
      );
    }
    if (burst) {
      packets.push(talentHit("Bombardment", "burst", "Geo", q.param1));
      facts.push(
        { label: "Support duration", value: q.param3, unit: "s" },
        { label: "Cooldown", value: q.param4, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      );
    }
    if (cannon)
      packets.push(talentHit("Cannon Fire Support", "burst", "Geo", q.param2));
    facts.push(
      {
        label: "Shrapnel after event",
        value: Math.min(6, left + Number(gain)),
      },
      {
        label: "Duration remaining",
        value: gain || (skill && left) ? e.param3 : left ? e.param3 - s.age : 0,
        unit: "s",
      },
      {
        label: "Geo RES reduction after hit",
        value: kit.has(4) && (burst || cannon || within(s.shred, 8)) ? 20 : 0,
        unit: "%",
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "infusion",
          target: "self",
          when: (c) =>
            infused && ["normal", "charged", "plunge"].includes(c.kind),
          effect: () => ({ modifiers: { extraBonus: 0.4 } }),
        }),
        kit.buff("passive2", {
          id: "team",
          target: "self",
          effect: () => ({ stats: { atkPct: 0.2 * Math.min(2, s.allies) } }),
        }),
        kit.buff("combat2", {
          id: "gunbrella",
          target: "self",
          when: (c) => s.hits !== -1 && c.kind === "skill" && c.kindIndex === 0,
          effect: () => ({
            modifiers: { extraBonus: extra * e.param2 },
            stats: {
              critRate: kit.has(2) ? 0.12 * first : 0,
              critDamage: kit.has(6) ? 0.45 * extra : 0,
            },
          }),
        }),
        kit.buff(4, {
          id: "salute",
          target: "team",
          when: (c) => within(s.shred, 8) && c.element === "Geo",
          effect: () => ({ modifiers: { resReduction: 0.2 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
