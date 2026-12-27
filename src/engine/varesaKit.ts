import { travelFields, travelCost } from "./nightsoulTravel";
import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
} from "./characterCombatDefinition";
const plain = standardAttacks(3, 6),
  fiery = standardAttacks([[9], [10], [11]], 14);
export default {
  stats: ["atk", "baseAtk"],
  actions: {
    ...plain.actions,
    charged: { label: "Headbutt / slam" },
    skill: { label: "Rush" },
    hold: { label: "Sudden Onrush" },
    burst: { label: "Guardian Vent / Volcano Kablam" },
    transmit: { label: "Nightsoul Transmission" },
  },
  fields: {
    ...travelFields,
    points: { label: "Current Nightsoul", initial: 0, min: 0, max: 40 },
    charges: countField("Base Skill charges before recharge", 2, 2),
    recharge: { label: "Seconds elapsed on base recharge", initial: 0, min: 0 },
    bonusSpent: countField("Extra Tap already spent", 0, 1),
    exited: countField("Passion ended early out of combat", 0, 1),
    fuel: countField("Onrush maintained by Phlogiston", 0, 1),
    passion: ageField("Active Fiery Passion"),
    apex: countField("Apex Drive still open", 0, 1),
    fromPassion: countField("Apex from enhanced plunge", 1, 1),
    rush: ageField("Last rush"),
    follow: countField("Follow-Up spent", 0, 1),
    spent: countField("Rainbow Crash spent", 0, 1),
    refine: ageField("Unspent Diligent Refinement"),
    first: ageField("First Nightsoul Burst"),
    second: ageField("Second Nightsoul Burst"),
    onrush: countField("Already in Sudden Onrush", 0, 1),
    last: ageField("Last party Transmission"),
  },
  evaluate(k, a, s) {
    const n = k.talent("combat1").parameters,
      e = k.talent("combat2").parameters,
      q = k.talent("combat3").parameters;
    if (s.travel && !s.onrush)
      throw new RangeError("Travel cost requires Sudden Onrush");
    const travel = travelCost(s, k.has(1) ? 30 : 0);
    const live = within(s.passion, 15) && travel.points > 0 && !s.exited,
      apex = !!s.apex && (!!s.fromPassion || k.has(2)),
      short = a === "burst" && apex,
      kick = a === "burst" && !short;
    const rush = a === "skill" || a === "hold",
      transmit = a === "transmit" && !within(s.last, 10);
    const restored = Math.min(2 - s.charges, Math.floor(s.recharge / e.param5));
    const available = s.charges + restored;
    const bonus = live && !s.bonusSpent;
    const spend = rush && !(a === "skill" && bonus);
    if (spend && !available)
      throw new RangeError("No base Skill charge available");
    const land = a === "low" || a === "high",
      ground = land || short,
      enter = land && (live || k.has(2));
    const follow = within(s.rush, e.param3) && !s.follow,
      charged = a === "charged" || (follow && a.startsWith("n"));
    const packets = charged
      ? [
          talentHit(
            "Charged",
            "charged",
            "Electro",
            live ? n.param12 : n.param4,
          ),
        ]
      : (live ? fiery : plain).packets(a, n, "Electro");
    if (rush)
      packets.push(
        talentHit("Rush", "skill", "Electro", live ? e.param2 : e.param1),
      );
    if (kick)
      packets.push(
        talentHit(
          "Flying Kick",
          "burst",
          "Electro",
          live ? q.param2 : q.param1,
        ),
      );
    if (short)
      packets.push(talentHit("Volcano Kablam", "plunge", "Electro", q.param5));
    const points =
      kick || (k.has(6) && rush && (a === "hold" || s.onrush))
        ? e.param4
        : live && land
          ? 0
          : Math.min(
              e.param4,
              travel.points + (rush || transmit ? 20 : land ? 25 : 0),
            );
    const passion = kick || (land ? points === e.param4 : live);
    const pct = k.talent("passive2").unlocked
      ? 0.35 * [s.first, s.second].filter((x) => within(x, 12)).length
      : 0;
    const crash =
      k.talent("passive1").unlocked &&
      ((within(s.rush, 5) && !s.spent) || (short && k.has(1)));
    const atk = s.atk + pct * s.baseAtk;
    const flat = ground
      ? (crash ? (live || k.has(1) ? 1.8 : 0.5) : 0) * atk +
        (k.has(4) && within(s.refine, 15) ? Math.min(20000, 5 * atk) : 0)
      : 0;
    return {
      packets,
      facts: [
        ...travel.facts,
        {
          label: "Onrush interruption resistance during movement",
          value: Number(a === "hold" || !!s.onrush),
        },
        {
          label: "Follow-Up interruption resistance before action",
          value: Number(follow),
        },
        {
          label: "Apex interruption resistance before action",
          value: apex
            ? k.has(2)
              ? "Further increased"
              : "Increased"
            : "Inactive",
        },
        { label: "Base charges left", value: available - Number(spend) },
        {
          label: "Recharge progress",
          value: available === 2 ? 0 : s.recharge - restored * e.param5,
          unit: "s",
        },
        {
          label: "Extra Tap left",
          value: Number(passion && (!live || (bonus && a !== "skill"))),
        },
        { label: "Nightsoul left", value: points },
        { label: "Fiery Passion after", value: Number(passion) },
        { label: "Extra Tap granted", value: Number(passion && !live) },
        {
          label: "Apex after",
          value: Number(enter || (!rush && !short && apex)),
        },
        {
          label: "Stamina cost",
          value: charged && !follow ? (live ? n.param13 : n.param5) : 0,
        },
        { label: "Energy cost", value: short ? q.param6 : kick ? q.param4 : 0 },
        {
          label: "Energy restored",
          value: (ground && k.has(2) ? 11.5 : 0) + (enter && k.has(6) ? 30 : 0),
        },
        { label: "Impact bonus", value: flat },
        {
          label: "Refinement granted",
          value: Number(k.has(4) && kick && !live),
        },
        {
          label: "Onrush consumption reduction",
          value: k.has(1) ? 30 : 0,
          unit: "%",
        },
        { label: "Skill recharge", value: e.param5, unit: "s" },
        { label: "Burst cooldown", value: short ? 0 : q.param3, unit: "s" },
      ],
      buffs: [
        k.buff("combat1", {
          id: "impact",
          target: "self",
          effect: () => ({
            stats: { atkPct: pct },
            modifiers: {
              flatBonus: flat,
              extraBonus: k.has(4) && (short || (kick && live)) ? 1 : 0,
            },
          }),
        }),
        k.buff(6, {
          id: "champion",
          target: "self",
          when: ({ kind }) => kind === "plunge" || kind === "burst",
          effect: () => ({ stats: { critRate: 0.1, critDamage: 1 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
