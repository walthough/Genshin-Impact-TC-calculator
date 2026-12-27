import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
import { radiance, radianceFields } from "./cryoRadiance";
const attacks = physicalAttacks([[1], [2], [3, 4], [5], [6]], 9, [7]);
export default {
  stats: ["atk", "baseAtk", "em"],
  actions: {
    ...attacks.actions,
    skill: { label: "Summon Dance Double" },
    burst: { label: "Bluebird Finale" },
    plume: { label: "Plume" },
    wing: { label: "Wing" },
    coda: { label: "Coda duet through finale" },
    join: { label: "Party Stellar hit (C4)" },
  },
  fields: {
    ...radianceFields,
    summon: ageField("Latest Double summon"),
    dream: ageField("Burst"),
    away: countField("Completed off-field seconds this summon"),
    off: countField("Off-field during Double or C4", 0, 1),
    near: countField("Target near Double", 1, 1),
    last: ageField("Last Coda cast"),
    ticks: countField("Connected duet ticks", 1, 100),
    coord: ageField("Last C4"),
  },
  evaluate(kit, a, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [],
      packets = attacks.packets(a, n, facts);
    const summon = a === "skill" || a === "burst",
      live = summon || within(s.summon, e.param11);
    const cap =
      live && kit.talent("passive1").unlocked ? (kit.has(1) ? 6 : 4) : 0;
    const transferred = summon
      ? 0
      : Math.min(
          cap,
          Math.min(s.away, Math.floor(Math.max(0, s.summon))) *
            (kit.has(1) ? 2 : 1),
        );
    const stacks = cap - (kit.has(6) ? 0 : transferred),
      pct = kit.has(2) ? 0.07 * stacks : 0,
      atk = s.atk + pct * s.baseAtk;
    const dream = a === "burst" || within(s.dream, q.param4) ? q.param3 : 0;
    const extra = kit.talent("passive2").unlocked
      ? Math.min(0.3, Math.max(0, atk - 1000) * 0.00015)
      : 0;
    const r = radiance(
      s,
      atk,
      dream + 0.15 * stacks,
      kit.has(6) ? 0.2 + (stacks ? 0.25 : 0) : 0,
    );
    const shred = kit.has(2) && r.active && live && s.near ? 0.2 : 0;
    const enhanced =
      live &&
      !summon &&
      s.last >= 0 &&
      s.last <= s.summon &&
      s.summon - s.last < 6;
    const ready = within(s.summon, 6) && !within(s.last, e.param13);
    if (a === "skill")
      packets.push(talentHit("Adagio", "skill", "Cryo", e.param1));
    if (a === "burst") {
      for (let i = 1; i <= 3; i++)
        packets.push(talentHit("Slash " + i, "burst", "Cryo", q.param1));
      packets.push(talentHit("Final slash", "burst", "Cryo", q.param2));
    }
    if (live && (a === "plume" || a === "wing")) {
      const wing = a === "wing";
      packets.push(
        talentHit(
          wing ? "Wing" : "Plume",
          "skill",
          "Cryo",
          wing ? e.param8 : e.param5,
        ),
      );
      if (enhanced && r.active)
        packets.push(
          r.hit(
            "Stellar dance",
            wing ? e.param9 : e.param6,
            wing ? e.param10 : e.param7,
          ),
        );
    }
    if (a === "coda" && ready) {
      for (let i = 1; i <= s.ticks; i++)
        packets.push(talentHit("Duet " + i, "skill", "Cryo", e.param2));
      packets.push(r.hit("Finale", e.param3, e.param4));
      if (kit.has(1)) packets.push(r.hit("Encore", 3, 4.5));
    }
    if (a === "join" && kit.has(4) && !within(s.coord, 3.5))
      packets.push(r.hit("Coordinated dance", 0.66, 0.99));
    for (const p of packets) if (p.direct) p.coefficient *= 1 + extra;
    return {
      packets,
      onField: !s.off || !["plume", "wing", "join"].includes(a),
      facts: [
        ...facts,
        ...r.facts,
        {
          label: "Double remaining",
          value: summon ? e.param11 : live ? e.param11 - s.summon : 0,
          unit: "s",
        },
        { label: "Splendor", value: stacks },
        { label: "Party Splendor", value: transferred },
        {
          label: "Ally ATK bonus",
          value: kit.has(2) ? 7 * transferred : 0,
          unit: "%",
        },
        {
          label: "Ally Stellar bonus",
          value: 15 * transferred + (kit.has(4) ? 50 * dream : 0),
          unit: "%",
        },
        {
          label: "Ally elevation",
          value: kit.has(6) && transferred ? 25 : 0,
          unit: "%",
        },
        {
          label: r.swirl
            ? "Cryo and Anemo RES reduction"
            : "Cryo and Electro RES reduction",
          value: 100 * shred,
          unit: "%",
        },
        {
          label: "Coda window remaining after cooldown",
          value: Math.max(
            0,
            (summon ? 6 : live ? 6 - s.summon : 0) -
              (a === "coda" && ready
                ? e.param13
                : within(s.last, e.param13)
                  ? e.param13 - s.last
                  : 0),
          ),
          unit: "s",
        },
        { label: "Coda cooldown", value: e.param13, unit: "s" },
        { label: "Skill cooldown", value: e.param12, unit: "s" },
        { label: "Burst cooldown", value: q.param6, unit: "s" },
        { label: "Energy cost", value: q.param7 },
      ],
      buffs: [
        kit.buff(2, {
          id: "splendor",
          target: "self",
          effect: ({ element }) => ({
            stats: { atkPct: pct },
            modifiers: { resReduction: element === "Cryo" ? shred : 0 },
          }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
