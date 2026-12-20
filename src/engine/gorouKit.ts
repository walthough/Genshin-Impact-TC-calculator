import {
  aimedArrow,
  aimedFlight,
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(4, 7);

const gorouCombat: CombatAdapter = {
  stats: ["atk", "def", "baseDef", "healingBonus"],
  actions: {
    ...attacks.actions,
    aimed: { label: "Aimed shot" },
    full: { label: "Fully charged aimed shot" },
    skill: { label: "Cast Inuzaka All-Round Defense" },
    burst: { label: "Cast General’s Glory" },
    collapse: { label: "Crystal Collapse hit" },
    heal: { label: "General’s Glory healing tick" },
  },
  fields: {
    flight: aimedFlight,
    geoCount: {
      label: "Geo characters in the party",
      initial: 3,
      min: 1,
      max: 4,
      step: 1,
    },
    bannerAge: ageField("Age of a standing War Banner"),
    burstAge: ageField("Age of General’s Glory"),
    inField: countField("Recipient is in the field (0 or 1)", 1, 1),
    onField: countField("Gorou is the active character (0 or 1)", 1, 1),
    lingering: countField(
      "Gorou retains the latest field DEF buff (0 or 1)",
      0,
      1,
    ),
    geoAtLastCast: {
      label: "Geo party count at the latest C6 grant",
      initial: 3,
      min: 1,
      max: 4,
      step: 1,
    },
    c6Age: ageField("Age of last successful C6 cast grant"),
    extensionEvents: countField(
      "Eligible C2 Crystallize events during this Burst",
      0,
      3,
    ),
    cooldownEvents: countField(
      "Eligible C1 cooldown triggers since Skill cast",
    ),
    weakPoint: countField("Aimed shot hits a weak point (0 or 1)", 0, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const duration = q.param3 + (kit.has(2) ? s.extensionEvents : 0);
    const currentBurst = s.burstAge >= 0 && s.burstAge < duration;
    const banner = s.bannerAge >= 0 && s.bannerAge < e.param4 && !currentBurst;
    const inField = !!s.inField && (banner || currentBurst);
    const afterBurst = action === "burst" ? 0 : s.burstAge;
    const a1 =
      kit.talent("passive1").unlocked && afterBurst >= 0 && afterBurst < 12;
    const c6Damage =
      s.geoAtLastCast >= 3 ? 0.4 : s.geoAtLastCast === 2 ? 0.2 : 0.1;
    const fieldDef =
      s.geoCount >= 1 && (s.lingering || (s.onField && inField)) ? e.param2 : 0;
    const buffs = [
      kit.buff("combat2", {
        id: "gorou-field",
        target: "team",
        when: ({ actor, active }) =>
          (inField && actor === active) || (actor === "gorou" && !!s.lingering),
        effect: ({ element }) => ({
          stats: { def: e.param2 },
          modifiers: {
            extraBonus: s.geoCount >= 3 && element === "Geo" ? e.param3 : 0,
          },
        }),
      }),
      kit.buff("passive1", {
        id: "gorou-heedless",
        target: "team",
        duration: 12,
        events: afterBurst >= 0 ? [{ time: -afterBurst }] : [],
        effect: () => ({ stats: { defPct: 0.25 } }),
      }),
      kit.buff(6, {
        id: "gorou-valiant-hound",
        target: "team",
        element: "Geo",
        duration: 12,
        events: s.c6Age >= 0 ? [{ time: -s.c6Age }] : [],
        effect: () => ({ stats: { critDamage: c6Damage } }),
      }),
    ];
    const packets = attacks.packets(action, n, "Physical");
    const facts: Fact[] = [
      {
        label: "Field DEF bonus for active recipient",
        value:
          inField || action === "burst" || (action === "skill" && !currentBurst)
            ? e.param2
            : 0,
      },
      {
        label: "Field interruption resistance tier reached",
        value:
          s.geoCount >= 2 &&
          (inField ||
            action === "burst" ||
            (action === "skill" && !currentBurst))
            ? "Yes"
            : "No",
      },
      {
        label: "Field Geo DMG Bonus for active recipient",
        value:
          s.geoCount >= 3 &&
          (inField ||
            action === "burst" ||
            (action === "skill" && !currentBurst))
            ? 100 * e.param3
            : 0,
        unit: "%",
      },
    ];
    if (action === "aimed" || action === "full") {
      const full = action === "full";
      packets.push(
        aimedArrow(
          s,
          "Aimed shot",
          full ? "Geo" : "Physical",
          full ? n.param6 : n.param5,
        ),
      );
    }
    const a4 = kit.talent("passive2").unlocked;
    if (action === "skill") {
      packets.push({
        ...talentHit("War Banner hit", "skill", "Geo", e.param1),
        additionalScaling: a4 ? [{ coefficient: 1.56, stat: "def" }] : [],
      });
      facts.push(
        { label: "Skill cooldown", value: e.param5, unit: "s" },
        { label: "Creates a War Banner", value: currentBurst ? "No" : "Yes" },
      );
    } else if (s.bannerAge >= 0) {
      facts.push({
        label: "Skill cooldown remaining",
        value: Math.max(
          0,
          e.param5 - s.bannerAge - (kit.has(1) ? 2 * s.cooldownEvents : 0),
        ),
        unit: "s",
      });
    }
    if (action === "burst") {
      packets.push(
        talentHit(
          "General’s Glory hit",
          "burst",
          "Geo",
          q.param1 + (a4 ? 0.156 : 0),
          "def",
        ),
      );
      facts.push(
        { label: "Base Burst duration", value: q.param3, unit: "s" },
        { label: "Burst cooldown", value: q.param4, unit: "s" },
        { label: "Burst energy cost", value: q.param5 },
      );
    }
    if (action === "collapse" && currentBurst) {
      packets.push(
        talentHit(
          "Crystal Collapse",
          "burst",
          "Geo",
          q.param2 + (a4 ? 0.156 : 0),
          "def",
        ),
      );
      facts.push({
        label: "Burst duration after C2 extension",
        value: duration,
        unit: "s",
      });
    }
    if (action === "heal") {
      const heals = kit.has(4) && currentBurst && inField && s.geoCount >= 2;
      const def = s.def + fieldDef + (a1 ? 0.25 * s.baseDef : 0);
      facts.push({
        label: "Active recipient healing per tick",
        value: heals ? 0.5 * def * (1 + s.healingBonus / 100) : 0,
      });
    }
    return { packets, buffs, facts, onField: !!s.onField };
  },
};

export default gorouCombat;
