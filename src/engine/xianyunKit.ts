import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(4, 7);
export default {
  stats: ["atk", "baseAtk", "healingBonus"],
  actions: {
    ...attacks.actions,
    charged: { label: "Breeze Bolt" },
    skill: { label: "Skyladder" },
    cancel: { label: "End without Wave" },
    wave: { label: "Driftcloud Wave" },
    burst: { label: "Stars Gather at Dusk" },
    tick: { label: "Starwicker healing tick" },
    ally: { label: "Ally completes plunge" },
  },
  fields: {
    steps: { ...countField("Skyladders this cast", 1, 3), min: 1 },
    struck: countField("Target already hit by this cast’s Skyladder", 0, 1),
    ladder: ageField("Last Skyladder"),
    targets: countField("Wave targets hit", 1),
    heal: ageField("Previous C4 heal"),
    pin1: ageField("Storm Pinion 1"),
    pin2: ageField("Storm Pinion 2"),
    pin3: ageField("Storm Pinion 3"),
    pin4: ageField("Storm Pinion 4"),
    burst: ageField("Stars Gather at Dusk"),
    used: countField("Assistance stacks spent", 0, 8),
    casts: countField("Skill casts since Burst before this cast", 0, 8),
    last: ageField("Last A4 trigger by this attacker"),
    chosen: countField("Selected target receives shockwave bonus", 1, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(action, n, "Anemo"),
      facts: Fact[] = [];
    const wave = action === "wave",
      burst = action === "burst",
      skill = action === "skill";
    const live = within(s.burst, q.param9),
      stacks = burst ? q.param8 : live ? q.param8 - s.used : 0;
    const landing = wave || ["low", "high", "ally"].includes(action);
    const consume = landing && stacks > 0;
    const boosted =
      kit.has(2) &&
      (wave || skill || action === "cancel" || within(s.ladder, 15));
    const atk = s.atk + (boosted ? s.baseAtk * 0.2 : 0);
    const pinions = kit.talent("passive1").unlocked
      ? [s.pin1, s.pin2, s.pin3, s.pin4].filter((age) => within(age, 20)).length
      : 0;
    const crit = [0, 0.04, 0.06, 0.08, 0.1][pinions];
    const flat =
      consume &&
      s.chosen &&
      (!wave || s.targets) &&
      kit.talent("passive2").unlocked &&
      !within(s.last, 0.4)
        ? Math.min(4500, atk) * (kit.has(2) ? 4 : 2)
        : 0;
    let healing = 0;
    if (action === "charged") {
      packets.push(talentHit("Breeze Bolt", "charged", "Anemo", n.param5));
      facts.push({ label: "Stamina cost", value: n.param6 });
    }
    if (skill || wave || action === "cancel") {
      const free = kit.has(6) && live && s.casts < 8;
      facts.push(
        { label: "Skill charges", value: kit.has(1) ? 2 : 1 },
        { label: "Anemo particles", value: wave && s.targets ? 4 : 0 },
        {
          label: "Skill cooldown",
          value: free ? 0 : e.param5 - (action === "cancel" ? 3 : 0),
          unit: "s",
        },
      );
      if (skill && !s.struck)
        packets.push(talentHit("Skyladder", "skill", "Anemo", e.param1));
      if (wave && s.targets) {
        packets.push(
          talentHit(
            "Driftcloud Wave",
            "plunge",
            "Anemo",
            e["param" + (1 + s.steps)],
          ),
        );
        if (kit.has(4) && !within(s.heal, 5))
          healing = atk * [0, 0.5, 0.8, 1.5][s.steps];
      }
    }
    if (burst) {
      packets.push(
        talentHit("Stars Gather at Dusk", "burst", "Anemo", q.param1),
      );
      healing = q.param4 * atk + q.param3;
      facts.push(
        { label: "Energy cost", value: q.param11 },
        { label: "Burst cooldown", value: q.param10, unit: "s" },
      );
    }
    if (action === "tick" && live && s.burst >= q.param7)
      healing = q.param6 * atk + q.param5;
    if (consume)
      packets.push(talentHit("Starwicker", "burst", "Anemo", q.param2));
    facts.push(
      {
        label: "Party healing per member",
        value: healing * (1 + s.healingBonus / 100),
      },
      { label: "Assistance remaining", value: stacks - Number(consume) },
      { label: "Shockwave bonus", value: flat },
      {
        label: "Storm Pinions after hit",
        value: kit.talent("passive1").unlocked
          ? Math.min(4, pinions + (wave ? s.targets : 0))
          : 0,
      },
    );
    return {
      packets,
      facts,
      onField: action !== "ally" && action !== "tick",
      buffs: [
        kit.buff(2, {
          id: "ladder",
          target: "self",
          when: () => boosted,
          effect: () => ({ stats: { atkPct: 0.2 } }),
        }),
        kit.buff("passive1", {
          id: "pinion",
          target: "team",
          kind: "plunge",
          effect: () => ({ stats: { critRate: crit } }),
        }),
        kit.buff("passive2", {
          id: "shockwave",
          target: "active",
          kind: "plunge",
          when: () => flat > 0,
          effect: () => ({ modifiers: { flatBonus: flat } }),
        }),
        kit.buff(6, {
          id: "wave",
          target: "self",
          kind: "plunge",
          when: () => wave,
          effect: () => ({
            stats: { critDamage: [0, 0.15, 0.35, 0.7][s.steps] },
          }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
