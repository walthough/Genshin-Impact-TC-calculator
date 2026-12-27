import { recipientDamage, recipientFields } from "./dendroRecipient";
import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks(4, 7);
export default {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    press: { label: "Press Skill" },
    hold: { label: "Release held Skill" },
    burst: { label: "Shrine of Maya" },
    Burning: { label: "Party Burning tick" },
    Bloom: { label: "Party Bloom" },
    Hyperbloom: { label: "Party Hyperbloom" },
    Burgeon: { label: "Party Burgeon" },
    lunar: { label: "Party Lunar-Bloom hit" },
    karma: { label: "Reaction or core damage on linked target" },
  },
  fields: {
    mark: ageField("Target Seed age"),
    others: countField("Other nearby marked enemies", 0, 8),
    last: ageField("Previous Tri-Karma proc"),
    field: ageField("Since Shrine cast"),
    outside: countField("Active character outside Shrine (1 yes)", 0, 1),
    off: countField("Nahida off field for Tri-Karma (1 yes)", 0, 1),
    pyro: countField("Pyro teammates", 0, 3),
    electro: countField("Electro teammates", 0, 3),
    hydro: countField("Hydro teammates", 0, 3),
    ...recipientFields,
    ownerLevel: { label: "Reaction owner level", initial: 90, min: 1, max: 100, step: 1 },
    snapshot: {
      label: "Highest eligible EM at Shrine cast (−1 uses current estimate)",
      initial: -1,
      min: -1,
    },
    excluded: { label: "Transferred EM included in Nahida’s current EM", initial: 0, min: 0 },
    highest: {
      label: "Highest eligible teammate EM before A1",
      initial: 0,
      min: 0,
    },
    quicken: ageField("Prior Catalyze reaction on marked enemy"),
    used: countField("Karmic Oblivions used", 0, 6),
    previous: ageField("Previous Karmic Oblivion"),
    otherRate: {
      label: "Other transformative reaction CRIT Rate (%)",
      initial: 0,
      min: 0,
      max: 100,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    if (s.pyro + s.electro + s.hydro > 3)
      throw RangeError("At most three teammates");
    const marked = within(s.mark, e.param6);
    const count = Number(marked) + s.others;
    if (count > 8) throw RangeError("At most eight marked enemies");
    const tier = (total: number, one: number, two: number) =>
      [0, one, two][Math.min(2, total + Number(kit.has(1)))];
    const duration = q.param7 + tier(s.hydro, q.param5, q.param6);
    const cast = action === "burst",
      inside = cast || (!s.outside && within(s.field, duration));
    const pyro = inside ? tier(s.pyro, q.param1, q.param2) : 0;
    const interval = inside
      ? (e.param5 * 1000 - tier(s.electro, q.param3, q.param4) * 1000) / 1000
      : e.param5;
    const onField = action !== "karma" || !s.off;
    const c4 = kit.has(4) && count ? 80 + 20 * Math.min(4, count) : 0;
    if (s.excluded > s.em) throw RangeError("Transferred EM exceeds current EM");
    if (s.snapshot < 0 && s.snapshot !== -1) throw RangeError("Invalid Shrine snapshot");
    const eligible = s.snapshot === -1
      ? Math.max(s.highest, s.em - s.excluded + c4)
      : s.snapshot;
    const share =
      inside && kit.talent("passive1").unlocked
        ? Math.min(250, eligible * 0.25)
        : 0;
    const excess = kit.talent("passive2").unlocked
      ? Math.max(0, Math.min(800, s.em + c4 + (onField ? share : 0) - 200))
      : 0;
    const crit = marked && kit.has(2);
    const shred = kit.has(2) && within(s.quicken, 8);
    const facts: Fact[] = [
      { label: "Shrine duration", value: duration, unit: "s" },
      { label: "Tri-Karma interval", value: interval, unit: "s" },
      { label: "Active EM bonus", value: share },
      { label: "C4 EM bonus", value: c4 },
      { label: "DEF reduction", value: shred ? 30 : 0, unit: "%" },
      {
        label: "Burning, Bloom, Hyperbloom and Burgeon CRIT Rate",
        value: Math.min(100, s.otherRate + (crit ? 20 : 0)),
        unit: "%",
      },
      { label: "C2 reaction CRIT DMG", value: crit ? 100 : 0, unit: "%" },
      { label: "Lunar-Bloom CRIT Rate bonus", value: crit ? 10 : 0, unit: "%" },
      { label: "Lunar-Bloom CRIT DMG bonus", value: crit ? 20 : 0, unit: "%" },
    ];
    const packets = attacks.packets(action, n, "Dendro");
    if (action === "charged") {
      packets.push(talentHit("Charged", "charged", "Dendro", n.param5));
      facts.push({ label: "Stamina cost", value: n.param6 });
    }
    if (cast)
      facts.push(
        { label: "Cooldown", value: q.param8, unit: "s" },
        { label: "Energy cost", value: q.param9 },
      );
    if (action === "press" || action === "hold") {
      const hold = action === "hold";
      packets.push(
        talentHit(
          "All Schemes to Know",
          "skill",
          "Dendro",
          hold ? e.param2 : e.param1,
        ),
      );
      facts.push(
        { label: "Cooldown", value: hold ? e.param8 : e.param7, unit: "s" },
        { label: "Seed duration", value: e.param6, unit: "s" },
        { label: "Target cap", value: 8 },
      );
      if (hold)
        facts.push({ label: "Maximum aiming time", value: 5, unit: "s" });
    }
    const oblivion =
      kit.has(6) &&
      marked &&
      within(s.field, 10) &&
      s.used < 6 &&
      !within(s.previous, 0.2) &&
      (packets[0]?.kind === "normal" || action === "charged");
    const karma = action === "karma" && marked && !within(s.last, interval);
    if (karma || oblivion)
      packets.push({
        ...talentHit(
          karma ? "Tri-Karma Purification" : "Karmic Oblivion",
          "skill",
          "Dendro",
          karma ? e.param3 : 2,
        ),
        additionalScaling: [{ stat: "em", coefficient: karma ? e.param4 : 4 }],
      });
    return {
      standaloneReactionFacts: recipientDamage(s, action, crit, 0),
      packets,
      facts,
      onField,
      buffs: [
        kit.buff("passive1", {
          id: "compassion",
          target: "active",
          effect: () => ({ stats: { em: share } }),
        }),
        kit.buff(4, {
          id: "stem",
          target: "self",
          effect: () => ({ stats: { em: c4 } }),
        }),
        kit.buff("combat3", {
          id: "shrine",
          target: "self",
          kind: "skill",
          when: () => karma || oblivion,
          effect: () => ({ modifiers: { extraBonus: pyro } }),
        }),
        kit.buff("passive2", {
          id: "awakening",
          target: "self",
          kind: "skill",
          when: () => karma || oblivion,
          effect: () => ({
            modifiers: { extraBonus: excess * 0.001 },
            stats: { critRate: excess * 0.0003 },
          }),
        }),
        kit.buff(2, {
          id: "root",
          target: "team",
          when: () => shred,
          effect: () => ({ modifiers: { defReduction: 0.3 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
