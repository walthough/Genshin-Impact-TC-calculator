import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks(3, 6);
export default {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Dawnfrost Darkstar" },
    storm: { label: "Frostfall Storm hit and eligible C4 detonation" },
    detonate: { label: "Previously summoned C4 skull explosion" },
    burst: { label: "Ice Storm" },
    skull: { label: "One Burst skull explosion" },
    reaction: { label: "Party Frozen or Melt" },
    night: { label: "Party Nightsoul Burst" },
    ally: { label: "Other active character’s attack, Skill or Burst hit" },
  },
  fields: {
    age: ageField("Itzpapa summoned"),
    points: countField("Points before optional drain", 0, 100),
    seconds: countField("Whole seconds of prior Opal Fire drain", 0, 20),
    lastStorm: ageField("Previous Frostfall Storm strike"),
    application: ageField("Previous Storm Cryo application on target"),
    fire: countField("Opal Fire previously started", 0, 1),
    last: ageField("Last reaction point recovery"),
    mark: ageField("Target resistance reduction"),
    blades: countField("Remaining Stellar Blades", 0, 19),
    bladeAge: ageField("Last reaction Blade grant"),
    follow: countField("Ally shielded or followed", 1, 1),
    allyTargets: { label: "Opponents hit by ally", initial: 1, min: 1, step: 1 },
    delayed: countField("Resolve C4 separately (1 yes)", 0, 1),
    gainAfter: countField("Apply C6 gain after Skill or Burst damage (1 yes)", 0, 1),
    c4: ageField("Last C4 trigger"),
    cifra: countField("Prior Cifra", 0, 40),
    targets: countField("Enemies in Burst", 1),
    active: countField("Citlali active during delayed hit", 0, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(action, n, "Cryo"),
      facts: Fact[] = [];
    const skill = action === "skill",
      live = skill || within(s.age, e.param4),
      burst = action === "burst",
      reaction = action === "reaction" && live;
    const a1 = kit.talent("passive1").unlocked,
      a4 = kit.talent("passive2").unlocked;
    const em = s.em + (kit.has(2) ? 125 : 0);
    const burning = (points: number) =>
      live &&
      (kit.has(6) || points >= 50 || ((!!s.fire || drained > 0) && points > 0 && !skill));
    const drained = !kit.has(6) && (s.fire || s.points >= 50)
      ? Math.min(s.points, s.seconds * e.param7)
      : 0;
    const before = s.points - drained;
    const storm = action === "storm" && burning(before) && !within(s.lastStorm, 1);
    if (action === "storm")
      facts.push({
        label: "Storm applies Cryo",
        value: storm && !within(s.application, 1.5) ? "Yes" : "No",
      });
    const summoned = storm && kit.has(4) && !within(s.c4, 8);
    const extra = (summoned && !s.delayed) || (kit.has(4) && action === "detonate");
    const gain = skill
      ? e.param6
      : burst
        ? q.param3
        : action === "skull"
          ? q.param4
          : reaction && a1 && !within(s.last, 8)
            ? 16
            : action === "night" && a4
              ? 4
              : extra
                ? 16
                : 0;
    const pool = Math.min(e.param9, before + gain);
    const convert = live && kit.has(6);
    const cifra = convert ? Math.min(40, (skill ? 0 : s.cifra) + pool) : 0;
    const points = convert ? 0 : pool;
    const shred =
      a1 && (reaction || within(s.mark, 12)) ? (kit.has(2) ? 40 : 20) : 0;
    const spend = kit.has(1) && live && action === "ally"
      ? Math.min(s.blades, s.allyTargets)
      : 0;
    const blades =
      !kit.has(1) || !live
        ? 0
        : skill
          ? 10
          : s.blades -
            spend +
            (reaction && !within(s.bladeAge, 8) ? 3 : 0);
    if (action === "charged") {
      packets.push(talentHit("Charged", "charged", "Cryo", n.param4));
      facts.push({ label: "Stamina cost", value: n.param5 });
    }
    if (skill) {
      const shield = e.param2 * em + e.param3;
      packets.push(talentHit("Obsidian Tzitzimitl", "skill", "Cryo", e.param1));
      facts.push(
        { label: "Shield", value: shield },
        { label: "Cryo absorption", value: shield * 2.5 },
        { label: "Nearby active shields", value: kit.has(2) ? "Yes" : "No" },
        { label: "Shield and Itzpapa duration", value: e.param4, unit: "s" },
        { label: "Skill cooldown", value: e.param8, unit: "s" },
      );
    }
    if (storm || burst) {
      if (storm || s.targets)
        packets.push({
          ...talentHit(
            storm ? "Frostfall" : "Ice Storm",
            storm ? "skill" : "burst",
            "Cryo",
            storm ? e.param5 : q.param1,
          ),
          additionalScaling: a4
            ? [{ stat: "em", coefficient: storm ? 0.9 : 12 }]
            : [],
        });
      if (storm)
        facts.push({ label: "C4 skull summoned", value: summoned ? "Yes" : "No" });
      if (burst)
        facts.push(
          { label: "Skulls summoned", value: Math.min(3, s.targets) },
          { label: "Energy cost", value: q.param6 },
          { label: "Burst cooldown", value: q.param5, unit: "s" },
        );
    }
    if (extra)
      packets.push(talentHit("Obsidian Skull", "proc", "Cryo", 18, "em"));
    if (action === "skull")
      packets.push(talentHit("Spiritvessel Skull", "burst", "Cryo", q.param2));
    facts.push(
      { label: "Nightsoul points", value: points },
      { label: "Opal Fire", value: burning(points) ? "Active" : "Inactive" },
      {
        label: "Drain per second",
        value: burning(points) && !convert ? e.param7 : 0,
      },
      { label: "Energy restored", value: extra ? 8 : 0 },
      { label: "Stellar Blades", value: blades },
      { label: "Opponents buffed by Stellar Blades", value: spend },
      { label: "Ally flat damage added", value: spend ? 2 * em : 0 },
      {
        label: "Shielded or followed ally EM",
        value: kit.has(2) && live && s.follow ? 250 : 0,
      },
      { label: "Pyro and Hydro RES reduction", value: shred, unit: "%" },
      { label: "Cifra", value: cifra },
      { label: "Party Pyro and Hydro bonus", value: cifra * 1.5, unit: "%" },
    );
    const prior = live && !skill ? s.cifra : 0;
    const selfCifra = extra || (s.gainAfter && (skill || burst)) ? prior : cifra;
    return {
      packets,
      facts,
      onField:
        action === "ally"
          ? false
          : ["storm", "skull", "detonate"].includes(action)
            ? !!s.active
            : true,
      buffs: [
        kit.buff(2, {
          id: "mastery",
          target: "self",
          effect: () => ({ stats: { em: 125 } }),
        }),
        kit.buff(2, {
          id: "protection",
          target: "allies",
          when: () => live && !!s.follow,
          effect: () => ({ stats: { em: 250 } }),
        }),
        kit.buff(1, {
          id: "blade",
          target: "allies",
          when: ({ actor, active, kind }) =>
            spend > 0 &&
            active === actor &&
            ["normal", "charged", "plunge", "skill", "burst"].includes(kind),
          effect: () => ({ modifiers: { flatBonus: 2 * em } }),
        }),
        kit.buff("passive1", {
          id: "rain",
          target: "team",
          when: ({ element }) => ["Hydro", "Pyro"].includes(element),
          effect: () => ({ modifiers: { resReduction: shred / 100 } }),
        }),
        kit.buff(6, {
          id: "law",
          target: "team",
          effect: ({ actor, element }) => ({
            modifiers: {
              extraBonus:
                (actor === "citlali" ? selfCifra : cifra) *
                ((actor === "citlali" ? 0.025 : 0) +
                  (["Pyro", "Hydro"].includes(element) ? 0.015 : 0)),
            },
          }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
