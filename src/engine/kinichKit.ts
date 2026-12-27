import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
import { mavuikaParty, transmissionReady } from "./nightsoulTravel";
const attacks = physicalAttacks(3, 6, [4, 4, 4]);
export default {
  stats: ["atk"],
  actions: {
    ...attacks.actions,
    swing: { label: "Untargeted swing" },
    transfer: { label: "Eligible Nightsoul Transmission" },
    air: { label: "Mid-air normal after swing" },
    skill: { label: "Grapple" },
    tick: { label: "One second of Blessing" },
    blind: { label: "Enter unused Blind Spot" },
    loop: { label: "Loop Shots" },
    reaction: { label: "Burning or Burgeon damage" },
    cannon: { label: "Scalespiker Cannon" },
    burst: { label: "Summon Ajaw" },
    breath: { label: "Dragon Breath" },
  },
  fields: {
    mavuikaParty,
    transmission: ageField("Prior party Transmission"),
    sigil: countField("Facing an available Coilgrass Sigil", 0, 1),
    combat: countField("In combat near an opponent", 1, 1),
    miss: countField("Cannon misses", 0, 1),
    skillAge: ageField("Grapple"),
    points: countField("Current Nightsoul points", 0, 20),
    extended: countField("Burst already extended Blessing", 0, 1),
    marked: countField("Desolation on this target this Blessing", 0, 1),
    restore: ageField("Last Desolation recovery"),
    refund: ageField("Last C4 recovery"),
    latest: ageField("Latest unspent Nightsoul Burst"),
    previous: ageField("Earlier unspent Nightsoul Burst"),
    fired: countField("Cannons already fired this Blessing"),
    shred: ageField("Previous Skill hit on target"),
    bounce: countField("C6 bounce connects", 0, 1),
    otherShred: ageField("Previous Skill hit on bounce target"),
    burstAge: ageField("Ajaw cast"),
    active: countField("Kinich active for Dragon Breath", 0, 1),
    landing: ageField("Landing from swing"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [],
      packets = attacks.packets(action, n, facts);
    const transfer = action === "transfer" && transmissionReady(s.transmission, s.mavuikaParty);
    if (action === "transfer")
      facts.push({
        label: "Transmission",
        value: !transfer
          ? "On cooldown"
          : s.sigil
            ? "Coilgrass Sigil"
            : s.combat
              ? "Grapple"
              : "Swing",
      });
    const start = action === "skill" || (transfer && !s.sigil && !!s.combat),
      age = start ? 0 : s.skillAge,
      burst = action === "burst";
    const blessing = within(age, 10 + (!start && s.extended ? 1.7 : 0));
    const duration =
      10 + (!start && (s.extended || (burst && blessing)) ? 1.7 : 0);
    const loop = blessing && action === "loop",
      fired = blessing && action === "cannon" && s.points === e.param4,
      cannon = fired && !s.miss,
      first = fired && !s.fired;
    const desolate =
      blessing &&
      kit.talent("passive1").unlocked &&
      (loop || cannon || (!start && s.marked));
    const gain = !blessing
      ? 0
      : action === "tick"
        ? 2
        : action === "blind"
          ? 4
          : loop
            ? 3
            : action === "reaction" && desolate && !within(s.restore, 0.8)
              ? 7
              : 0;
    const stacks = kit.talent("passive2").unlocked
      ? [s.latest, s.previous].filter((t) => within(t, 15)).length
      : 0;
    if (action === "air")
      packets.push(talentHit("Mid-air normal", "normal", "Physical", n.param9));
    if (loop)
      for (const i of [1, 2])
        packets.push(talentHit("Loop Shot " + i, "skill", "Dendro", e.param1));
    if (cannon) {
      packets.push(
        talentHit(
          "Scalespiker Cannon",
          "skill",
          "Dendro",
          e.param2 + 3.2 * stacks,
        ),
      );
      if (kit.has(6) && s.bounce)
        packets.push(talentHit("Bounce", "skill", "Dendro", 7 + 3.2 * stacks));
    }
    if (burst) packets.push(talentHit("Ajaw", "burst", "Dendro", q.param1));
    if (action === "breath" && within(s.burstAge, q.param3))
      packets.push(talentHit("Dragon Breath", "burst", "Dendro", q.param2));
    facts.push(
      {
        label: "Blessing remaining",
        value: blessing ? duration - age : 0,
        unit: "s",
      },
      {
        label: "Nightsoul after action",
        value:
          start || !blessing || fired ? 0 : Math.min(e.param4, s.points + gain),
      },
      { label: "Desolation active", value: Number(desolate) },
      { label: "Hunter stacks consumed", value: fired ? stacks : 0 },
      { label: "Dendro particles", value: first && cannon ? 5 : 0 },
      { label: "Expanded Cannon area", value: Number(first && kit.has(2)) },
      {
        label: "Dendro RES reduction after hit",
        value: kit.has(2) && (loop || cannon || within(s.shred, 6)) ? 30 : 0,
        unit: "%",
      },
      {
        label: "C4 Energy",
        value: kit.has(4) && (loop || fired) && !within(s.refund, 2.8) ? 5 : 0,
      },
      {
        label: "Landing movement speed bonus",
        value: kit.has(1) && within(s.landing, 6) ? 30 : 0,
        unit: "%",
      },
      {
        label: "Skill cooldown",
        value:
          transfer && s.sigil
            ? 0
            : e.param3 *
              (action === "swing" || (transfer && !s.combat) ? 0.4 : 1),
        unit: "s",
      },
      { label: "Burst cooldown", value: q.param4, unit: "s" },
      { label: "Burst cost", value: q.param5 },
    );
    return {
      facts,
      packets,
      onField: action !== "breath" || !!s.active,
      buffs: [
        kit.buff(1, {
          id: "cannon",
          target: "self",
          kind: "skill",
          when: () => cannon,
          effect: () => ({ stats: { critDamage: 1 } }),
        }),
        kit.buff(2, {
          id: "first",
          target: "self",
          kind: "skill",
          when: () => first,
          effect: () => ({ modifiers: { extraBonus: 1 } }),
        }),
        kit.buff(2, {
          id: "shred",
          target: "team",
          element: "Dendro",
          when: ({ kindIndex }) =>
            kindIndex === 1 && cannon
              ? within(s.otherShred, 6)
              : within(s.shred, 6) || (loop && kindIndex === 1),
          effect: () => ({ modifiers: { resReduction: 0.3 } }),
        }),
        kit.buff(4, {
          id: "ajaw",
          target: "self",
          kind: "burst",
          effect: () => ({ modifiers: { extraBonus: 0.7 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
