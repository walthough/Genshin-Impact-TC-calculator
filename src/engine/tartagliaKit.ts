import {
  ageField,
  aimedArrow,
  aimedFlight,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const bow = standardAttacks(6, 11);
const blades = standardAttacks([[2], [3], [4], [5], [6], [7, 8]], 11);
export default {
  stats: ["atk"],
  actions: {
    ...bow.actions,
    aim: { label: "Aimed shot" },
    charged: { label: "Fully charged arrow or melee cross slash" },
    enter: { label: "Enter melee" },
    exit: { label: "End melee" },
    burst: { label: "Havoc: Obliteration" },
    defeat: { label: "Defeated target" },
    tick: { label: "C4 interval check" },
  },
  fields: {
    flight: aimedFlight,
    weakPoint: countField("Arrow weak point", 0, 1),
    stance: ageField("Melee stance"),
    mark: ageField("Riptide on primary target"),
    crit: countField("Melee attack scored a CRIT", 0, 1),
    flash: ageField("Regular Flash"),
    slash: ageField("Regular Slash"),
    particle: ageField("Last Riptide particle"),
    cycle: ageField("C4 clock start or previous tick"),
    reset: countField("Melee Burst used this stance", 0, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const melee = within(s.stance, e.param13);
    const duration = n.param14 + (kit.talent("passive1").unlocked ? 8 : 0),
      marked = within(s.mark, duration);
    const burst = action === "burst",
      exit = action === "exit",
      death = action === "defeat",
      charged = action === "charged";
    if (melee && ["aim", "collision", "low", "high", "enter"].includes(action))
      throw new RangeError("Return to bow stance first");
    if (exit && s.stance < 0)
      throw new RangeError("Enter melee before ending it");
    const packets = melee
      ? blades.packets(action, e, "Hydro")
      : bow.packets(action, n, "Physical");
    const facts: Fact[] = [
      { label: "Party Normal Attack level bonus", value: 1 },
    ];
    const attack = melee && (charged || packets.length > 0);
    const applied = attack && !!s.crit && kit.talent("passive2").unlocked;
    const periodic =
      action === "tick" &&
      kit.has(4) &&
      marked &&
      (s.cycle < 0 ? s.mark : s.cycle) >= 4;
    const slash =
      melee &&
      (periodic || (attack && (marked || applied) && !within(s.slash, 1.5)));
    const flash =
      !melee && (periodic || (charged && marked && !within(s.flash, 0.7)));
    if (action === "enter")
      packets.push(talentHit("Stance change", "skill", "Hydro", e.param1));
    if (exit) {
      const automatic = s.stance >= e.param13;
      const cd = automatic
        ? e.param16
        : Math.min(e.param15, e.param14 + Math.floor(s.stance));
      facts.push({
        label: "Skill cooldown",
        value: kit.has(6) && s.reset ? 0 : cd * (kit.has(1) ? 0.8 : 1),
        unit: "s",
      });
    }
    if (charged && melee) {
      packets.push(
        talentHit("Cross slash 1", "charged", "Hydro", e.param9),
        talentHit("Cross slash 2", "charged", "Hydro", e.param10),
      );
      facts.push({ label: "Stamina cost", value: e.param12 });
    } else if (action === "aim" || charged)
      packets.push(
        aimedArrow(
          s,
          "Arrow",
          charged ? "Hydro" : "Physical",
          charged ? n.param8 : n.param7,
        ),
      );
    if (flash)
      for (let i = 1; i <= 3; i++)
        packets.push(
          talentHit("Riptide Flash " + i, "normal", "Hydro", n.param9),
        );
    if (slash)
      packets.push(
        talentHit(
          "Riptide Slash",
          periodic ? "normal" : "skill",
          "Hydro",
          e.param11,
        ),
      );
    if (death && marked)
      packets.push(talentHit("Riptide Burst", "normal", "Hydro", n.param10));
    if (burst) {
      packets.push(
        talentHit(
          melee ? "Light of Obliteration" : "Flash of Havoc",
          "burst",
          "Hydro",
          melee ? q.param1 : q.param3,
        ),
      );
      if (melee && marked)
        packets.push(talentHit("Riptide Blast", "burst", "Hydro", q.param2));
      facts.push(
        { label: "Burst cooldown", value: q.param5, unit: "s" },
        { label: "Energy cost", value: q.param6 },
      );
    }
    const refresh = applied || (!melee && (burst || charged));
    facts.push(
      {
        label: "Primary Riptide remaining",
        value:
          death || (burst && melee)
            ? 0
            : refresh
              ? duration
              : marked
                ? duration - s.mark
                : 0,
        unit: "s",
      },
      {
        label: "Riptide on nearby targets hit",
        value: death && marked ? duration : 0,
        unit: "s",
      },
      {
        label: "Energy restored",
        value:
          death && marked && kit.has(2) ? 4 : burst && !melee ? q.param4 : 0,
      },
      {
        label: "Hydro particles",
        value: (flash || slash) && !within(s.particle, 3) ? 1 : 0,
      },
      {
        label: "Reset pending on exit",
        value:
          kit.has(6) && melee && !exit && (burst || s.reset) ? "Yes" : "No",
      },
    );
    return { packets, facts };
  },
} satisfies CombatAdapter;
