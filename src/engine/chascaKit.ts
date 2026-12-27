import {
  absorbableElements,
  ageField,
  aimedArrow,
  aimedFlight,
  countField,
  elementField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Element,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks([[1], [2], [3, 3], [4, 4, 4]], 7);
export default {
  stats: ["atk"],
  actions: {
    ...attacks.actions,
    aim: { label: "Aimed shot" },
    charged: { label: "Wind arrow" },
    skill: { label: "Mount Soulsniper" },
    tap: { label: "Multitarget Fire tap" },
    hold: { label: "Multitarget Fire volley" },
    night: { label: "Party Nightsoul Burst" },
    burst: { label: "Soul Reaper’s Fatal Round" },
    exit: { label: "Dismount" },
  },
  fields: {
    flight: aimedFlight,
    weakPoint: countField("Arrow weak point", 0, 1),
    points: countField("Remaining mounted points after drain", 80, 80),
    first: elementField("Eligible ally fired first"),
    second: elementField("Second ally"),
    third: elementField("Third ally"),
    loaded: countField("Shells loaded", 6, 6),
    success: countField("Non-guaranteed conversion succeeded", 1, 1),
    roll2: countField("Shell 2 ally index (zero-based)", 0, 2),
    roll3: countField("Shell 3 or passive ally index (zero-based)", 0, 2),
    ...Object.fromEntries(
      Array.from({ length: 6 }, (_, i) => [
        "soul" + (i + 1),
        {
          label: "Soulseeker " + (i + 1) + " (−1 default, 0 Anemo, 1–3 ally)",
          initial: -1,
          min: -1,
          max: 3,
          step: 1,
        },
      ]),
    ),
    landed: countField("First Soulseekers hitting the target", 6, 6),
    fatal: ageField("Last Fatal Rounds grant"),
    spent: countField("Grant already spent", 0, 1),
    active: countField("Active during Nightsoul Burst", 1, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(action, n, "Physical"),
      facts: Fact[] = [];
    const team = [s.first, s.second, s.third]
      .filter(Boolean)
      .map((i) => absorbableElements[i - 1]);
    const types = new Set(team).size,
      a1 = kit.talent("passive1").unlocked;
    const chance =
      a1 && types
        ? [0, 33.3, 66.7, 100][Math.min(3, types + Number(kit.has(1)))]
        : 0;
    const converted = chance === 100 || (chance > 0 && !!s.success);
    const stacks = a1 ? Math.min(3, types + Number(kit.has(2))) : 0;
    const hold = action === "hold" && s.points > 0,
      burst = action === "burst";
    const ready = kit.has(6) && a1 && within(s.fatal, 3) && !s.spent;
    const size = ready ? 6 : s.loaded;
    const shells = new Set<number>(),
      shining = new Set<number>();
    function pick(index: number): Element {
      if (!team.length) return "Anemo";
      if (!team[index]) throw RangeError("Choose an eligible ally index");
      return team[index];
    }
    if (action === "aim" || action === "charged")
      packets.push(
        aimedArrow(
          s,
          "Aimed shot",
          action === "aim" ? "Physical" : "Anemo",
          action === "aim" ? n.param5 : n.param6,
        ),
      );
    if (action === "skill") {
      packets.push(talentHit("Resonance", "skill", "Anemo", e.param1));
      facts.push({ label: "Skill cooldown", value: e.param6, unit: "s" });
    }
    if (action === "tap" && s.points)
      packets.push(talentHit("Tap", "normal", "Anemo", e.param2));
    if (hold) {
      for (let i = size; i > 0; i--) {
        const element: Element =
          i >= 4
            ? (team[6 - i] ?? "Anemo")
            : converted && i === 3
              ? pick(s.roll3)
              : converted && i === 2 && kit.has(1)
                ? pick(s.roll2)
                : "Anemo";
        const shine = element !== "Anemo";
        shells.add(packets.length);
        if (shine) shining.add(packets.length);
        packets.push(
          talentHit(
            "Shell " + i,
            "charged",
            element,
            shine ? e.param4 : e.param3,
          ),
        );
        if (shine && shining.size === 1 && kit.has(2))
          packets.push(talentHit("C2 explosion", "charged", element, 4));
      }
      facts.push(
        { label: "Conversion chance", value: chance, unit: "%" },
        { label: "Radiant Shadow stacks", value: stacks },
        {
          label: "Charge",
          value: ready ? "Instant" : kit.has(6) ? "Accelerated" : "Standard",
        },
        {
          label: "Fatal Rounds granted",
          value:
            kit.has(6) && converted && size >= 2 && !within(s.fatal, 3) ? 3 : 0,
          unit: "s",
        },
      );
    }
    if (action === "night" && kit.talent("passive2").unlocked)
      packets.push(
        talentHit(
          "Burning Shadowhunt",
          "charged",
          pick(s.roll3),
          1.5 * (types ? e.param4 : e.param3),
        ),
      );
    if (burst) {
      packets.push(talentHit("Galesplitting", "burst", "Anemo", q.param1));
      let radiant = 0, landedRadiant = 0;
      for (let i = 0; i < 6; i++) {
        const choice = s["soul" + (i + 1)];
        const element = choice < 0
          ? team.at(Math.floor(i / 2)) ?? "Anemo"
          : choice === 0 ? "Anemo" : team[choice - 1];
        if (!element) throw RangeError("Choose a present Soulseeker ally");
        if (element !== "Anemo") radiant++;
        if (i >= s.landed) continue;
        if (element !== "Anemo") landedRadiant++;
        packets.push(
          talentHit(
            "Soulseeker " + (i + 1),
            "burst",
            element,
            element === "Anemo" ? q.param2 : q.param3,
          ),
        );
        if (element !== "Anemo" && landedRadiant === 1 && kit.has(4))
          packets.push(talentHit("C4 explosion", "charged", element, 4));
      }
      if (radiant !== 2 * team.length)
        throw RangeError("Expected two Radiant shells per eligible teammate");
      facts.push(
        { label: "Energy restored", value: kit.has(4) ? 1.5 * landedRadiant : 0 },
        { label: "Energy cost", value: q.param5 },
        { label: "Burst cooldown", value: q.param4, unit: "s" },
      );
    }
    facts.push({
      label: "Mounted points",
      value:
        action === "skill"
          ? e.param5
          : ["exit", "low", "high"].includes(action)
            ? 0
            : s.points,
    });
    return {
      packets,
      facts,
      onField: action !== "night" || !!s.active,
      buffs: [
        kit.buff("passive1", {
          id: "radiant",
          target: "self",
          kind: "charged",
          when: ({ kindIndex }) => shining.has(kindIndex!),
          effect: () => ({
            modifiers: { extraBonus: [0, 0.15, 0.35, 0.65][stacks] },
          }),
        }),
        kit.buff(6, {
          id: "fatal",
          target: "self",
          kind: "charged",
          when: ({ kindIndex }) => ready && shells.has(kindIndex!),
          effect: () => ({ stats: { critDamage: 1.2 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
