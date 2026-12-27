import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
} from "./characterCombatDefinition";
const attacks = standardAttacks(4, 7);
export default {
  stats: ["atk", "hp", "baseHp", "healingBonus"],
  actions: {
    ...attacks.actions,
    charged: { label: "Water ball" },
    skill: { label: "Sonorous Dawn" },
    horn: { label: "Horn attack" },
    heal: { label: "Song healing tick" },
    burst: { label: "Sink With Thee" },
    ally: { label: "Eligible Hydro or Cryo ally hit" },
    stellar: { label: "Ally Stellar Swirl hit" },
    generate: { label: "Generate Stellar Vortex" },
    explode: { label: "Detonate Wandering Vortex" },
    radiance: { label: "Enter Stellar Swirl Radiance" },
  },
  fields: {
    song: ageField("Skill cast"),
    hit: ageField("Last Skill hit on target"),
    horn: ageField("Last Horn hit"),
    heal: ageField("Last healing tick"),
    away: countField("Horn or ally attacker off-field", 0, 1),
    recipient: {
      label: "Healed character HP before tick (%)",
      initial: 100,
      min: 0,
      max: 100,
    },
    first: ageField("First C4 stack"),
    second: ageField("Second C4 stack"),
    third: ageField("Third C4 stack"),
    convert: countField("Existing Stellar Vortex at cast", 0, 1),
    vortex: countField("Wandering Vortex present", 0, 1),
    created: ageField("Last Wandering Vortex generation"),
    blast: ageField("Last Wandering Vortex explosion"),
    targets: { ...countField("Enemies hit by this attack", 1), min: 1 },
    healHp: {
      label: "Max HP at previous C1 heal (0 uses current)",
      initial: 0,
      min: 0,
    },
    lead: countField("Unspent Lead Vocal", 25, 25),
    chorus: countField("Unspent Chorus", 10, 10),
  },
  evaluate(kit, a, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(a, n, "Hydro");
    const skill = a === "skill",
      duration = e.param2 + (kit.has(2) ? 9 : 0),
      song = skill || within(s.song, duration),
      horn = a === "horn" && song,
      heal = a === "heal" && song,
      burst = a === "burst",
      stellar = a === "stellar",
      ally = stellar || a === "ally",
      onField = !((ally || horn || heal) && s.away),
      stacks = kit.has(4)
        ? [s.first, s.second, s.third].filter((t) => within(t, 6)).length
        : 0,
      hp = s.hp + s.baseHp * 0.2 * stacks,
      low = kit.has(4) && s.recipient < 40,
      atk = kit.has(1) && (heal || within(s.heal, 5)) ? 0.008 * (heal ? hp : s.healHp || hp) : 0,
      a1 = kit.talent("passive1").unlocked,
      generated = a1 && song && (a === "generate" || (skill && !!s.convert)),
      wandering =
        a1 &&
        (generated || a === "explode" || !!s.vortex || within(s.blast, 5)),
      voices = kit.has(2) && (horn || within(s.horn, 5)),
      crit = voices && (onField || kit.has(6)) ? (wandering ? 0.6 : 0.5) : 0,
      final = kit.has(6) && song,
      shred =
        within(s.hit, e.param9) || within(s.horn, e.param9) ? e.param8 : 0;
    if (a === "charged")
      packets.push(talentHit("Water ball", "charged", "Hydro", n.param5));
    if (skill || horn)
      packets.push(
        talentHit(
          skill ? "Sonorous Dawn" : "Horn",
          "skill",
          "Hydro",
          skill ? e.param1 : e.param4,
          "hp",
        ),
      );
    if (burst)
      packets.push(
        talentHit("Sink With Thee", "burst", "Hydro", q.param1, "hp"),
      );
    const vocal =
        kit.talent("passive2").unlocked && (skill || within(s.song, 30)),
      lead = vocal ? (skill ? 25 : s.lead) : 0,
      chorus = vocal ? (skill ? 10 : s.chorus) : 0,
      consume =
        (ally || packets.length > 0) &&
        stellar === wandering
          ? Math.min(s.targets, onField ? lead : chorus)
          : 0,
      flat = consume
        ? Math.min(25000, Math.max(0, hp - 40000)) * (stellar ? 0.26 : 0.14)
        : 0;
    return {
      packets,
      onField,
      buffs: [
        kit.buff("combat2", {
          id: "song",
          target: "self",
          effect: () => ({ modifiers: { resReduction: shred } }),
        }),
        kit.buff("combat3", {
          id: "coda",
          target: "self",
          kind: "burst",
          effect: () => ({ modifiers: { extraBonus: song ? q.param2 : 0 } }),
        }),
        kit.buff("passive2", {
          id: "vocal",
          target: "self",
          effect: () => ({ modifiers: { flatBonus: flat } }),
        }),
        kit.buff(1, {
          id: "heal",
          target: "self",
          effect: () => ({ stats: { atk } }),
        }),
        kit.buff(2, {
          id: "voices",
          target: "self",
          effect: () => ({ stats: { critDamage: wandering ? 0 : crit } }),
        }),
        kit.buff(4, {
          id: "health",
          target: "self",
          effect: () => ({ stats: { hpPct: 0.2 * stacks } }),
        }),
        kit.buff(6, {
          id: "echo",
          target: "self",
          effect: () => ({ modifiers: { extraBonus: final ? 0.6 : 0 } }),
        }),
      ],
      facts: [
        {
          label: "Song remaining",
          value: skill ? duration : song ? duration - s.song : 0,
          unit: "s",
        },
        {
          label: "Active interruption resistance increased",
          value: Number(song),
        },
        { label: "Horn interval", value: e.param3, unit: "s" },
        { label: "Healing interval", value: e.param7, unit: "s" },
        {
          label: "Active healing",
          value: heal
            ? (e.param5 + e.param6 * hp) *
              (1 + s.healingBonus / 100) *
              (low ? 1.5 : 1)
            : 0,
        },
        {
          label: "HP stacks after",
          value: Math.min(3, stacks + Number(kit.has(4) && heal && !low)),
        },
        { label: "Party ATK", value: atk },
        {
          label: "Hydro and Cryo RES reduction after",
          value: 100 * (skill || horn ? e.param8 : shred),
          unit: "%",
        },
        { label: "Wandering Vortex created", value: Number(generated) },
        {
          label: "Anemo RES reduction",
          value:
            a1 &&
            (generated ||
              a === "explode" ||
              within(s.created, 6) ||
              within(s.blast, 6))
              ? 35
              : 0,
          unit: "%",
        },
        {
          label: "Radiance extension",
          value: a === "radiance" && a1 && song ? 4 : 0,
          unit: "s",
        },
        {
          label: "Lead Vocal remaining",
          value: lead - (onField ? consume : 0),
        },
        {
          label: "Chorus remaining",
          value: chorus - (onField ? 0 : consume),
        },
        { label: "Vocal stacks consumed", value: consume },
        { label: "Added damage", value: flat },
        {
          label: wandering
            ? "Stellar Swirl CRIT DMG"
            : "Hydro and Cryo CRIT DMG",
          value: 100 * crit,
          unit: "%",
        },
        {
          label: "Party Hydro and Cryo DMG bonus",
          value: final ? 60 : 0,
          unit: "%",
        },
        {
          label: "Party Stellar Swirl elevation",
          value: final ? 25 : 0,
          unit: "%",
        },
        { label: "Skill cooldown", value: e.param10, unit: "s" },
        { label: "Burst cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      ],
    };
  },
} satisfies CombatAdapter;
