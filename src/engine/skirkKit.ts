import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const plain = physicalAttacks([[1], [2], [3, 4], [5], [6]], 9, [7, 7]);
const flash = physicalAttacks([[1], [2], [3, 4], [5, 6], [7]], 10, [8, 8, 8]);
export default {
  stats: ["atk", "baseAtk"],
  actions: {
    ...plain.actions,
    skill: { label: "Warp (tap)" },
    hold: { label: "Warp (hold)" },
    burst: { label: "Ruin / Extinction" },
    reaction: { label: "Eligible party Cryo reaction" },
    damage: { label: "Take damage" },
  },
  fields: {
    team: countField("Only Hydro and Cryo, both present", 0, 1),
    points: countField("Current Subtlety after drain", 0, 100),
    mode: ageField("Time since tap Flash began"),
    exited: countField("Exited Flash early (1 yes)", 0, 1),
    rifts: countField("Additional live Rifts without ages", 0, 3),
    rift1: ageField("Nearby Rift 1"),
    rift2: ageField("Nearby Rift 2"),
    rift3: ageField("Nearby Rift 3"),
    last: ageField("Last Rift created"),
    first: ageField("First eligible ally hit"),
    second: ageField("Second eligible ally hit"),
    third: ageField("Third eligible ally hit"),
    ext: ageField("Extinction this mode"),
    absorbed: countField("Rifts absorbed at Extinction", 0, 3),
    used: countField("Wither triggers spent", 0, 10),
    prior: ageField("Last Wither trigger"),
    gap: { label: "Split normal hit spacing (s)", initial: 0, min: 0 },
    one: ageField("First unspent Sever"),
    two: ageField("Second unspent Sever"),
    three: ageField("Third unspent Sever"),
  },
  evaluate(k, a, s) {
    const n = k.talent("combat1").parameters,
      e = s.team
        ? k.boostedParameters("combat2")
        : k.talent("combat2").parameters,
      q = k.talent("combat3").parameters;
    // Hold retains Subtlety. Only a previous tap stance clears it on exit.
    const points = s.mode >= e.param13 || s.exited ? 0 : s.points;
    const live = within(s.mode, e.param13) && points > 0,
      ruin = a === "burst" && !live && points >= 50,
      ext = a === "burst" && live,
      cast = a === "skill" || a === "hold";
    const facts: Fact[] = [],
      packets = (live ? flash : plain).packets(a, live ? e : n, facts);
    const a1 = k.talent("passive1").unlocked,
      stacks = k.talent("passive2").unlocked
        ? [s.first, s.second, s.third].filter((x) => within(x, 20)).length
        : 0;
    const ages = [s.rift1, s.rift2, s.rift3].filter((age) => within(age, 18));
    const nearby = ages.length + s.rifts;
    if (nearby > 3) throw new RangeError("At most three live Void Rifts");
    const take =
      a1 && (a === "hold" || ext || (live && a === "charged")) ? nearby : 0;
    const create =
      a1 &&
      a === "reaction" &&
      !within(s.last, 2.5) &&
      !ages.some((age) => age < 2.5);
    const sever =
      k.has(6) && a1
        ? [s.one, s.two, s.three].filter((x) => within(x, 15)).length
        : 0;
    const counter = live && a === "damage" && sever > 0,
      combo = live && (a === "n3" || a === "n5") && sever > 0;
    const wither = live && within(s.ext, 12.5) && s.ext <= s.mode;
    const atk =
      (k.has(4) ? [0, 0.1, 0.2, 0.4][stacks] : 0) +
      (k.has(2) && (wither || ext) ? 0.7 : 0);
    const triggers = new Set<number>();
    let elapsed = s.prior;
    for (const [i, p] of packets.entries()) {
      if (!live) continue;
      p.element = "Cryo";
      if (p.kind === "normal") {
        p.coefficient *= [1, 1.1, 1.2, 1.7][stacks];
        if (i && elapsed >= 0) elapsed += s.gap;
        if (wither && s.used + triggers.size < 10 && !within(elapsed, 0.1)) {
          triggers.add(i);
          elapsed = 0;
        }
      }
    }
    if (ruin) {
      const extra = Math.min(points - 50, k.has(2) ? 22 : 12) * q.param3;
      for (let i = 1; i <= 6; i++)
        packets.push(
          talentHit(
            "Ruin " + i,
            "burst",
            "Cryo",
            ((i === 6 ? q.param2 : q.param1) + extra) *
              [1, 1.05, 1.15, 1.6][stacks],
          ),
        );
      for (let i = 0; i < sever; i++)
        packets.push(talentHit("Sever " + (i + 1), "burst", "Cryo", 7.5));
    }
    if (k.has(1))
      for (let i = 0; i < take; i++)
        packets.push(
          talentHit("Crystal blade " + (i + 1), "charged", "Cryo", 5),
        );
    if (combo || counter)
      for (let i = 1; i <= 3; i++)
        packets.push(
          talentHit("Sever " + i, counter ? "charged" : "normal", "Cryo", 1.8),
        );
    facts.push(
      { label: "Party Skill levels added", value: s.team },
      { label: "Death’s Crossing", value: stacks },
      {
        label: "Subtlety left",
        value: ruin
          ? 0
          : Math.min(
              e.param14,
              points + (cast ? (k.has(2) ? 55 : 45) : 0) + 8 * take,
            ),
      },
      {
        label: "Rifts absorbed",
        value: take,
      },
      {
        label: "Rifts left",
        value: Math.min(3, nearby + Number(create) - take),
      },
      {
        label: "Sever left",
        value: ruin
          ? 0
          : Math.min(
              3,
              sever + (k.has(6) ? take : 0) - Number(combo || counter),
            ),
      },
      { label: "Damage reduction", value: counter ? 80 : 0, unit: "%" },
      {
        label: "Wither remaining",
        value: ext ? 10 : wither ? 10 - s.used - triggers.size : 0,
      },
      { label: "Skill cooldown after exit", value: e.param15, unit: "s" },
      { label: "Ruin cooldown", value: q.param8, unit: "s" },
    );
    return {
      packets,
      facts,
      buffs: [
        k.buff(2, {
          id: "crossing",
          target: "self",
          effect: () => ({ stats: { atkPct: atk } }),
        }),
        k.buff("combat3", {
          id: "wither",
          target: "self",
          kind: "normal",
          effect: ({ kindIndex }) => ({
            modifiers: {
              extraBonus: triggers.has(kindIndex ?? 0)
                ? q["param" + (4 + (a1 ? s.absorbed : 0))]
                : 0,
            },
          }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
