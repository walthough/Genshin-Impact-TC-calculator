import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks(3, 7);
export default {
  stats: ["baseAtk", "atk", "healingBonus"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack or Stormflight" },
    skill: { label: "Thunderbolt Rush" },
    burst: { label: "Scale cast" },
    restore: { label: "Scale movement recovery" },
    consume: { label: "Nightsoul consumption" },
    ally: { label: "Other character casts Burst" },
  },
  fields: {
    points: {
      label: "Nightsoul points before event",
      initial: 0,
      min: 0,
      max: 54,
    },
    scale: ageField("Scale cast"),
    idle: { label: "Seconds out of combat", initial: 0, min: 0 },
    quick: ageField("Rush with unused quick stomp"),
    precise: ageField("Precise Movement"),
    warm: ageField("Nightsoul Burst"),
    heal: ageField("Last healing"),
    distance: {
      label: "Ally movement in previous second (m)",
      initial: 0,
      min: 0,
    },
    converted: {
      label: "Converted ATK included in total ATK",
      initial: 0,
      min: 0,
    },
    recovery: {
      label: "Observed recovery before bonuses (−1 uses distance)",
      initial: -1,
      min: -1,
    },
    primed: countField("Enhanced A1 pending", 0, 1),
    last: ageField("Prior A1 enhancement"),
    changed: countField("Active character changed Nightsoul now", 0, 1),
    force: countField("Surging Force stacks", 0, 2),
    spent: countField("C4 stacks previously granted this Scale", 0, 1),
    overflow: { label: "Previous Scale overflow", initial: 0, min: 0 },
    extreme: ageField("Extreme Force"),
    cost: countField("Nightsoul points consumed", 0, 54),
    progress: countField("Points toward C1", 0, 5),
    energy: ageField("Prior C1 refund"),
    off: countField("Iansan off field for recovery or consumption", 1, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const skill = action === "skill",
      burst = action === "burst",
      consume = action === "consume",
      ally = action === "ally",
      restore = action === "restore";
    const off = ally || ((consume || restore) && !!s.off);
    const duration = q.param6 + (kit.has(6) ? 3 : 0);
    const live = within(s.scale, duration) && s.idle < q.param5 && s.points > 0;
    const before = live || (!off && s.points > 0);
    const quick = action === "n1" && before && within(s.quick, 5);
    const stomp = quick || (action === "charged" && before);
    const packets = attacks.packets(quick ? "" : action, n, "Physical"),
      facts: Fact[] = [];
    if (stomp || action === "charged") {
      packets.push(
        talentHit(
          stomp ? "Swift Stormflight" : "Lunge",
          "charged",
          stomp ? "Electro" : "Physical",
          stomp ? n.param5 : n.param4,
        ),
      );
      facts.push({ label: "Stamina cost", value: quick ? 0 : n.param6 });
    }
    if (skill) {
      packets.push(talentHit("Thunderbolt Rush", "skill", "Electro", e.param1));
      facts.push({ label: "Cooldown", value: e.param3, unit: "s" });
    }
    if (burst) {
      packets.push(talentHit("Scale cast", "burst", "Electro", q.param1));
      facts.push(
        { label: "Scale duration", value: duration, unit: "s" },
        { label: "Cooldown", value: q.param7, unit: "s" },
        { label: "Energy cost", value: q.param8 },
      );
    }
    const a1 = kit.talent("passive1").unlocked;
    const prior = a1 && before && within(s.precise, 15);
    const enhanced =
      prior && (!!s.primed || (!!s.changed && !within(s.last, 2.8)));
    if (s.converted > s.atk) throw new Error("Converted ATK exceeds total ATK");
    if (s.recovery < 0 && s.recovery !== -1)
      throw new RangeError("Enter nonnegative recovery or −1 for distance");
    const movement = s.recovery === -1 ? s.distance / 2 : s.recovery;
    const tick = restore && live && off && movement > 0;
    let stacks = kit.has(4) && live && !burst ? s.force : 0;
    if (ally && kit.has(4) && live && !s.spent && !stacks) stacks = 2;
    let gain = skill ? e.param2 : burst ? 15 : 0;
    if (tick) {
      gain =
        movement +
        (enhanced ? 4 : prior ? 1 : 0) +
        (kit.has(4) ? s.overflow / 2 : 0);
      if (stacks) {
        gain += 4;
        stacks--;
      }
    }
    const start = before ? s.points : 0;
    if (consume && s.cost > start)
      throw new Error("Cannot spend more points than available");
    const total = start + gain - (consume ? s.cost : 0);
    const points = Math.min(54, total),
      overflow = Math.max(0, total - 54);
    const precise =
      points > 0 && a1 && (prior || stomp || (burst && kit.has(2)));
    const atk = s.atk + (precise ? 0.2 * s.baseAtk : 0);
    const scale = (burst || live) && points > 0;
    const support = (p: number, power: number) =>
      Math.min(
        q.param4,
        (power - s.converted) * (p >= 42 ? q.param2 : q.param3 * p),
      );
    const heal =
      kit.talent("passive2").unlocked &&
      within(s.warm, 10) &&
      !within(s.heal, 2.8) &&
      points - start >= 1;
    const extreme = kit.has(6) && (overflow > 0 || within(s.extreme, 3));
    facts.push(
      { label: "Points after event", value: points },
      { label: "Scale flat ATK", value: scale ? support(points, atk) : 0 },
      {
        label: "Other active character ATK bonus",
        value: off && precise && kit.has(2) ? 30 : 0,
        unit: "%",
      },
      {
        label: "Active healing",
        value: heal ? 0.6 * atk * (1 + s.healingBonus / 100) : 0,
      },
      {
        label: "Energy restored",
        value:
          consume &&
          kit.has(1) &&
          s.idle === 0 &&
          s.cost + s.progress >= 6 &&
          !within(s.energy, 18)
            ? 15
            : 0,
      },
      { label: "Surging Force remaining", value: scale ? stacks : 0 },
      {
        label: "Next Scale carry",
        value:
          scale && kit.has(4)
            ? (tick ? overflow : burst ? 0 : s.overflow) / 2
            : 0,
      },
      { label: "Active DMG bonus", value: extreme ? 25 : 0, unit: "%" },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "movement",
          target: "self",
          when: () => prior,
          effect: () => ({ stats: { atkPct: 0.2 } }),
        }),
        kit.buff("combat3", {
          id: "scale",
          target: "self",
          when: () => live && !off,
          effect: () => ({
            stats: {
              atk: support(start, s.atk + (prior ? 0.2 * s.baseAtk : 0)),
            },
          }),
        }),
        kit.buff(6, {
          id: "force",
          target: "self",
          when: () => within(s.extreme, 3) && !off,
          effect: () => ({ modifiers: { extraBonus: 0.25 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
