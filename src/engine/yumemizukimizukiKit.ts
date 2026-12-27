import { contributorDamage } from "./advanced";
import {
  absorbableElements,
  ageField,
  combatStats,
  countField,
  elementField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
import { swirlFields, swirlRadiance } from "./cryoRadiance";
const attacks = standardAttacks(3, 6);
const allies = [1, 2, 3];
export default {
  stats: ["atk", "em", "healingBonus"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Start or cancel Dreamdrifter" },
    tick: { label: "One Dreamdrifter attack" },
    swirl: { label: "Mizuki Swirl" },
    stellar: { label: "Mizuki Stellar Swirl trigger" },
    burst: { label: "Secret Spring Therapy" },
    snack: { label: "Snack pickup" },
    expire: { label: "Uncollected snack expires" },
  },
  fields: {
    ...Object.fromEntries(
      allies.flatMap((i) => {
        const id = "stellar" + i;
        const label = "Stellar ally " + i + " ";
        return [
          [id, countField(label + "level (0 absent)", 0, 100)],
          [id + "Em", { ...combatStats.em, label: label + "EM before Mizuki" }],
          [id + "Rate", { ...combatStats.critRate, label: label + "CRIT Rate (%)" }],
          [id + "Damage", { ...combatStats.critDamage, label: label + "CRIT DMG (%)" }],
          [id + "Bonus", { label: label + "other reaction bonus (%)", initial: 0, min: 0 }],
        ];
      }),
    ),
    age: ageField("Dreamdrifter start"),
    extensions: countField("Previous extensions", 0, 2),
    last: ageField("Last extension"),
    ally: ageField("Eligible ally hit during drift"),
    element: elementField("Swirled element"),
    marked: ageField("Override C1 application age (default follows drift)"),
    consumed: countField("Latest C1 mark consumed", 0, 1),
    entry: {
      label: "EM at drift entry for C2 (−1 uses base input)",
      initial: -1,
      min: -1,
    },
    recipient: { label: "Pickup HP (%)", initial: 100, min: 0, max: 100 },
    self: countField("Mizuki picks up snack", 1, 1),
    refunds: countField("Prior C4 refunds", 0, 4),
    revelation: countField("Witch’s Revelation unlocked", 0, 1),
    pending: countField("Next periodic attack enhanced", 0, 1),
    enhancement: ageField("Last Revelation trigger"),
    radiance: ageField("Party Stellar Swirl"),
    songEntry: swirlFields.songEntry,
    lower: countField("Lower HP ally available", 0, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const a1 = kit.talent("passive1").unlocked;
    const duration = e.param5 + (a1 ? 2.5 * s.extensions : 0);
    const skill = action === "skill",
      live = within(s.age, duration),
      drift = skill ? !live : live;
    const tick = action === "tick",
      stellar = action === "stellar",
      snack = action === "snack";
    const element =
      action === "swirl" ? absorbableElements[s.element - 1] : undefined;
    const reaction = stellar || !!element;
    const packets = attacks.packets(action, n, "Anemo"),
      facts: Fact[] = [];
    if (drift && (packets.length || action === "charged"))
      throw new RangeError("End Dreamdrifter before attacking");
    const a4 = kit.talent("passive2").unlocked && within(s.ally, 4);
    const sourceEm = s.em + (a4 ? 100 : 0);
    const share = s.revelation && drift ? sourceEm * 0.1 : 0;
    const em = sourceEm + share;
    const markAge = s.marked >= 0 ? s.marked : live ? s.age % 3.5 : -1;
    const c1 = kit.has(1) && within(markAge, 3) && !s.consumed && reaction;
    const c2 = kit.has(2) && drift;
    const c6 = kit.has(6) && drift;
    const enhanced = s.revelation && tick && drift && s.pending;
    const radiant = stellar || swirlRadiance(s, s.radiance);
    const bonus = drift ? (sourceEm * e.param6) / 100 : 0;
    const shred = c2 && s.revelation ? 0.2 : 0;
    const extension =
      a1 && drift && reaction && s.extensions < 2 && !within(s.last, 0.3);
    if (action === "charged") {
      packets.push(talentHit("Charged", "charged", "Anemo", n.param4));
      facts.push({ label: "Stamina cost", value: n.param5 });
    }
    if (skill && drift)
      packets.push(talentHit("Dreamdrifter", "skill", "Anemo", e.param4));
    if (tick && drift)
      packets.push({
        ...talentHit("Continuous attack", "skill", "Anemo", e.param1),
        additionalScaling: enhanced ? [{ stat: "em", coefficient: 10 }] : [],
      });
    if (stellar) {
      const teammates = allies.map((i) => "stellar" + i).filter((id) => s[id]);
      const result = contributorDamage({
        event: { name: "Stellar Swirl", phase: "initial" },
        resistance: s.resistance / 100 - shred,
        contributors: [
          {
            id: "yumemizukimizuki",
            level: s.level,
            em,
            critRate: s.critRate / 100 + (c6 ? 0.1 : 0),
            critDamage: s.critDamage / 100 + (c6 ? 0.2 : 0),
            flat: c1 ? 5.5 * em : 0,
            reactionBonus: bonus,
          },
          ...teammates.map((id) => ({
            id,
            level: s[id],
            em: s[id + "Em"] + share,
            critRate: s[id + "Rate"] / 100 + (c6 ? 0.1 : 0),
            critDamage: s[id + "Damage"] / 100 + (c6 ? 0.2 : 0),
            reactionBonus: s[id + "Bonus"] / 100 + bonus,
          })),
        ],
      });
      facts.push({
        label: teammates.length
          ? "Initial Stellar Swirl average (team)"
          : "Initial Stellar Swirl average (solo contribution)",
        value: result.average,
        damage: { type: "Stellar Swirl", owner: teammates.length ? "team" : "self" },
      });
    }
    if (s.revelation && (c1 || (enhanced && radiant))) {
      if (radiant)
        packets.push({
          ...talentHit("Radiance", "proc", "Anemo", c1 ? 4 : 10, "em"),
          direct: {
            event: { name: "Stellar Swirl", element: "Anemo" },
            baseBonus: 0,
            reactionBonus: bonus,
          },
        });
      else
        packets.push(
          talentHit("Awaiting follow-up", "proc", "Anemo", 10, "em"),
        );
    }
    if (action === "burst") {
      packets.push(
        talentHit("Secret Spring Therapy", "burst", "Anemo", q.param1),
      );
      facts.push(
        { label: "Mini Baku duration", value: q.param6, unit: "s" },
        { label: "Energy cost", value: q.param5 },
        { label: "Burst cooldown", value: q.param4, unit: "s" },
      );
    }
    if (snack || action === "expire") {
      if (!snack || kit.has(4) || s.recipient > 70)
        packets.push(talentHit("Munen Shockwave", "burst", "Anemo", q.param2));
      const healing = 1 + s.healingBonus / 100;
      facts.push(
        {
          label: "Pickup healing",
          value:
            snack && (kit.has(4) || s.recipient <= 70)
              ? (em * q.param3 + q.param7) * healing * (s.self ? 2 : 1)
              : 0,
        },
        {
          label: "Lower HP ally healing",
          value:
            snack && kit.has(4) && s.revelation && s.lower
              ? 2.66 * em * healing
              : 0,
        },
        {
          label: "Energy restored",
          value: snack && kit.has(4) && s.refunds < 4 ? 5 : 0,
        },
      );
    }
    const grant = c2 ? (s.entry < 0 ? s.em : s.entry) * 0.0004 : 0;
    facts.push(
      {
        label: "Dreamdrifter remaining",
        value: drift
          ? skill
            ? e.param5
            : duration - s.age + (extension ? 2.5 : 0)
          : 0,
        unit: "s",
      },
      { label: "Skill cooldown", value: e.param3, unit: "s" },
      { label: "C1 mark consumed now", value: c1 ? "Yes" : "No" },
      { label: "C2 elemental bonus", value: grant * 100, unit: "%" },
      { label: "Party EM grant", value: share },
      { label: "Stellar Swirl bonus", value: bonus * 100, unit: "%" },
      {
        label: "Next attack enhanced",
        value:
          drift &&
          s.revelation &&
          ((!skill && !tick && s.pending) ||
            (reaction && !within(s.enhancement, 2.5)))
            ? "Yes"
            : "No",
      },
    );
    return {
      packets,
      facts,
      swirl: element,
      swirlFlat: c1 ? 11 * em : 0,
      swirlCrit: c6 ? { rate: 0.3, damage: 1 } : undefined,
      buffs: [
        kit.buff("combat2", {
          id: "dream",
          target: "team",
          when: () => drift,
          effect: () => ({
            reactionBonuses: { Swirl: (sourceEm * e.param2) / 100 },
            stats: { em: share },
          }),
        }),
        kit.buff("passive2", {
          id: "echo",
          target: "self",
          when: () => a4,
          effect: () => ({ stats: { em: 100 } }),
        }),
        kit.buff(2, {
          id: "elements",
          target: "team",
          when: ({ element }) =>
            drift && [...absorbableElements, "Anemo"].includes(element),
          effect: ({ element }) => ({
            modifiers: {
              extraBonus: element === "Anemo" ? 0 : grant,
              resReduction: shred,
            },
          }),
        }),
        kit.buff(6, {
          id: "radiance",
          target: "self",
          kind: "proc",
          when: () => drift && radiant,
          effect: () => ({ stats: { critRate: 0.1, critDamage: 0.2 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
