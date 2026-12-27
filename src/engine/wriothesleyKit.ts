import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
import { revelationFields, stellarBolt } from "./electroRevelation";
const attacks = standardAttacks([[1], [2], [3], [4, 5], [6]], 9);
export default {
  stats: ["baseAtk", "atk", "hp", "hpPercent", "healingBonus", "em"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged fist" },
    skill: { label: "Icefang Rush" },
    burst: { label: "Darkgold Wolfbite" },
    change: { label: "External HP change" },
    overflow: { label: "Receive excess healing" },
  },
  fields: {
    ...revelationFields,
    age: ageField("Uninterrupted Chilling Penalty age"),
    extended: countField("Already extended by C1", 0, 1),
    cost: ageField("Previous HP cost"),
    stacks: countField("Prior Edicts", 0, 5),
    ready: countField("Rebuke already held", 0, 1),
    last: ageField("Previous Rebuke gain"),
    blade: ageField("Previous Ousia blade"),
    off: countField("Off field during external overheal", 0, 1),
    speed: ageField("Last on-field overheal"),
    team: ageField("Last off-field overheal"),
    luster: ageField("Previous Luster with unused C1 bonus"),
    fifth: ageField("Previous enhanced fifth hit"),
    heal: ageField("Previous Luster heal"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [],
      packets = attacks.packets(action, n, "Cryo");
    const a1 = kit.talent("passive1").unlocked,
      a4 = kit.talent("passive2").unlocked;
    const rad = a1 && !!s.revelation && !!s.field;
    const extended = kit.has(1) && a1 && !!s.extended;
    const duration = e.param3 + (extended ? 4 : 0);
    const start = action === "skill",
      off = action === "overflow" && !!s.off;
    const stance = !off && !start && within(s.age, duration);
    const stacks = stance && a4 ? s.stacks : 0;
    const full = kit.has(2) && s.revelation && stacks === 5;
    const normal = packets[0]?.kind === "normal",
      enhanced = normal && stance && s.hpPercent > 50;
    const cost = enhanced && !within(s.cost, 0.1) ? e.param2 : 0;
    const available = a1 && !within(s.last, kit.has(1) ? 2.5 : 5);
    const ready = a1 && (!!s.ready || (s.hpPercent < 60 && (rad || available)));
    const after =
      ready ||
      (available && kit.has(1) && stance && action === "n5") ||
      ((available || rad) && s.hpPercent - 100 * cost < 60);
    const charged = action === "charged",
      rebuke = charged && ready;
    const extend = rebuke && stance && kit.has(1) && !extended;
    if (normal)
      for (const p of packets)
        p.coefficient *= (enhanced ? e.param1 : 1) * (full && !rad ? 1.25 : 1);
    if (charged) {
      packets.push(
        talentHit(
          rebuke ? (rad ? "Luster" : "Rebuke") : "Charged",
          "charged",
          "Cryo",
          n.param7 * (full && !rad ? 1.3 : 1),
        ),
      );
      facts.push({ label: "Stamina cost", value: rebuke ? 0 : n.param8 });
    }
    const fifth = enhanced && action === "n5";
    if (rad && kit.has(1)) {
      facts.push(
        {
          label: "C1 bonus remaining for next enhanced fifth hit",
          value: rebuke ? 5 : !fifth && within(s.luster, 5) ? 5 - s.luster : 0,
          unit: "s",
        },
        {
          label: "C1 bonus remaining for Luster hits",
          value: fifth ? 5 : within(s.fifth, 5) ? 5 - s.fifth : 0,
          unit: "s",
        },
      );
    }
    const stellar = rad && (rebuke || fifth || (enhanced && action === "n3"));
    if (stellar) {
      const ratio = (rebuke ? 1 : fifth ? 0.8 : 0.6) * (full ? 1.5 : 1);
      const bonus =
        0.3 +
        (kit.has(1) &&
        ((fifth && within(s.luster, 5)) || (rebuke && within(s.fifth, 5)))
          ? 0.5
          : 0);
      const base = packets[0].coefficient;
      packets[0] = stellarBolt(
        packets[0].label,
        s,
        base * ratio,
        bonus,
        "Cryo",
      );
      if (kit.has(6) && (rebuke || fifth))
        packets.push(stellarBolt("Icicle", s, base * 0.2, 0.3, "Cryo"));
    } else if (rebuke && kit.has(6))
      packets.push(
        talentHit("Icicle", "charged", "Cryo", packets[0].coefficient),
      );
    if (start) facts.push({ label: "Cooldown", value: e.param4, unit: "s" });
    if (action === "burst") {
      for (let i = 1; i <= 5; i++)
        packets.push(
          talentHit("Icicle Impact " + i, "burst", "Cryo", q.param1),
        );
      if (!within(s.blade, q.param5))
        packets.push(talentHit("Ousia blade", "burst", "Cryo", q.param2));
      facts.push(
        { label: "Cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      );
    }
    const healing =
      rebuke && (!rad || !within(s.heal, 2))
        ? s.hp * (kit.has(4) ? 0.5 : 0.3) * (1 + s.healingBonus / 100)
        : 0;
    const overflow =
      action === "overflow" || healing > (s.hp * (100 - s.hpPercent)) / 100;
    const own =
      rad ||
      (overflow
        ? !off
        : within(s.speed, 4) && (!within(s.team, 6) || s.speed <= s.team));
    // An expired, newer personal buff must not revive the replaced party buff.
    const team =
      rad ||
      (overflow ? off : within(s.team, 6) && (s.speed < 0 || s.team < s.speed));
    const changed =
      cost > 0 || action === "change" || (healing > 0 && s.hpPercent < 100);
    facts.push(
      {
        label: "Interruption resistance after action",
        value: Number(start || stance),
      },
      { label: "HP cost", value: cost * s.hp },
      { label: "Healing", value: healing },
      {
        label: "Rebuke held after action",
        value: after && !charged ? "Yes" : "No",
      },
      {
        label: "Edicts after action",
        value: stance && a4 ? Math.min(5, stacks + Number(changed)) : 0,
      },
      {
        label: "Penalty time remaining",
        value: start
          ? e.param3
          : stance
            ? duration - s.age + (extend ? 4 : 0)
            : 0,
        unit: "s",
      },
      {
        label: "Self ATK speed bonus",
        value: kit.has(4) ? (own ? 20 : team ? 10 : 0) : 0,
        unit: "%",
      },
      {
        label: "Ally ATK speed bonus",
        value: kit.has(4) && team ? 10 : 0,
        unit: "%",
      },
      {
        label: "Damage reduction",
        value: rad && kit.has(4) ? 25 : 0,
        unit: "%",
      },
    );
    return {
      packets,
      facts,
      onField: !off,
      buffs: [
        kit.buff("passive2", {
          id: "edicts",
          target: "self",
          effect: () => ({ stats: { atkPct: 0.06 * stacks } }),
        }),
        kit.buff("passive1", {
          id: "rebuke",
          target: "self",
          when: () => rebuke && !rad,
          effect: () => ({ modifiers: { extraBonus: kit.has(1) ? 2 : 0.5 } }),
        }),
        kit.buff(2, {
          id: "shackles",
          target: "self",
          kind: "burst",
          effect: () => ({ modifiers: { extraBonus: 0.4 * stacks } }),
        }),
        kit.buff(6, {
          id: "esteem",
          target: "self",
          when: () => rebuke || (rad && enhanced),
          effect: () => ({ stats: { critRate: 0.1, critDamage: 0.8 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
