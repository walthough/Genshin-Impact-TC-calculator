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
const attacks = standardAttacks(3, 6);
export default {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack or first Detonation" },
    channel: { label: "Consume next Beacon" },
    tap: { label: "Steady State" },
    hold: { label: "Overloaded" },
    switch: { label: "Change Core state" },
    pulse: { label: "Steady attack" },
    end: { label: "Core expires or replaced" },
    burst: { label: "Burst" },
    reaction: { label: "Stellar-Conduct trigger" },
    tick: { label: "Scheduled Beacon" },
  },
  fields: {
    field: revelationFields.field,
    applications: revelationFields.applications,
    stellar: revelationFields.stellar,
    core: ageField("Core created"),
    over: countField("Overloaded Core", 0, 1),
    change: ageField("Last change"),
    away: countField("Off-field Core or Beacon event", 0, 1),
    beacons: countField("Beacons carried", 0, 5),
    created: ageField("Most recent Beacon"),
    second: ageField("Second newest Beacon creation"),
    third: ageField("Third newest creation"),
    fourth: ageField("Fourth newest creation"),
    reaction: ageField("Last Stellar-Conduct"),
    extended: countField("Overloaded at reaction", 0, 1),
    last: ageField("Last scheduled Beacon"),
    energy: ageField("Last refund"),
    spent: countField("Consumed toward next C4", 0, 4),
    roll: countField("C6 replacement roll succeeds", 0, 1),
  },
  evaluate(kit, a, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const a1 = kit.talent("passive1").unlocked,
      a4 = kit.talent("passive2").unlocked,
      life = a4 ? 10 : 6,
      cap = kit.has(1) ? 5 : 4;
    const cast = a === "tap" || a === "hold",
      end = a === "end" && s.core >= 0 && s.core <= e.param6;
    const live = !cast && (within(s.core, e.param6) || end),
      steady = live && !s.over,
      over = live && !steady;
    const change =
      a === "switch" && within(s.core, 6) && !within(s.change, 1.5);
    const onField = !(
      s.away && ["pulse", "tick", "reaction", "end"].includes(a)
    );
    const count = within(s.created, life) ? Math.min(s.beacons, cap) : 0;
    const consume = over && count > 0 && (a === "charged" || a === "channel");
    const scheduled =
      a === "tick" &&
      s.reaction >= 1.5 &&
      s.reaction <= (a1 && s.extended ? 6 : 3) &&
      !within(s.last, 1.5);
    const generated =
      a === "burst"
        ? q.param3
        : Number(
            scheduled ||
              (cast && kit.has(1)) ||
              (consume && kit.has(6) && s.roll),
          );
    const overflow = steady ? Math.max(0, count + generated - cap) : 0,
      spent = end && steady ? count : consume ? 1 : overflow;
    const after = Math.min(cap, count + generated - spent);
    const team = steady ? (a1 ? 30 * count : 0) + (kit.has(2) ? 123 : 0) : 0,
      active = over && kit.has(2) ? 234 : 0;
    const em = team + (onField ? active : 0);
    // Burst hits before the generated Beacons fill the remaining slots.
    const overflowEM = overflow && a1 ? (cap - count) * 30 : 0;
    const baseBonus = Math.min(0.14, 0.00028 * (s.em + em + overflowEM));
    const shred = kit.has(2) && live && s.field ? 0.2 : 0;
    const stacks = a4
      ? [s.created, s.second, s.third, s.fourth].filter((t) => within(t, 15))
          .length
      : 0;
    const facts: Fact[] = [],
      packets = attacks.packets(a, n, "Electro");
    const multiplier = kit.has(6) && steady ? 1.15 : 1;
    function stellar(label: string, scale: number, core = true) {
      const hit = stellarBolt(label, s, scale * (core ? multiplier : 1), 0);
      packets.push({
        ...hit,
        stat: "em",
        direct: { ...hit.direct!, baseBonus, elevation: kit.has(6) ? 0.2 : 0 },
      });
    }
    if (cast)
      packets.push(
        talentHit(
          "Detection Core",
          "skill",
          "Electro",
          a === "tap" ? e.param1 : e.param2,
        ),
      );
    if (a === "charged") {
      packets.push(
        talentHit(
          consume ? "Gradient Detonation" : "Charged",
          "charged",
          "Electro",
          consume ? n.param9 : n.param4,
        ),
      );
      facts.push({ label: "Stamina", value: consume ? 0 : n.param5 });
    }
    if (consume) stellar("Beacon", n.param10, false);
    if (a === "pulse" && steady)
      packets.push(
        talentHit("Steady State", "skill", "Electro", e.param3 * multiplier),
      );
    if (a === "burst")
      packets.push({
        ...talentHit("Burst", "burst", "Electro", q.param1),
        additionalScaling: [{ stat: "em", coefficient: q.param2 }],
      });
    for (let i = 0; i < overflow; i++) stellar("Overflow " + (i + 1), e.param4);
    if (end && steady && count) stellar("Core detonation", count * e.param5);
    if (kit.has(4) && live && s.spent + spent >= 5) stellar("Fifth Beacon", 3);
    facts.push(
      {
        label: "Core after action",
        value:
          end || (!live && !cast)
            ? "Absent"
            : (cast ? a === "hold" : change ? steady : over)
              ? "Overloaded"
              : "Steady",
      },
      { label: "Beacons", value: after },
      {
        label: "Beacon lifetime remaining",
        value: !after ? 0 : generated > overflow ? life : life - s.created,
        unit: "s",
      },
      {
        label: "Generation window granted",
        value: a === "reaction" ? (over && a1 ? 6 : 3) : 0,
        unit: "s",
      },
      {
        label: "C4 progress",
        value: kit.has(4) && live && !end ? (s.spent + spent) % 5 : 0,
      },
      {
        label: "Energy restored",
        value: generated && kit.has(1) && !within(s.energy, 8) ? 10 : 0,
      },
      { label: "Party EM at hit", value: team },
      { label: "Additional active EM", value: active },
      {
        label: "Active CRIT DMG bonus",
        value: live && kit.has(1) ? 40 : 0,
        unit: "%",
      },
      {
        label: "CRIT stacks after action",
        value: a4 ? Math.min(4, stacks + generated) : 0,
      },
      {
        label: "Cryo and Electro RES reduction",
        value: 100 * shred,
        unit: "%",
      },
      { label: "Stellar base bonus", value: 100 * baseBonus, unit: "%" },
      { label: "Stellar elevation", value: kit.has(6) ? 20 : 0, unit: "%" },
      { label: "Skill cooldown", value: e.param7, unit: "s" },
      { label: "Burst cooldown", value: q.param4, unit: "s" },
      { label: "Energy cost", value: q.param5 },
    );
    return {
      packets,
      facts,
      onField,
      buffs: [
        kit.buff("combat2", {
          id: "core",
          target: "self",
          effect: ({ kind }) => ({
            stats: { em: em + (kind === "proc" ? overflowEM : 0) },
            modifiers: { resReduction: shred },
          }),
        }),
        kit.buff("passive2", {
          id: "gradient",
          target: "self",
          effect: () => ({ stats: { critRate: 0.05 * stacks } }),
        }),
        kit.buff(1, {
          id: "active",
          target: "active",
          when: () => live,
          effect: () => ({ stats: { critDamage: 0.4 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
