import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  elementField,
  absorbableElements,
  type CombatAdapter,
} from "./characterCombatDefinition";
const attacks = standardAttacks(3, 6);
export default {
  stats: ["atk", "baseAtk", "em"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Hexhunter Chime" },
    kick: { label: "Converted kick" },
    burst: { label: "Hunter-Seeker" },
    bell: { label: "Bell tick" },
    reaction: { label: "Ally reaction" },
  },
  fields: {
    element: elementField("Observed Swirl element or stored conversion"),
    stellar: countField("Cryo conversion via Stellar Swirl", 0, 1),
    skillAge: ageField("Converting Skill"),
    burstAge: ageField("Burst"),
    away: countField("Off-field during Bell", 0, 1),
    hits: countField("Prior Hunt stacks", 0, 6),
    refund: ageField("Last refund"),
    bounce: countField("Nearby second target", 0, 1),
    rally: ageField("Last converted hit"),
    excluded: {
      label: "ATK from stat-based buffs included in total",
      initial: 0,
      min: 0,
    },
    snapshot: { label: "Eligible ATK at prior Rally grant", initial: 2000, min: 0 },
    hex: countField("Secret Rite and triggering Hexerei ally", 0, 1),
    witch: ageField("Last eligible Hexerei reaction"),
    six: ageField("Last reaction under Rally"),
  },
  evaluate(kit, a, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(a, n, "Anemo");
    const duration = q.param3 + (kit.has(6) ? 4 : 0);
    const live = within(s.burstAge, duration) && a !== "burst";
    const bell = a === "bell" && live,
      element = absorbableElements[s.element - 1];
    const kick = a === "kick" && within(s.skillAge, 6);
    const hammer =
      !!element && (kick || (bell && kit.talent("passive1").unlocked));
    const hunt = kit.has(2) && live,
      stacks = hunt ? s.hits : 0;
    const pct =
      (hunt ? 0.1 + 0.05 * stacks : 0) + (within(s.witch, 5) ? 0.6 : 0);
    const flat = kit.has(6) && within(s.six, 5) ? 350 : 0;
    const atk = s.atk + s.baseAtk * pct + flat;
    const swirl =
      (a === "skill" || bell) && element && !(s.stellar && element === "Cryo")
        ? element
        : undefined;
    if (a === "charged")
      packets.push(talentHit("Charged", "charged", "Anemo", n.param4));
    if (a === "skill")
      packets.push(talentHit("Chime", "skill", "Anemo", e.param1));
    if (a === "burst")
      packets.push(talentHit("Hunt", "burst", "Anemo", q.param1));
    if (bell) packets.push(talentHit("Bell", "burst", "Anemo", q.param2));
    if (hammer) {
      packets.push(
        talentHit(
          "Oathhammer",
          kick ? "skill" : "burst",
          element,
          kick ? e.param2 : 1.5,
        ),
      );
      if (kit.has(4) && s.bounce)
        packets.push(talentHit("Ricochet", "proc", element, 0.8));
    }
    const after = hunt
      ? Math.min(6, stacks + Number(bell) + Number(hammer))
      : 0;
    const rally =
      kit.talent("passive2").unlocked && (hammer || within(s.rally, 5));
    if (s.excluded > s.atk) throw RangeError("Excluded ATK exceeds total ATK");
    const snapshot = hammer
      ? atk - s.excluded + (after - stacks) * 0.05 * s.baseAtk
      : s.snapshot;
    const reaction = a === "reaction" && rally;
    return {
      packets,
      swirl,
      onField: !((bell && s.away) || a === "reaction"),
      facts: [
        { label: "Anemo particles", value: a === "skill" ? 5 : 0 },
        { label: "Kick unlocked", value: Number(a === "skill" && !!element) },
        {
          label: "Hunter-Seeker remaining",
          value: a === "burst" ? duration : live ? duration - s.burstAge : 0,
          unit: "s",
        },
        { label: "Hunt stacks after hit", value: after },
        {
          label: "Energy restored",
          value: hammer && kit.has(1) && !within(s.refund, 1.8) ? 2 : 0,
        },
        { label: "Rally snapshot ATK", value: rally ? snapshot : 0 },
        {
          label: "Other members DMG bonus",
          value: rally ? Math.min(50, 0.025 * Math.max(0, snapshot - 2000)) : 0,
          unit: "%",
        },
        {
          label: "Prune Rite ATK gain",
          value: reaction && s.hex ? 60 : 0,
          unit: "%",
        },
        {
          label: "Trigger Rite ATK gain",
          value: reaction && s.hex && element ? 30 : 0,
          unit: "%",
        },
        {
          label: "Prune and active Rally ally ATK gain",
          value: reaction && kit.has(6) ? 350 : 0,
        },
        { label: "Stamina cost", value: a === "charged" ? n.param5 : 0 },
        { label: "Skill cooldown", value: e.param3, unit: "s" },
        { label: "Burst cooldown", value: q.param4, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      ],
      buffs: [
        kit.buff("combat3", {
          id: "hunt",
          target: "self",
          effect: ({ kind, kindIndex }) => ({
            stats: {
              atkPct:
                pct +
                (hunt &&
                bell &&
                kind === "burst" &&
                kindIndex === 1 &&
                stacks < 6
                  ? 0.05
                  : kind === "proc"
                    ? 0.05 * (after - stacks)
                    : 0),
              atk: flat,
            },
          }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
