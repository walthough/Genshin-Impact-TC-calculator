import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
import { swirlFields, swirlRadiance } from "./cryoRadiance";

const attacks = physicalAttacks([[1], [2], [3, 3], [4, 4], [5]], 8, [6, 6]);
export default {
  stats: ["atk", "baseAtk", "healingBonus", "em"],
  actions: {
    ...attacks.actions,
    skill: { label: "Summon Herald of Frost" },
    orbit: { label: "Orbit hit" },
    coord: { label: "Coordinated Herald hit" },
    heal: { label: "Periodic Herald heal" },
    burst: { label: "Preserver of Fortune" },
    mark: { label: "Hit marked target" },
    glimpse: { label: "Active ally deals Stellar talent damage" },
  },
  fields: {
    revelation: countField("Witch’s Revelation unlocked (0 or 1)", 0, 1),
    field: countField("Inside Polestar Field (0 or 1)", 0, 1),
    applications: countField("Polestar applications"),
    swirl: ageField("Party Stellar Swirl"),
    songEntry: swirlFields.songEntry,
    herald: ageField("Herald age"),
    last: ageField("Last coordinated hit"),
    energy: ageField("Previous C1 Radiance Energy grant"),
    reaction: ageField("Heal recipient reacted under Herald"),
    aura: countField("Target affected by Cryo (0 or 1)", 0, 1),
    success: countField("A4 successful roll (0 or 1)", 0, 1),
    a4: ageField("Last A4 mark"),
    burstAge: ageField("Latest Burst"),
    marked: countField("Target marked by that Burst (0 or 1)", 1, 1),
    lastHeal: ageField("Last Talisman heal"),
    lastRevive: ageField("Last C6 revival"),
    fallen: countField("Nearby fallen party members", 0, 3),
    used: countField("Glimpse stacks consumed", 0, 4),
    castAtk: {
      label: "Total ATK at Herald cast (−1 uses current)",
      initial: -1,
      min: -1,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];
    const packets = attacks.packets(action, n, facts);

    const enhanced = !!s.revelation;
    const conduct = enhanced && !!s.field;
    const radiant = conduct || (enhanced && swirlRadiance(s, s.swirl));
    const herald = within(s.herald, e.param6);
    const atk = s.atk + (kit.has(2) && radiant ? 0.5 * s.baseAtk : 0);
    const captured = s.castAtk < 0 ? atk : s.castAtk;
    const healing =
      1 +
      s.healingBonus / 100 +
      (kit.talent("passive1").unlocked && within(s.reaction, 8) ? 0.2 : 0);
    const weapon = packets.some(
      (p) => p.kind === "normal" || p.kind === "charged",
    );
    const a4 = kit.talent("passive2").unlocked;
    const proc = weapon && a4 && s.success && !within(s.a4, 30);
    const marked =
      action === "burst" ||
      proc ||
      (a4 && within(s.a4, 6)) ||
      (s.marked && within(s.burstAge, q.param4));
    if (weapon) {
      facts.push(
        {
          label: "Party healing per hit per recipient",
          value: herald ? (e.param1 * captured + e.param2) * healing : 0,
        },
        { label: "A4 applied", value: proc ? "Yes" : "No" },
      );
    }
    if (action === "skill") {
      packets.push(talentHit("Summon", "skill", "Cryo", e.param8));
      facts.push(
        {
          label: "Skill cooldown",
          value: enhanced ? e.param11 : e.param7,
          unit: "s",
        },
        { label: "Duration", value: e.param6, unit: "s" },
      );
    }
    if (action === "heal")
      facts.push({
        label: "Periodic healing",
        value: herald ? (e.param3 * captured + e.param4) * healing : 0,
      });
    if (
      herald &&
      (action === "orbit" ||
        (action === "coord" && enhanced && !within(s.last, e.param10)))
    ) {
      const rate = action === "orbit" ? e.param5 : e.param9;
      packets.push(
        talentHit("Herald of Frost", "skill", "Cryo", captured * rate, "fixed"),
      );
      facts.push({
        label: "Energy restored",
        value: kit.has(1)
          ? (marked ? 2 : 0) + (radiant && !within(s.energy, 6) ? 6 : 0)
          : 0,
      });
    }
    if (action === "burst") {
      packets.push(talentHit("Preserver", "burst", "Cryo", q.param3));
      if (conduct)
        packets.push({
          ...talentHit("Stellar-Conduct", "burst", "Cryo", q.param7),
          direct: {
            event: {
              name: "Stellar-Conduct",
              element: "Cryo",
              applications: s.applications,
            },
            baseBonus: 0,
            reactionBonus: herald ? 0.5 : 0,
          },
        });
      const revive = kit.has(6) && !within(s.lastRevive, 900) ? s.fallen : 0;
      facts.push(
        { label: "Revived", value: revive },
        { label: "HP per revival", value: revive ? 50 : 0, unit: "%" },
        { label: "Energy cost", value: q.param6 },
        { label: "Burst cooldown", value: q.param5, unit: "s" },
        { label: "Talisman duration", value: q.param4, unit: "s" },
      );
    }
    if (action === "mark") {
      const valid = marked && !within(s.lastHeal, 1);
      facts.push(
        {
          label: "Attacker healing",
          value: valid ? (q.param1 * atk + q.param2) * healing : 0,
        },
        {
          label: "Additional lowest HP ally healing",
          value:
            valid && kit.has(4) && enhanced
              ? 1.8 * atk * (1 + s.healingBonus / 100)
              : 0,
        },
      );
    }
    if (action === "glimpse") {
      const ready =
        kit.has(6) && enhanced && within(s.burstAge, 12) && s.used < 4;
      facts.push(
        {
          label: "Added Stellar damage before mitigation",
          value: ready ? 6 * atk : 0,
        },
        { label: "Glimpses left", value: ready ? 3 - s.used : 0 },
      );
    }
    facts.push(
      {
        label: "Enemy ATK reduction",
        value: kit.has(4) && marked ? 20 : 0,
        unit: "%",
      },
      {
        label: "Party reaction bonus",
        value:
          herald && radiant
            ? conduct
              ? "Superconduct and Stellar-Conduct +50%"
              : "Cryo Swirl and Stellar Swirl +50%"
            : "None",
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff(2, {
          id: "frozen",
          target: "self",
          when: ({ kind }) =>
            !!s.aura && (kind === "normal" || kind === "charged"),
          effect: () => ({ modifiers: { extraBonus: 0.15 } }),
        }),
        kit.buff(2, {
          id: "radiant",
          target: "self",
          when: () => radiant,
          effect: () => ({ stats: { atkPct: 0.5 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
