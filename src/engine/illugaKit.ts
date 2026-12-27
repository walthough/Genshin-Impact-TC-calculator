import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = physicalAttacks([[1], [2], [3, 4], [5]], 8, [6]);
export default {
  stats: ["atk", "def", "em"],
  actions: {
    ...attacks.actions,
    tap: { label: "Aedon tap" },
    hold: { label: "Aedon hold" },
    burst: { label: "Shadowless Reflection" },
    geo: { label: "Ally Geo talent hit" },
    lunar: { label: "Ally direct Lunar-Crystallize talent hit" },
    construct: { label: "New Geo construct" },
    reaction: { label: "Illuga triggers Geo reaction" },
  },
  fields: {
    gleam: countField("Ascendant Gleam", 0, 1),
    team: {
      ...countField("Geo and Hydro characters including Illuga", 1, 4),
      min: 1,
    },
    particles: { ...countField("Geo particles rolled on Skill hit", 4, 5), min: 4 },
    song: ageField("Burst cast"),
    skill: ageField("Skill cast"),
    constructs: countField("Constructs credited (present on Burst cast)", 0, 3),
    spent: countField("Stacks already consumed", 0, 36),
    targets: { ...countField("Enemies hit", 1), min: 1 },
    off: countField("Selected attacker off field", 0, 1),
    refund: ageField("Previous C1 refund"),
    night: countField("Night outside excluded domains and Abyss", 0, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [],
      packets = attacks.packets(action, n, facts);
    const cast = action === "burst",
      skill = action === "tap" || action === "hold",
      ally = action === "geo" || action === "lunar";
    const quota = q.param5 + s.constructs * q.param6;
    if (!cast && s.spent > quota)
      throw RangeError("More stacks consumed than granted");
    const available = cast
      ? quota
      : within(s.song, q.param7)
        ? quota - s.spent
        : 0;
    const gained =
      available && action === "construct" && s.constructs < 3 ? q.param6 : 0;
    const tier = kit.talent("passive2").unlocked ? Math.min(3, s.team) : 0;
    const geo = s.em * (q.param3 + [0, 0.07, 0.14, 0.24][tier]),
      lunar = s.em * (q.param4 + [0, 0.48, 0.96, 1.6][tier]);
    const oath =
      kit.talent("passive1").unlocked &&
      (skill || cast || within(s.skill, 20) || within(s.song, 20));
    const rate = oath ? (kit.has(6) ? 0.1 : 0.05) : 0,
      damage = oath ? (kit.has(6) ? 0.3 : 0.1) : 0,
      em = oath && s.gleam ? (kit.has(6) ? 80 : 50) : 0;
    const hits = (ally || skill) && !s.off ? Math.min(available, s.targets) : 0;
    let left = available + gained - hits;
    const onField = ally ? !!s.off : !s.off;
    function bird(label: string, mastery: number, defense: number) {
      packets.push({
        ...talentHit(
          label,
          skill && packets.length === 0 ? "skill" : "burst",
          "Geo",
          mastery,
          "em",
        ),
        additionalScaling: [{ stat: "def" as const, coefficient: defense }],
      });
    }
    if (cast) bird("Shadowless Reflection", q.param1, q.param2);
    if (skill)
      action === "tap"
        ? bird("Tap", e.param1, e.param2)
        : bird("Hold", e.param3, e.param4);
    let enhancedBirds = 0;
    if (kit.has(2)) {
      let used = s.spent + hits;
      for (
        let next = (Math.floor(s.spent / 7) + 1) * 7;
        next <= used;
        next += 7
      ) {
        bird("C2 Aedon " + next, 4, 2);
        if (onField && left > 0) {
          enhancedBirds++;
          left--;
          used++;
        }
      }
    }
    facts.push(
      { label: "Geo particles", value: skill ? s.particles : 0 },
      { label: "Stacks remaining", value: left },
      { label: "Targets enhanced", value: hits },
      {
        label: "Flat bonus per enhanced target",
        value: hits ? (action === "lunar" ? lunar : geo) : 0,
      },
      { label: "Next Geo bonus", value: left ? geo : 0 },
      { label: "Next direct Lunar-Crystallize bonus", value: left ? lunar : 0 },
      { label: "Active DEF after action", value: left && kit.has(4) ? 200 : 0 },
      { label: "Ally Geo CRIT Rate", value: 100 * rate, unit: "%" },
      { label: "Ally Geo CRIT DMG", value: 100 * damage, unit: "%" },
      { label: "Ally EM", value: em },
      {
        label: "Energy restored",
        value:
          action === "reaction" &&
          kit.has(1) &&
          onField &&
          !within(s.refund, 15)
            ? 12
            : 0,
      },
      { label: "Moonsign levels added", value: 1 },
      { label: "Swift Stride movement speed", value: 10 * s.night, unit: "%" },
    );
    return {
      facts,
      packets,
      onField,
      buffs: [
        kit.buff("passive1", {
          id: "oath",
          target: "allies",
          element: "Geo",
          effect: () => ({ stats: { critRate: rate, critDamage: damage } }),
        }),
        kit.buff("passive1", {
          id: "gleam",
          target: "allies",
          effect: () => ({ stats: { em } }),
        }),
        kit.buff(4, {
          id: "defense",
          target: "active",
          when: ({ actor, kind, kindIndex = 0 }) =>
            actor !== "illuga"
              ? !!available
              : kind === "burst"
                ? !cast && kindIndex < enhancedBirds
                : !!available,
          effect: () => ({ stats: { def: 200 } }),
        }),
        kit.buff("combat3", {
          id: "song",
          target: "active",
          element: "Geo",
          when: ({ actor, kind, kindIndex = 0 }) =>
            actor === "illuga"
              ? kind === "skill"
                ? hits > 0
                : kind === "burst" && kindIndex < enhancedBirds
              : !!available &&
                ["normal", "charged", "plunge", "skill", "burst"].includes(
                  kind,
                ),
          effect: () => ({ modifiers: { flatBonus: geo } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
