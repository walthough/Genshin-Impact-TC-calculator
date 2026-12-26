import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1, 2], [3], [4], [5, 6], [7], [8]], 11);
export default {
  stats: ["atk", "hp", "hpPercent", "def", "baseDef"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Lemniscatic Wind Cycling" },
    burst: { label: "Bane of All Evil" },
    bench: { label: "Off field" },
  },
  fields: {
    burstAge: ageField("Uninterrupted Yaksha Mask"),
    skillAge: ageField("Previous Skill"),
    stacks: countField("Previous A4 stacks", 0, 3),
    targets: countField("Distinct targets hit on landing", 1),
    last: ageField("Last qualifying C6 plunge this Burst"),
    charges: countField("Skill charges before plunge", 0, 3),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const off = action === "bench";
    const age = action === "burst" ? 0 : s.burstAge;
    const mask = !off && within(age, q.param3);
    const packets = attacks.packets(action, n, mask ? "Anemo" : "Physical");
    if (action === "charged") {
      packets.push(
        talentHit("Charged", "charged", mask ? "Anemo" : "Physical", n.param9),
      );
      facts.push({ label: "Stamina cost", value: n.param10 });
    }
    const stacks =
      within(s.skillAge, 7) && kit.talent("passive2").unlocked ? s.stacks : 0;
    const cap = kit.has(1) ? 3 : 2;
    if (action === "skill") {
      packets.push(talentHit("Wind Cycling", "skill", "Anemo", e.param1));
      facts.push(
        { label: "Cooldown", value: e.param2, unit: "s" },
        {
          label: "Ignore cooldown",
          value: Number(kit.has(6) && mask && within(s.last, 1)),
        },
        {
          label: "A4 stacks after Skill",
          value: kit.talent("passive2").unlocked ? Math.min(3, stacks + 1) : 0,
        },
      );
    }
    if (packets[0]?.kind === "plunge") {
      // gcsim attaches C6 to low and high landings only.
      const trigger =
        mask && kit.has(6) && action !== "collision" && s.targets >= 2;
      facts.push(
        {
          label: "Charges after plunge",
          value: Math.min(cap, s.charges + Number(trigger)),
        },
        { label: "Ignore cooldown window", value: Number(trigger), unit: "s" },
      );
    }
    if (mask)
      facts.push(
        {
          label: "Next HP drain at current HP",
          value: ((s.hp * s.hpPercent) / 100) * q.param2,
        },
        { label: "Mask duration", value: q.param3, unit: "s" },
        { label: "Burst cooldown", value: q.param4, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      );
    facts.push(
      { label: "Maximum charges", value: cap },
      { label: "ER bonus", value: off && kit.has(2) ? 25 : 0, unit: "%" },
      {
        label: "DEF",
        value: s.def + (kit.has(4) && s.hpPercent < 50 ? s.baseDef : 0),
      },
    );
    return {
      packets,
      facts,
      onField: !off,
      buffs: [
        kit.buff("combat3", {
          id: "mask",
          target: "self",
          when: (c) => mask && ["normal", "charged", "plunge"].includes(c.kind),
          effect: () => ({ modifiers: { extraBonus: q.param1 } }),
        }),
        kit.buff("passive1", {
          id: "tamer",
          target: "self",
          when: () => mask,
          effect: () => ({
            modifiers: {
              extraBonus: 0.05 * Math.min(5, 1 + Math.floor(age / 3)),
            },
          }),
        }),
        kit.buff("passive2", {
          id: "dissolution",
          target: "self",
          kind: "skill",
          effect: () => ({ modifiers: { extraBonus: 0.15 * stacks } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
