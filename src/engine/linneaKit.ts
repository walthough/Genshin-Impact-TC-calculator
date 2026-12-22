import {
  ageField,
  aimedArrow,
  aimedFlight,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
} from "./characterCombatDefinition";
const attacks = standardAttacks(3, 6);
export default {
  stats: ["atk", "def", "baseDef", "em", "healingBonus"],
  actions: {
    ...attacks.actions,
    aim: { label: "Aimed shot" },
    charged: { label: "Geo arrow" },
    quick: { label: "Quick Arrow from outside combat" },
    skill: { label: "Summon Lumi" },
    pound: { label: "Pound-Pound Pummeler" },
    hammer: { label: "Heavy Overdrive Hammer" },
    crush: { label: "Repeated taps to Million Ton Crush" },
    burst: { label: "Survival Guide" },
    tick: { label: "Active healing tick" },
    harmony: { label: "Moondrift Harmony trigger" },
    ally: { label: "Party Lunar-Crystallize damage" },
  },
  fields: {
    flight: aimedFlight,
    weakPoint: countField("Arrow weak point", 0, 1),
    gleam: countField("Ascendant Gleam", 0, 1),
    away: countField("Another character active for summon hit", 0, 1),
    moon: countField("Active ally has Moonsign", 0, 1),
    lumi: ageField("Lumi summon or refresh"),
    standard: countField("Standard form after Crush", 0, 1),
    near: countField("Target near Lumi", 1, 1),
    drift: countField("Nearby Moondrift", 1, 1),
    heal: ageField("Burst"),
    last: ageField("Last Harmony"),
    catalog: countField("Unspent Catalog", 0, 18),
    gain: ageField("Catalog gain or refresh"),
    lunar: { label: "Other Lunar reaction bonus (%)", initial: 0, min: 0 },
  },
  evaluate(kit, a, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(a, n, "Physical");
    const skill = a === "skill",
      burst = a === "burst",
      live = within(s.lumi, e.param4),
      superForm = live && !s.standard,
      crush = superForm && a === "crush",
      hammer = superForm && !!s.drift && a === "hammer";
    const onField = !(
      a === "ally" ||
      (s.away && ["pound", "hammer", "harmony", "tick"].includes(a))
    );
    const defense =
        kit.has(4) && within(s.last, 5) ? 0.25 * (1 + Number(onField)) : 0,
      def = s.def + s.baseDef * defense;
    const self = onField || !s.moon,
      em = kit.talent("passive2").unlocked ? 0.05 * def : 0;
    const shred =
      kit.talent("passive1").unlocked && s.near && (live || skill || burst)
        ? s.gleam
          ? 0.3
          : 0.15
        : 0;
    const crit = kit.has(2) && within(s.last, 8) ? 0.4 : 0,
      baseBonus = Math.min(0.14, 0.00007 * def),
      elevation = kit.has(6) && s.gleam ? 0.25 : 0;
    const stacks = kit.has(1) && within(s.gain, 10) ? s.catalog : 0;
    const spend = Math.min(
      stacks,
      (crush ? 5 : hammer || a === "ally" ? 1 : 0) * (kit.has(6) ? 2 : 1),
    );
    const flat = spend * (kit.has(6) ? 0.75 : 1) * (crush ? 1.5 : 0.75) * def;
    const harmony =
      a === "harmony" || !!(kit.has(2) && s.gleam && (crush || hammer));
    if (["aim", "charged", "quick"].includes(a))
      packets.push(
        aimedArrow(
          s,
          "Arrow",
          a === "aim" ? "Physical" : "Geo",
          a === "aim" ? n.param4 : n.param5 * (a === "quick" ? 0.2 : 1),
        ),
      );
    if (live && a === "pound")
      for (let i = 1; i <= 2; i++)
        packets.push(talentHit("Pound " + i, "skill", "Geo", e.param1, "def"));
    if (crush || hammer)
      packets.push({
        ...talentHit(
          crush ? "Crush" : "Hammer",
          "skill",
          "Geo",
          crush ? e.param3 : e.param2,
          "def",
        ),
        direct: {
          event: { name: "Lunar-Crystallize" },
          baseBonus,
          reactionBonus: s.lunar / 100,
          flat,
          elevation,
        },
      });
    return {
      packets,
      onField,
      facts: [
        {
          label: "Lumi form after action",
          value:
            skill || (burst && !live)
              ? "Super"
              : !live
                ? "Absent"
                : crush || s.standard
                  ? "Standard"
                  : "Super",
        },
        {
          label: "Lumi remaining",
          value: skill || burst ? e.param4 : live ? e.param4 - s.lumi : 0,
          unit: "s",
        },
        { label: "Skill cooldown", value: e.param5, unit: "s" },
        { label: "Burst cooldown", value: q.param6, unit: "s" },
        { label: "Energy cost", value: q.param7 },
        {
          label: burst ? "Party healing per member" : "Active healing",
          value:
            (burst
              ? q.param1 + def * q.param2
              : a === "tick" && within(s.heal, q.param5)
                ? q.param3 + def * q.param4
                : 0) *
            (1 + s.healingBonus / 100),
        },
        { label: "Geo RES reduction", value: 100 * shred, unit: "%" },
        { label: self ? "Linnea EM" : "Active ally EM", value: em },
        { label: "Hydro and Geo CRIT DMG bonus", value: 100 * crit, unit: "%" },
        {
          label: "Active DEF bonus",
          value: (defense * 100) / (onField ? 2 : 1),
          unit: "%",
        },
        {
          label: "Lunar-Crystallize base bonus",
          value: 100 * baseBonus,
          unit: "%",
        },
        { label: "Elevation", value: elevation * 100, unit: "%" },
        { label: "Harmony triggered", value: Number(harmony) },
        { label: "Catalog flat damage", value: flat },
        {
          label: "Catalog remaining",
          value: Math.min(
            18,
            stacks -
              spend +
              (kit.has(1) && (skill || harmony) ? (kit.has(6) ? 18 : 6) : 0),
          ),
        },
      ],
      buffs: [
        kit.buff("passive1", {
          id: "lumi",
          target: "self",
          element: "Geo",
          effect: () => ({ modifiers: { resReduction: shred } }),
        }),
        kit.buff("passive2", {
          id: "guide",
          target: "self",
          effect: () => ({ stats: { em: self ? em : 0 } }),
        }),
        kit.buff(2, {
          id: "harmony",
          target: "self",
          effect: () => ({ stats: { critDamage: crit + (crush ? 1.5 : 0) } }),
        }),
        kit.buff(4, {
          id: "catalog",
          target: "self",
          effect: () => ({ stats: { defPct: defense } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
