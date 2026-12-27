import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
import { calculatePacket } from "./transformative";
const attacks = standardAttacks(4, 9);
export default {
  stats: ["baseAtk", "atk", "em"],
  actions: {
    ...attacks.actions,
    spin: { label: "Charged cycle" },
    finish: { label: "Charged finisher" },
    skill: { label: "Pressurized Floe or Shattering Pressure" },
    burst: { label: "Shadowhunter’s Ambush" },
    shatter: { label: "Freminet triggers Shatter" },
    reaction: {
      label: "Freminet triggers Frozen, Superconduct or Stellar-Conduct",
    },
  },
  fields: {
    cryo: {
      label: "Cryo RES difference from enemy resistance (percentage points)",
      initial: 0,
    },
    pers: ageField("Pers Timer age, including swaps"),
    pressure: countField("Current Pressure Level", 0, 4),
    jump: countField("Jumped or fell after reaching level 4 (1 yes)", 0, 1),
    hunter: ageField("Uninterrupted Subnautical Hunter age"),
    thorn: ageField("Previous Pneuma thorn"),
    shatter: ageField("Previous Shatter"),
    last: ageField("Last C4 or C6 stack gained"),
    stacks: countField("Prior reaction stacks", 0, 3),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(action, n, "Physical"),
      facts: Fact[] = [];
    const timer = within(s.pers, 10),
      hunter = within(s.hunter, q.param2),
      pressure = timer ? s.pressure : 0;
    const normal = packets[0]?.kind === "normal",
      skill = action === "skill";
    const release = timer && (skill || (normal && pressure === 4 && !s.jump));
    const gain = normal && timer && !release;
    const cast = action === "burst";
    if (action === "spin" || action === "finish") {
      packets.push(
        talentHit(
          "Charged slash",
          "charged",
          "Physical",
          action === "spin" ? n.param5 : n.param6,
        ),
      );
      facts.push(
        { label: "Stamina per second", value: n.param7 },
        { label: "Maximum duration", value: n.param8, unit: "s" },
      );
    }
    if (release) {
      packets.length = 0;
      if (pressure < 4)
        packets.push(
          talentHit(
            "Shattering Pressure · Cryo",
            "skill",
            "Cryo",
            e["param" + [4, 5, 7, 9][pressure]],
          ),
        );
      if (pressure > 0)
        packets.push(
          talentHit(
            "Shattering Pressure · Physical",
            "skill",
            "Physical",
            e["param" + [0, 6, 8, 10, 11][pressure]],
          ),
        );
      facts.push(
        {
          label: "Skill cooldown reduction",
          value: pressure < 4 && kit.talent("passive1").unlocked ? 1 : 0,
          unit: "s",
        },
        {
          label: "Energy restored",
          value: kit.has(2) ? (pressure === 4 ? 3 : 2) : 0,
        },
        { label: "Cryo particles on hit", value: pressure === 4 ? 1 : 0 },
      );
    } else if (skill) {
      packets.push(talentHit("Upward Thrust", "skill", "Cryo", e.param1));
      if (!within(s.thorn, e.param13))
        packets.push(talentHit("Pneuma thorn", "skill", "Cryo", e.param2));
      facts.push(
        {
          label: "Skill cooldown",
          value: e.param12 * (hunter ? 0.3 : 1),
          unit: "s",
        },
        { label: "Cryo particles on hit", value: hunter ? 1 : 2 },
      );
    }
    if (gain)
      packets.push(
        talentHit("Frost", "skill", "Cryo", e.param3 * (hunter ? 2 : 1)),
      );
    if (cast) {
      packets.push(
        talentHit("Shadowhunter’s Ambush", "burst", "Cryo", q.param1),
      );
      facts.push(
        { label: "Skill cooldown reset", value: "Yes" },
        { label: "Hunter duration", value: q.param2, unit: "s" },
        { label: "Cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      );
    }
    const stacks = within(s.last, 6) ? s.stacks : 0;
    const reaction = action === "shatter" || action === "reaction";
    const next = Math.min(
      kit.has(6) ? 3 : kit.has(4) ? 2 : 0,
      stacks + Number(reaction && !within(s.last, 0.3)),
    );
    facts.push(
      {
        label: "Pressure after action",
        value: release
          ? 0
          : Math.min(4, pressure + (gain ? (hunter ? 2 : 1) : 0)),
      },
      {
        label: "Pers time remaining",
        value: release ? 0 : skill ? 10 : timer ? 10 - s.pers : 0,
        unit: "s",
      },
      {
        label: "Increased interruption resistance",
        value: hunter || cast ? "Yes" : "No",
      },
      { label: "Reaction stacks after event", value: next },
      {
        label: "Shattering Pressure bonus after event",
        value:
          kit.talent("passive2").unlocked &&
          (action === "shatter" || within(s.shatter, 5))
            ? 40
            : 0,
        unit: "%",
      },
    );
    for (const packet of packets)
      if (packet.element === "Cryo") packet.resistanceOffset = s.cryo / 100;
    return {
      packets,
      facts,
      standaloneReactionFacts: (reactionBonus) => {
        if (action !== "shatter") return [];
        return [{
          label: "Shatter damage",
          damage: { type: "Shatter", owner: "self" },
          value: calculatePacket(
            "Shatter",
            {
              id: "freminet",
              level: s.level,
              em: s.em,
              bonuses: { Shatter: reactionBonus("self", "Physical", "Shatter") },
            },
            { Physical: s.resistance / 100 },
          ).normal,
        }];
      },
      buffs: [
        kit.buff("passive2", {
          id: "saturation",
          target: "self",
          when: () => release && within(s.shatter, 5),
          effect: () => ({ modifiers: { extraBonus: 0.4 } }),
        }),
        kit.buff(1, {
          id: "dreams",
          target: "self",
          when: () => release,
          effect: () => ({ stats: { critRate: 0.15 } }),
        }),
        kit.buff(4, {
          id: "dance",
          target: "self",
          effect: () => ({
            stats: { atk: s.baseAtk * 0.09 * Math.min(2, stacks) },
          }),
        }),
        kit.buff(6, {
          id: "determination",
          target: "self",
          effect: () => ({ stats: { critDamage: 0.12 * stacks } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
