import {
  absorbableElements,
  elementField,
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = physicalAttacks([[1], [2, 3], [4]], 7, [5]);
const mix = { Pyro: 0.45, Hydro: 0.45, Cryo: 0.6, Geo: 0.5 };
export default {
  stats: ["atk", "def", "baseDef", "healingBonus"],
  actions: {
    ...attacks.actions,
    n4: { label: "Blade Roller 4" },
    skill: { label: "Yohual’s Scratch" },
    burst: { label: "Ocelotlicue Point!" },
    tick: { label: "Ebullient healing tick" },
    swap: { label: "Eligible Transmission" },
    move: { label: "Sprint or leap" },
    heal: { label: "Imperishable Night healing tick" },
    end: { label: "End Blade Roller" },
  },
  fields: {
    first: elementField("Teammate 1"),
    second: elementField("Teammate 2"),
    third: elementField("Teammate 3"),
    age: ageField("Blessing elapsed excluding C6 pauses"),
    points: countField("Points before action after drain", 45, 90),
    start: countField(
      "Transmission start (1 swap only, 2 extended by Skill)",
      0,
      2,
    ),
    fuel: countField("Maintained by Phlogiston", 0, 1),
    swap: ageField("Last party Transmission"),
    gain: ageField("Last A1 gain"),
    night: ageField("Last nearby Nightsoul Burst"),
    echo: ageField("Last A4 equivalent Burst"),
    samples: ageField("Last full activation"),
    burst: ageField("Last Burst"),
    skill: ageField("Last Skill for Blooming Blessing"),
    used: countField("Recipient’s C4 hits spent", 0, 6),
    targets: { ...countField("Targets per strike", 1), min: 1 },
    imperishable: ageField("Last C6 trigger"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const changed = [s.first, s.second, s.third]
      .filter(Boolean)
      .map((i) => absorbableElements[i - 1]);
    const support = changed.length >= 2;
    const limit =
      (s.start === 1 ? 4 : e.param4 + (s.start === 2 ? 4 : 0)) *
      (kit.has(1) ? 1.45 : 1);
    const timed = within(s.age, limit);
    const roller =
      s.age >= 0 &&
      ((timed && (s.points > 0 || (kit.has(6) && within(s.imperishable, 5)))) ||
        !!s.fuel);
    const skill = action === "skill",
      swap = action === "swap" && !within(s.swap, 10),
      burst = action === "burst";
    const normal = /^n[1-4]$/.test(action),
      plunge = ["collision", "low", "high"].includes(action);
    if (action === "n4" && !roller)
      throw new Error("Fourth kick requires Blade Roller");
    if (action === "charged" && roller)
      throw new Error("Cannot charge in Blade Roller");
    if (skill && roller && s.start !== 1)
      throw new Error("Use End Blade Roller while already skating");
    const facts: Fact[] = [];
    const packets =
      roller && normal
        ? [
            talentHit(
              "Blade Roller " + action[1],
              "normal",
              "Geo",
              n["param" + (9 + Number(action[1]))],
              "def",
            ),
          ]
        : attacks.packets(action, n, facts);
    if (plunge)
      for (const hit of packets) {
        hit.stat = "def";
        if (roller) hit.element = "Geo";
      }
    const attack = roller && (normal || plunge);
    const trigger =
      kit.has(6) &&
      roller &&
      (attack || action === "move") &&
      !within(s.imperishable, 15);
    const paused =
      kit.has(6) && roller && (trigger || within(s.imperishable, 5));
    const a1 = kit.talent("passive1").unlocked;
    const gain = attack && timed && support && a1 && !within(s.gain, 0.1);
    let points = roller && timed ? s.points : 0;
    if (swap) points = 20;
    if (skill) {
      points += 45;
      packets.push(talentHit("Rush", "skill", "Geo", e.param1, "def"));
      facts.push({ label: "Skill cooldown", value: e.param6, unit: "s" });
    }
    if (gain) points += 35;
    const activate = (gain || skill) && points >= e.param5;
    if (activate || action === "end") points = 0;
    const a4 = kit.talent("passive2").unlocked;
    const echo = activate && a4 && !within(s.echo, 14);
    const def = s.def + (a4 && within(s.night, 15) ? s.baseDef * 0.2 : 0);
    if (burst) {
      packets.push(talentHit("Initial beat", "burst", "Geo", q.param1, "def"));
      if (!support)
        for (let i = 1; i <= 2; i++)
          packets.push(
            talentHit("Follow-up " + i, "burst", "Geo", q.param5, "def"),
          );
      facts.push(
        { label: "Burst cooldown", value: q.param6, unit: "s" },
        { label: "Energy cost", value: q.param7 },
      );
    }
    const healingTick = (age: number) => age >= 1.5 && age % 1.5 === 0;
    const heal =
      action === "tick" && support && healingTick(s.burst) && s.burst <= q.param4
        ? q.param2 * def + q.param3
        : 0;
    const party =
      action === "heal" && paused && healingTick(s.imperishable) ? 1.2 * def : 0;
    // The hit filling the gauge still uses pre-activation samples and DEF.
    const full = support && within(s.samples, e.param3);
    const elements = new Set<string>(full ? changed : []);
    if (changed.length < 3 && (full || roller || kit.has(2)))
      elements.add("Geo");
    if (kit.has(2)) {
      for (const [element, stat] of [
        ["Pyro", "ATK"],
        ["Hydro", "Max HP"],
        ["Cryo", "CRIT DMG"],
        ["Geo", "DMG"],
      ] as const)
        if (elements.has(element))
          facts.push({
            label: `C2 ${element} characters · ${stat} bonus before action`,
            value: mix[element] * 100,
            unit: "%",
          });
    }
    const resistant = kit.has(1) && elements.size > 0;
    const electro = kit.has(2) && activate && changed.includes("Electro");
    const quota = kit.has(4) && within(s.skill, 15) ? 6 - s.used : 0;
    facts.push(
      {
        label: "Active samples before action",
        value: [...elements].join(", ") || "None",
      },
      {
        label: "Interruption resistance before action",
        value: Number(resistant),
      },
      {
        label: "Incoming poise damage before action",
        value: resistant ? 50 : 100,
        unit: "%",
      },
      { label: "Full activation now", value: Number(activate) },
      { label: "Electro Energy restored", value: electro ? 25 : 0 },
      {
        label: "Electro Burst CD reduction",
        value: electro ? 6 : 0,
        unit: "s",
      },
      { label: "Nightsoul points after action", value: points },
      {
        label: "Blade Roller after action",
        value: Number(
          action !== "end" &&
            (skill || swap || roller) &&
            (!activate || paused),
        ),
      },
      {
        label: "Blessing time limit",
        value: swap
          ? 4 * (kit.has(1) ? 1.45 : 1)
          : skill
            ? (roller ? 13 : 9) * (kit.has(1) ? 1.45 : 1)
            : limit,
        unit: "s",
      },
      { label: "A4 equivalent Burst now", value: Number(echo) },
      {
        label: "Consumption during Blessing",
        value: paused ? 0 : kit.has(1) ? 70 : 100,
        unit: "%",
      },
      { label: "Phlogiston restored", value: swap ? 15 : 0 },
      { label: "Imperishable Night triggered", value: Number(trigger) },
      {
        label: "C4 remaining",
        value:
          skill && kit.has(4)
            ? 6
            : Math.max(
                0,
                quota -
                  packets.filter((p) =>
                    ["normal", "charged", "plunge"].includes(p.kind),
                  ).length *
                    s.targets,
              ),
      },
      { label: "Active healing", value: heal * (1 + s.healingBonus / 100) },
      {
        label: "Party healing per member",
        value: party * (1 + s.healingBonus / 100),
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff("combat2", {
          id: "samples",
          target: "team",
          when: (c) => elements.has(c.element),
          effect: () => ({ modifiers: { resReduction: e.param2 } }),
        }),
        kit.buff("passive1", {
          id: "echoes",
          target: "self",
          when: (c) =>
            roller && !support && ["normal", "plunge"].includes(c.kind),
          effect: () => ({ modifiers: { extraBonus: 0.3 } }),
        }),
        kit.buff("passive2", {
          id: "night",
          target: "self",
          when: () => within(s.night, 15),
          effect: () => ({ stats: { defPct: 0.2 } }),
        }),
        kit.buff(2, {
          id: "mix",
          target: "team",
          when: (c) => elements.has(c.actorElement ?? ""),
          effect: (c) => {
            switch (c.actorElement) {
              case "Geo":
                return { modifiers: { extraBonus: mix.Geo } };
              case "Cryo":
                return { stats: { critDamage: mix.Cryo } };
              case "Hydro":
                return { stats: { hpPct: mix.Hydro } };
              case "Pyro":
                return { stats: { atkPct: mix.Pyro } };
              default:
                return {};
            }
          },
        }),
        kit.buff(4, {
          id: "bloom",
          target: "team",
          when: (c) =>
            ["normal", "charged", "plunge"].includes(c.kind) &&
            (c.kindIndex ?? 0) * s.targets < quota,
          effect: () => ({ modifiers: { flatBonus: 0.65 * def } }),
        }),
        kit.buff(6, {
          id: "imperishable",
          target: "self",
          when: (c) => paused && ["normal", "plunge"].includes(c.kind),
          effect: () => ({ modifiers: { flatBonus: 3 * def } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
