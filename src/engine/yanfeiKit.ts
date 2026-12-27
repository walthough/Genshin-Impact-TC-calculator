import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(3, 16);
export default {
  stats: ["atk", "hp"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Signed Edict" },
    burst: { label: "Done Deal" },
    grant: { label: "Scheduled Brilliance grant" },
  },
  fields: {
    seals: countField("Scarlet Seals before action", 0, 4),
    age: { label: "Time since last Seal (s)", initial: 0, min: 0 },
    spent: countField("Previous charged attack Seals", 0, 4),
    previous: ageField("Previous charged attack"),
    burstAge: ageField("Uninterrupted Brilliance"),
    enemyHp: { label: "Enemy HP (%)", initial: 100, min: 0, max: 100 },
    crit: countField("Charged hit scored a CRIT (0 or 1)", 0, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets = attacks.packets(action, n, "Pyro");
    const cap = kit.has(6) ? 4 : 3;
    const seals = s.age < n.param19 ? Math.min(cap, s.seals) : 0;
    let next = seals;
    const charged = action === "charged",
      burst = action === "burst";
    const active = burst || within(s.burstAge, q.param3);
    if (
      packets[0]?.kind === "normal" ||
      (action === "grant" &&
        active &&
        s.burstAge >= q.param4 &&
        Number.isInteger(s.burstAge / q.param4))
    )
      next = Math.min(cap, seals + 1);
    if (charged) {
      packets.push(
        talentHit("Charged", "charged", "Pyro", n["param" + (4 + seals)]),
      );
      if (s.crit && kit.talent("passive2").unlocked)
        packets.push(talentHit("Blazing Eye", "charged", "Pyro", 0.8));
      facts.push(
        {
          label: "Stamina cost",
          value: n.param14 * (1 - seals * (n.param15 + (kit.has(1) ? 0.1 : 0))),
        },
        {
          label: "Interruption resistance seals during release",
          value: kit.has(1) ? seals : 0,
        },
        { label: "Seals consumed", value: seals },
      );
      next = 0;
    }
    if (action === "skill" || burst) {
      packets.push(
        talentHit(
          burst ? "Done Deal" : "Signed Edict",
          burst ? "burst" : "skill",
          "Pyro",
          burst ? q.param1 : e.param1,
        ),
      );
      next = cap;
      facts.push({
        label: "Cooldown",
        value: burst ? q.param5 : e.param2,
        unit: "s",
      });
      if (burst) {
        facts.push(
          { label: "Duration", value: q.param3, unit: "s" },
          { label: "Energy cost", value: q.param6 },
        );
        if (kit.has(4))
          facts.push(
            { label: "Shield absorption", value: 0.45 * s.hp },
            { label: "Against Pyro", value: 1.125 * s.hp },
            { label: "Shield duration", value: 15, unit: "s" },
          );
      }
    }
    facts.push(
      { label: "Seals after action", value: next },
      {
        label: "Stamina reduction after action",
        value: 100 * next * n.param15,
        unit: "%",
      },
    );
    const spent = charged
      ? seals
      : within(s.previous, 6)
        ? Math.min(cap, s.spent)
        : 0;
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "proviso",
          target: "self",
          element: "Pyro",
          effect: () => ({ modifiers: { extraBonus: 0.05 * spent } }),
        }),
        kit.buff("combat3", {
          id: "brilliance",
          target: "self",
          kind: "charged",
          when: () => active,
          effect: () => ({ modifiers: { extraBonus: q.param2 } }),
        }),
        kit.buff(2, {
          id: "interpretation",
          target: "self",
          kind: "charged",
          when: () => s.enemyHp < 50,
          effect: () => ({ stats: { critRate: 0.2 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
