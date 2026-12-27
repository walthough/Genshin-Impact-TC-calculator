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
const reactions = [
  "Lunar-Charged",
  "Lunar-Bloom",
  "Lunar-Crystallize",
] as const;
const elements = ["Electro", "Dendro", "Geo"] as const;
const family = " (1 Charged, 2 Bloom, 3 Crystallize)";
export default {
  stats: ["atk", "hp", "baseHp", "em"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack or Moondew Cleanse" },
    skill: { label: "Eternal Tides" },
    tick: { label: "Gravity Ripple hit" },
    gravity: { label: "Accumulate Gravity from Lunar trigger or damage" },
    burst: { label: "Moonlit Melancholy" },
    reaction: { label: "Party Lunar reaction" },
  },
  fields: {
    gleam: countField("Ascendant Gleam", 0, 1),
    active: countField("Columbina active for delayed events", 0, 1),
    dew: countField("Verdant Dew", 0, 3),
    moon: countField("Moonridge Dew", 0, 3),
    grants: countField("Moonridge grants this 18s window", 0, 3),
    ripple: ageField("Ripple cast"),
    lastTick: ageField("Previous Ripple hit this cast"),
    points: { label: "Prior Gravity", initial: 0, min: 0, max: 60 },
    seconds: {
      label: "Qualifying Gravity accumulation (s)",
      initial: 2,
      min: 0,
      max: 2,
    },
    type: {
      ...countField("Dominant Gravity or party reaction" + family, 1, 3),
      min: 1,
    },
    prior: { ...countField("Previous Brilliance type" + family, 1, 3), min: 1 },
    domain: ageField("Domain age while inside"),
    first: ageField("Lunacy 1"),
    second: ageField("Lunacy 2"),
    third: ageField("Lunacy 3"),
    instant: ageField("Last C1 immediate attack"),
    shine: ageField("Last Brilliance"),
    boost: ageField("Last C4 damage increase"),
    lc: ageField("Domain Lunar-Charged"),
    lb: ageField("Domain Lunar-Bloom"),
    geo: ageField("Domain Lunar-Crystallize"),
    bonusLunar: { label: "Other Lunar reaction bonus (%)", initial: 0, min: 0 },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(action, n, "Hydro"),
      facts: Fact[] = [];
    const cast = action === "skill",
      live = cast || within(s.ripple, e.param9),
      domain = action === "burst" || within(s.domain, q.param3);
    const inside = domain && action === "reaction",
      a4 = inside && kit.talent("passive2").unlocked;
    const onField =
      !["tick", "gravity", "reaction"].includes(action) || !!s.active;
    const gain =
      live && action === "gravity"
        ? ((s.seconds * e.param7) / e.param6) * (kit.has(2) ? 1.34 : 1)
        : 0;
    const full = gain > 0 && s.points + gain >= e.param8;
    if (full)
      facts.push({
        label: "Qualifying time after Interference (enter separately)",
        value: s.seconds * Math.max(0, (s.points + gain - e.param8) / gain),
        unit: "s",
      });
    const proc = full || (cast && kit.has(1) && !within(s.instant, 15));
    const c1 = proc && kit.has(1) && !!s.gleam;
    const prior = kit.has(2) && within(s.shine, 8),
      shine = (kit.has(2) && proc) || prior;
    const hp = s.hp + (shine ? 0.4 * s.baseHp : 0);
    const gift = shine && s.gleam ? (proc ? s.type : s.prior) : 0;
    const stats = {
      atk: gift === 1 ? hp * 0.01 : 0,
      em: gift === 2 ? hp * 0.0035 : 0,
      def: gift === 3 ? hp * 0.01 : 0,
    };
    const c4 = proc && kit.has(4) && !within(s.boost, 15);
    const critElements = elements.filter(
      (_, i) =>
        within([s.lc, s.lb, s.geo][i], 8) || (inside && s.type === i + 1),
    );
    const old = [s.first, s.second, s.third].filter((t) =>
      within(t, 10),
    ).length;
    const stacks = kit.talent("passive1").unlocked
      ? Math.min(3, old + Number(proc))
      : 0;
    const baseBonus = Math.min(0.07, hp * 0.000002),
      reactionBonus = (domain ? q.param2 : 0) + s.bonusLunar / 100;
    const elevation = [0, 0.015, 0.085, 0.1, 0.115, 0.13, 0.2][kit.rank];
    const direct = (i: number, coeff: number, count: number) => {
      for (let j = 1; j <= count; j++)
        packets.push({
          ...talentHit(
            reactions[i] + " " + j,
            "proc",
            elements[i],
            coeff,
            "hp",
          ),
          direct: {
            event: { name: reactions[i] },
            baseBonus,
            reactionBonus,
            elevation,
          },
        });
    };
    const cleanse = action === "charged" && s.dew + s.moon > 0;
    const grant = a4 && s.type === 2 && s.grants < 3 && s.moon < 3;
    if (cleanse) direct(1, n.param6, 3);
    else if (action === "charged")
      packets.push(talentHit("Charged", "charged", "Hydro", n.param4));
    if (action === "charged")
      facts.push({ label: "Stamina cost", value: cleanse ? 0 : n.param5 });
    if (cast) {
      packets.push(
        talentHit("Eternal Tides", "skill", "Hydro", e.param1, "hp"),
      );
      facts.push(
        { label: "Ripple duration", value: e.param9, unit: "s" },
        { label: "Skill cooldown", value: e.param10, unit: "s" },
      );
    }
    if (action === "tick" && live && !within(s.lastTick, 2))
      packets.push(
        talentHit("Gravity Ripple", "skill", "Hydro", e.param2, "hp"),
      );
    if (action === "burst") {
      packets.push(
        talentHit("Moonlit Melancholy", "burst", "Hydro", q.param1, "hp"),
      );
      facts.push(
        { label: "Domain duration", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param5 },
        { label: "Burst cooldown", value: q.param4, unit: "s" },
      );
    }
    if (proc) {
      const bloom = s.type === 2;
      direct(
        s.type - 1,
        e["param" + (s.type + 2)] + (c4 ? (bloom ? 0.025 : 0.125) : 0),
        bloom ? 5 : 1,
      );
      const shield = c1 && s.type === 3 ? 0.12 * hp : 0;
      facts.push(
        { label: "Active Energy", value: c1 && s.type === 1 ? 6 : 0 },
        { label: "Columbina C4 Energy", value: kit.has(4) ? 4 : 0 },
        {
          label: "Active interruption resistance",
          value: c1 && bloom ? 8 : 0,
          unit: "s",
        },
        { label: "Rainsea Shield (8s)", value: shield },
        { label: "Hydro absorption", value: shield * 2.5 },
      );
    }
    facts.push(
      { label: "Moonsign levels added", value: 1 },
      {
        label: "Lunar conversions",
        value: "Electro-Charged, Bloom, Hydro Crystallize",
      },
      { label: "Wider Ripple", value: live && s.gleam ? "Yes" : "No" },
      {
        label: "Gravity remaining",
        value: !live || cast || full ? 0 : s.points + gain,
      },
      { label: "Lunacy stacks", value: stacks },
      {
        label: "Verdant Dew remaining",
        value: s.dew - Number(cleanse && !!s.dew),
      },
      {
        label: "Moonridge grants this window",
        value: s.grants + Number(grant),
      },
      {
        label: "Moonridge Dew remaining",
        value: s.moon + Number(grant) - Number(cleanse && !s.dew),
      },
      {
        label: "Extra strike chance per cloud strike or Moondrift",
        value: a4 && s.type !== 2 ? 33 : 0,
        unit: "%",
      },
      { label: "Lunar base increase", value: 100 * baseBonus, unit: "%" },
      {
        label: "Domain Lunar bonus",
        value: domain ? q.param2 * 100 : 0,
        unit: "%",
      },
      { label: "Lunar elevation", value: elevation * 100, unit: "%" },
      { label: "Max HP", value: hp },
      { label: "Active ATK added", value: stats.atk },
      { label: "Active EM added", value: stats.em },
      { label: "Active DEF added", value: stats.def },
      {
        label: "Elements with +80% CRIT DMG",
        value:
          kit.has(6) && critElements.length
            ? ["Hydro", ...critElements].join(", ")
            : "None",
      },
    );
    return {
      packets,
      facts,
      onField,
      buffs: [
        kit.buff("passive1", {
          id: "lunacy",
          target: "self",
          effect: ({ kind }) => ({
            stats: {
              critRate: 0.05 * (cast && kind === "skill" ? old : stacks),
            },
          }),
        }),
        kit.buff(2, {
          id: "brilliance",
          target: "self",
          when: ({ kind }) => (cast && kind === "skill" ? prior : shine),
          effect: () => ({ stats: { hpPct: 0.4 } }),
        }),
        kit.buff(2, {
          id: "gift",
          target: "team",
          when: ({ actor, active }) => actor === active && !!gift,
          effect: () => ({ stats }),
        }),
        kit.buff(6, {
          id: "domain",
          target: "team",
          when: ({ element }) =>
            !!critElements.length &&
            (element === "Hydro" || critElements.some((x) => x === element)),
          effect: () => ({ stats: { critDamage: 0.8 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
