import { mavuikaParty, transmissionReady, travelFields, travelCost } from "./nightsoulTravel";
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
  stats: ["atk", "hp"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Start surfing" },
    move: { label: "Surf movement" },
    end: { label: "Stop surfing" },
    transfer: { label: "Nightsoul Transmission" },
    contact: { label: "Contact with prey" },
    bite: { label: "Bite and missiles" },
    pickup: { label: "Collect available Puffer" },
    night: { label: "Party Nightsoul Burst" },
    burst: { label: "Super Shark Missile" },
  },
  fields: {
    ...travelFields,
    points: { label: "Remaining Nightsoul", initial: 0, min: 0, max: 60 },
    combat: countField("In combat", 1, 1),
    liquid: countField(
      "Water or liquid Phlogiston (1 outside Natlan, 2 inside)",
      0,
      2,
    ),
    combined: {
      label: "Observed combined C1 + liquid discount (%)",
      initial: -1,
      min: -1,
      max: 100,
    },
    fuel: countField("Using Phlogiston", 0, 1),
    mavuikaParty,
    transferAge: ageField("Prior transmission"),
    momentum: countField("Wave Momentum", 0, 3),
    contactAge: ageField("Last stack from same target"),
    biteAge: ageField("Previous bite"),
    marked: countField("Primary target marked", 1, 1),
    others: countField("Other marks in range"),
    prior: countField("Prior Surging Bites this ride"),
    picked: countField("Collected Puffers", 0, 2),
    secondPickup: ageField("Second pickup this ride"),
    credited: countField("C2 points already processed", 0, 12),
    released: countField("C2 points observed so far before 2s", 0, 12),
    one: ageField("First Exploit"),
    two: ageField("Second Exploit"),
    three: ageField("Third Exploit"),
  },
  evaluate(kit, a, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const terrain = [0, 35, 75][s.liquid];
    const c1 = kit.has(1) && !s.combat;
    if (s.travel && terrain && c1 && s.combined < 0)
      throw new RangeError("Enter the observed combined travel discount");
    if (s.fuel && s.liquid === 1)
      throw new RangeError("Phlogiston requires Natlan");
    const start = a === "skill" || (a === "transfer" && transmissionReady(s.transferAge, s.mavuikaParty)),
      end = a === "end";
    const created =
        kit.talent("passive1").unlocked && (s.points || s.fuel) ? Math.min(2, s.prior) : 0;
    const recovery = kit.has(2) && created === 2 && !start && !end;
    const pending = recovery && s.picked === 2 && s.secondPickup >= 0;
    const released = s.secondPickup >= 2 ? 12 : s.released;
    if (pending && released < s.credited)
      throw new RangeError("Observed C2 points cannot decrease");
    const grant = pending ? released - s.credited : 0;
    const travel = travelCost(
      { ...s, points: Math.min(e.param5, s.points + grant) },
      c1 ? (terrain ? s.combined : 30) : terrain,
    );
    const ride = !!(travel.points || s.fuel),
      pick = ride && created > s.picked && a === "pickup",
      contact = ride && a === "contact" && !within(s.contactAge, 0.7);
    const bite = ride && a === "bite" && !within(s.biteAge, e.param4),
      surge = bite && s.momentum === 3,
      bonus = surge && kit.has(1) && (!s.prior || kit.has(6));
    const stacks = kit.talent("passive2").unlocked
      ? Math.min(
          3,
          [s.one, s.two, s.three].filter((x) => within(x, 20)).length +
            Number(a === "night"),
        )
      : 0;
    const packets = ride ? [] : attacks.packets(a, n, "Hydro"),
      facts: Fact[] = travel.facts;
    if (!ride && a === "charged") {
      packets.push(talentHit("Charged", "charged", "Hydro", n.param4));
      facts.push({ label: "Stamina", value: n.param5 });
    }
    const missiles = bite && s.marked ? Math.min(s.others, 5) : 0;
    if (bite) {
      const scale =
        (e.param1 +
          e.param2 * s.momentum +
          (surge ? e.param3 : 0) +
          (bonus ? 0.66 : 0)) *
        [1, 0.86, 0.72][Math.min(2, missiles)];
      for (let i = 0; i <= missiles; i++)
        packets.push(
          talentHit(
            i ? "Shark Missile " + i : surge ? "Surging Bite" : "Bite",
            "normal",
            "Hydro",
            scale,
            "hp",
          ),
        );
    }
    if (a === "burst")
      packets.push(
        talentHit(
          "Super Shark Missile",
          "burst",
          "Hydro",
          q.param1 + 0.15 * stacks,
          "hp",
        ),
      );
    facts.push(
      {
        label: "Nightsoul",
        value: end
          ? 0
          : start
            ? a === "skill"
              ? 60
              : 40
            : Math.min(e.param5, travel.points + (pick ? 20 : 0)),
      },
      {
        label: "Momentum",
        value: start
          ? kit.has(2)
            ? 2
            : 0
          : end || !ride || surge
            ? 0
            : Math.min(3, s.momentum + Number(contact || (pick && kit.has(2)))),
      },
      { label: "Marks cleared", value: bite && s.marked ? 1 + missiles : 0 },
      {
        label: "Puffer generated",
        value: Number(surge && kit.talent("passive1").unlocked && created < 2),
      },
      {
        label: "C2 points pending",
        value: pending && ride
          ? 12 - released
          : recovery && pick && s.picked === 1
            ? 12
            : 0,
      },
      {
        label: "C2 points processed this step",
        value: grant,
      },
      {
        label: "Extra points over 2s",
        value: pick && kit.has(2) && s.picked === 1 ? 12 : 0,
      },
      { label: "Energy restored", value: pick && kit.has(4) ? 8 : 0 },
      { label: "Exploits", value: a === "burst" ? 0 : stacks },
      { label: "Skill cooldown", value: e.param6, unit: "s" },
      { label: "Burst cooldown", value: q.param2, unit: "s" },
      { label: "Energy cost", value: q.param3 },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff(4, {
          id: "boom",
          target: "self",
          kind: "burst",
          effect: () => ({ modifiers: { extraBonus: 0.75 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
