import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = physicalAttacks([[1], [2, 3], [4], [5]], 8, [6]);
export default {
  stats: ["atk", "def", "baseDef"],
  actions: {
    ...attacks.actions,
    skill: { label: "Summon Turbo Twirly" },
    mount: { label: "Mount or dismount" },
    ride: { label: "Mounted slam" },
    auto: { label: "Independent slam" },
    burst: { label: "Turbo Drill Field" },
    shard: { label: "Party collects Crystallize shard" },
    lunar: { label: "Party triggers Lunar-Crystallize" },
    shield: { label: "Active shield destroyed or replaced" },
    swap: { label: "Eligible Natlan Transmission swap" },
  },
  fields: {
    hold: countField("Hold Skill to mount immediately", 0, 1),
    points: countField("Current Nightsoul points", 0, 60),
    fuel: countField("Phlogiston available after depletion", 0, 1),
    maintained: countField("Twirly already running on Phlogiston at zero points", 0, 1),
    night: ageField("Nearby Nightsoul Burst"),
    field: ageField("Previous Drill Field cast"),
    inside: countField("Active character in field", 1, 1),
    active: countField("Kachina active", 1, 1),
    targets: countField("Enemies inside field", 1),
    pickup: countField("Nearby shards on mount change", 0, 1),
    refund: ageField("Previous C1 Energy"),
    proc: ageField("Previous C6 hit"),
    transmission: ageField("Party Transmission"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [],
      packets = attacks.packets(action, n, facts);
    const burst = action === "burst",
      skill = action === "skill",
      swap = action === "swap" && !within(s.transmission, 10);
    if (s.maintained && (s.points || !s.fuel))
      throw new RangeError("Maintained Twirly requires zero points and available Phlogiston");
    const present = !!(s.points || s.maintained),
      ride = action === "ride",
      slam = ride || action === "auto";
    if ((slam || action === "mount") && !present)
      throw new Error("Turbo Twirly requires points or active Phlogiston maintenance");
    if (skill && present)
      throw new Error("Use mount or dismount while Turbo Twirly is present");
    const mount = action === "mount" || swap || (skill && !!s.hold);
    const collect = kit.has(1) && mount && !!s.pickup;
    const refund =
      kit.has(1) &&
      (collect || action === "shard" || action === "lunar") &&
      !within(s.refund, 5);
    const bonus =
      kit.has(4) && s.inside && s.targets
        ? Math.min(4, s.targets) * 0.04 + 0.04
        : 0;
    const prior = within(s.field, q.param2);
    let points = s.points;
    if (skill) {
      points = e.param3;
      facts.push({ label: "Cooldown", value: e.param4, unit: "s" });
    }
    if (swap) points = Math.min(e.param3, points + 30);
    if (slam) {
      packets.push(
        talentHit(
          ride ? "Mounted slam" : "Independent slam",
          "skill",
          "Geo",
          (ride ? e.param1 : e.param2) +
            (kit.talent("passive2").unlocked ? 0.2 : 0),
          "def",
        ),
      );
      points = Math.max(0, points - 10);
    }
    if (burst) {
      packets.push(talentHit("Turbo Drill", "burst", "Geo", q.param1, "def"));
      if (kit.has(2)) points = Math.min(e.param3, points + 20);
      facts.push(
        { label: "Field duration", value: q.param2, unit: "s" },
        { label: "Cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
        { label: "Twirly recalled", value: Number(present) },
      );
    }
    if (action === "shield" && kit.has(6) && !within(s.proc, 5))
      packets.push(talentHit("Shield shockwave", "proc", "Geo", 2, "def"));
    facts.push(
      { label: "Nightsoul points remaining", value: points },
      {
        label: "Maintained by Phlogiston after event",
        value: Number(present && !points && s.fuel),
      },
      { label: "Shards absorbed", value: Number(collect) },
      { label: "Energy restored", value: refund ? 3 : 0 },
      {
        label: "Active DEF bonus after event",
        value: prior || burst ? 100 * bonus : 0,
        unit: "%",
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "night",
          target: "self",
          when: (c) => c.element === "Geo" && within(s.night, 12),
          effect: () => ({ modifiers: { extraBonus: 0.2 } }),
        }),
        kit.buff(4, {
          id: "field",
          target: "self",
          when: () => prior && !!s.active,
          effect: () => ({ stats: { defPct: bonus } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
