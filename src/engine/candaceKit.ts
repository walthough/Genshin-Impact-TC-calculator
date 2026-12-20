import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = physicalAttacks([[1], [2], [3, 4], [5]], 8, [6]);
export default {
  stats: ["atk", "hp", "baseHp"],
  actions: {
    ...attacks.actions,
    tap: { label: "Heron’s Sanctum tap" },
    hold: { label: "Heron’s Sanctum hold" },
    burst: { label: "Wagtail’s Tide" },
    swap: { label: "Switch active character" },
    wave: { label: "Elemental Normal Attack hit (C6)" },
  },
  fields: {
    full: countField("Fully charged hold (0 or 1)", 0, 1),
    block: countField("Hit while holding (0 or 1)", 0, 1),
    skillAge: ageField("Previous Skill hit"),
    burstAge: ageField("Prayer age"),
    swaps: countField("Swap waves already used", 0, 3),
    lastWave: ageField("Last C6 wave"),
    ally: countField("Other character triggers attack (0 or 1)", 1, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];
    const packets = attacks.packets(action, n, facts);

    const duration = q.param2 + (kit.has(1) ? 3 : 0);
    const prayer = action === "burst" || within(s.burstAge, duration);
    const hp =
      s.hp + (kit.has(2) && within(s.skillAge, 15) ? 0.2 * s.baseHp : 0);
    const bonus =
      q.param3 + (kit.talent("passive2").unlocked ? 0.000005 * hp : 0);
    if (prayer) for (const p of packets) p.element = "Hydro";
    if (action === "tap" || action === "hold") {
      const hold = action === "hold";
      const charged =
        hold && (s.full || (s.block && kit.talent("passive1").unlocked));
      packets.push(
        talentHit(
          "Sanctum",
          "skill",
          "Hydro",
          charged ? e.param4 : e.param3,
          "hp",
        ),
      );
      if (hold)
        facts.push(
          { label: "Hold barrier", value: hp * e.param1 + e.param2 },
          { label: "Against Hydro", value: 2.5 * (hp * e.param1 + e.param2) },
        );
      facts.push(
        {
          label: "Skill cooldown",
          value: hold && !kit.has(4) ? e.param6 : e.param5,
          unit: "s",
        },
        {
          label: "Max HP after hit",
          value: s.hp + (kit.has(2) ? 0.2 * s.baseHp : 0),
        },
      );
    }
    if (action === "burst") {
      packets.push(
        talentHit("Wagtail’s Tide", "burst", "Hydro", q.param1, "hp"),
      );
      facts.push(
        { label: "Energy cost", value: q.param7 },
        { label: "Burst cooldown", value: q.param6, unit: "s" },
        { label: "Prayer duration", value: duration, unit: "s" },
      );
    }
    if (action === "swap" && prayer && s.swaps < q.param5)
      packets.push(talentHit("Swap wave", "burst", "Hydro", q.param4, "hp"));
    if (
      action === "wave" &&
      prayer &&
      kit.has(6) &&
      s.ally &&
      !within(s.lastWave, 2.3)
    )
      packets.push(talentHit("Overflow", "burst", "Hydro", 0.15, "hp"));
    facts.push(
      {
        label: "Elemental Normal Attack bonus",
        value: prayer ? 100 * bonus : 0,
        unit: "%",
      },
      {
        label: "Hydro infusion",
        value: prayer ? "Sword, claymore and polearm" : "None",
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff(2, {
          id: "moon",
          target: "self",
          duration: 15,
          events: s.skillAge >= 0 ? [{ time: -s.skillAge }] : [],
          effect: () => ({ stats: { hpPct: 0.2 } }),
        }),
        kit.buff("combat3", {
          id: "prayer",
          target: "active",
          kind: "normal",
          when: ({ element }) => prayer && element !== "Physical",
          effect: () => ({ modifiers: { extraBonus: bonus } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
