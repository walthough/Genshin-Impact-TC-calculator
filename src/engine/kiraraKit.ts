import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = physicalAttacks([[1], [2], [3, 4], [5]], 10, [6, 7, 8]);
export default {
  stats: ["atk", "hp"],
  actions: {
    ...attacks.actions,
    tap: { label: "Flying Kick" },
    hold: { label: "Enter Parcel" },
    crash: { label: "Parcel impact" },
    ally: { label: "Parcel hits ally" },
    exit: { label: "Flipclaw Strike" },
    cancel: { label: "Cancel Parcel" },
    burst: { label: "Surprise Dispatch" },
    mine: { label: "Cardamom explosion" },
    follow: { label: "Shielded normal, charged or plunge hit (C4)" },
  },
  fields: {
    remaining: { label: "Unexpired shield remaining", initial: 0, min: 0 },
    stacks: countField("Reinforced Packaging", 0, 3),
    time: { label: "Time in Parcel (s)", initial: 0, min: 0, max: 10 },
    impact: ageField("Prior impact on same enemy"),
    transport: ageField("Last Critical Transport on same ally"),
    last: ageField("Last coordinated strike (party)"),
    shieldAge: ageField("Intact transport shield on attacker"),
    castAge: ageField("Most recent Skill or Burst for C6"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets = attacks.packets(action, n, facts);
    const shield = s.hp * e.param2 + e.param3,
      cap = s.hp * e.param4 + e.param5;
    const parcel = s.time < e.param8;
    const addShield = (amount: number, duration: number) => {
      facts.push(
        { label: "Shield absorption", value: amount },
        { label: "Against Dendro", value: 2.5 * amount },
        { label: "Duration", value: duration, unit: "s" },
      );
    };
    const start = action === "tap" || action === "hold";
    const end = action === "exit" || action === "cancel";
    const stacks = kit.talent("passive1").unlocked ? s.stacks : 0;
    if (start || end) {
      if (action === "tap" || action === "exit")
        packets.push(
          talentHit(
            start ? "Kick" : "Flipclaw",
            "skill",
            "Dendro",
            start ? e.param1 : e.param9,
          ),
        );
      if (start || stacks)
        addShield(
          Math.min(cap, s.remaining + shield * (start ? 1 : 0.2 * stacks)),
          e.param6,
        );
      facts.push(
        { label: "Shield cap", value: cap },
        {
          label: "Cooldown (hold varies with duration)",
          value: action === "tap" ? e.param10 : e.param10 + "–" + e.param11,
          unit: "s",
        },
      );
    }
    if (action === "crash" && parcel) {
      const hit = !within(s.impact, 0.5);
      if (hit) packets.push(talentHit("Impact", "skill", "Dendro", e.param7));
      facts.push({
        label: "Stacks after impact",
        value: kit.talent("passive1").unlocked
          ? Math.min(3, stacks + Number(hit))
          : 0,
      });
    }
    if (action === "ally" && parcel && kit.has(2) && !within(s.transport, 10))
      addShield(0.4 * cap, 12);
    if (action === "burst" || action === "mine") {
      const mine = action === "mine";
      packets.push(
        talentHit(
          mine ? "Cardamom" : "Package",
          "burst",
          "Dendro",
          mine ? q.param2 : q.param1,
        ),
      );
      facts.push(
        {
          label: "Extra Cardamoms",
          value: kit.has(1) ? Math.min(4, Math.floor(s.hp / 8000)) : 0,
        },
        { label: "Mine duration", value: q.param3, unit: "s" },
        { label: "Cooldown", value: q.param4, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      );
    }
    if (
      action === "follow" &&
      kit.has(4) &&
      within(s.shieldAge, e.param6) &&
      !within(s.last, 3.8)
    )
      packets.push(talentHit("Small Cardamom", "burst", "Dendro", 2));
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive2", {
          id: "dazzling",
          target: "self",
          when: (c) =>
            ["skill", "burst"].includes(c.kind) && action !== "follow",
          effect: (c) => ({
            modifiers: {
              extraBonus: (s.hp / 1000) * (c.kind === "skill" ? 0.004 : 0.003),
            },
          }),
        }),
        kit.buff(6, {
          id: "sights",
          target: "team",
          when: (c) =>
            c.element !== "Physical" &&
            (start || action === "burst" || within(s.castAge, 15)),
          effect: () => ({ modifiers: { extraBonus: 0.12 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
