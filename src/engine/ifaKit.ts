import { travelFields, travelCost } from "./nightsoulTravel";
import {
  absorbableElements,
  ageField,
  countField,
  elementField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks(3, 6);
export default {
  stats: ["atk", "em", "healingBonus"],
  actions: {
    ...attacks.actions,
    charged: { label: "Grounded charged attack" },
    skill: { label: "Call Cacucu" },
    swap: { label: "Eligible Natlan Transmission" },
    tap: { label: "Tap Supporting Fire" },
    hold: { label: "One Hold shot" },
    cancel: { label: "Cancel airborne plunge" },
    burst: { label: "Therapeutic Sedative" },
    mark: { label: "One Sedation Mark explosion" },
    swirl: { label: "Ifa Swirl" },
    rescue: { label: "Natlan emergency heal" },
  },
  fields: {
    ...travelFields,
    points: { label: "Ifa Nightsoul points", initial: 0, min: 0, max: 80 },
    others: { label: "Total other party points", initial: 0, min: 0 },
    fuel: countField("Phlogiston maintains hover", 0, 1),
    night: ageField("Nightsoul Burst"),
    burstAge: ageField("Compound Sedation Field"),
    refund: ageField("C1 refund"),
    roll: countField("C6 roll succeeds (50%)", 0, 1),
    hit: countField("Primary Supporting Fire connects", 1, 1),
    extraHit: countField("C6 extra shot connects", 1, 1),
    aura: elementField("Mark element"),
    targets: countField("Eligible targets", 1),
    swirled: elementField("Swirl element"),
    transmission: ageField("Party Transmission"),
    combat: countField("In combat", 1, 1),
    area: countField("Eligible Natlan overworld area", 0, 1),
    phlogiston: countField("Phlogiston available"),
    last: ageField("Last emergency heal"),
    recipient: { label: "Recipient Max HP", initial: 10000, min: 1 },
    percent: { label: "Recipient HP (%)", initial: 100, min: 0, max: 100 },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const skill = action === "skill",
      swap = action === "swap" && !within(s.transmission, 10),
      burst = action === "burst";
    const travel = travelCost(s, kit.has(6) && !s.combat ? 20 : 0);
    const points = skill ? e.param4 : swap ? 32 : travel.points;
    const hover = points > 0 || !!s.fuel,
      land = hover && (action === "low" || action === "high");
    const fire =
      action === "tap" ||
      action === "hold" ||
      (hover && action.startsWith("n"));
    const packets = attacks.packets(fire ? "" : action, n, "Anemo"),
      facts: Fact[] = travel.facts;
    const count = points + s.others;
    const rescue =
      kit.talent("passive1").unlocked && hover && !land
        ? Math.min(
            kit.has(2) ? 200 : 150,
            count + (kit.has(2) ? 4 * Math.max(0, count - 60) : 0),
          )
        : 0;
    const medic = within(s.night, 10),
      field = burst || within(s.burstAge, 15);
    const em =
      s.em +
      (kit.talent("passive2").unlocked && medic ? 80 : 0) +
      (field && kit.has(4) ? 100 : 0);
    if (action === "charged") {
      if (hover) throw new Error("Use Hold Supporting Fire while hovering");
      packets.push(talentHit("Charged shot", "charged", "Anemo", n.param4));
      facts.push({ label: "Stamina cost", value: n.param5 });
    }
    if (skill || land)
      facts.push({ label: "Cooldown on landing", value: e.param5, unit: "s" });
    if (fire) {
      if (!hover) throw new Error("Supporting Fire requires hover");
      const extra = kit.has(6) && action === "hold" && s.roll && s.extraHit;
      if (s.hit)
        packets.push(talentHit("Tonicshot", "normal", "Anemo", e.param1));
      if (extra)
        packets.push(talentHit("Additional shot", "normal", "Anemo", 1.2));
      const hits = s.hit + Number(extra);
      facts.push(
        {
          label: "Healing per member",
          value: hits * (em * e.param2 + e.param3) * (1 + s.healingBonus / 100),
        },
        {
          label: "Energy restored",
          value: hits && kit.has(1) && !within(s.refund, 8) ? 6 : 0,
        },
      );
    }
    if (burst) {
      packets.push(
        talentHit("Therapeutic Sedative", "burst", "Anemo", q.param1),
      );
      facts.push(
        { label: "Marks applied", value: Math.min(4, s.targets) },
        { label: "Cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      );
      if (kit.has(4))
        facts.push({ label: "Wind duration", value: 3, unit: "s" });
    }
    const element = absorbableElements[s.aura - 1];
    if (action === "mark" && element)
      packets.push(talentHit("Sedation Mark", "burst", element, q.param2));
    if (action === "rescue") {
      const heal =
        s.area && s.phlogiston >= 10 && s.percent < 40 && !within(s.last, 10);
      facts.push(
        { label: "Emergency healing", value: heal ? s.recipient * 0.4 : 0 },
        { label: "Phlogiston cost", value: heal ? 10 : 0 },
      );
    }
    facts.push(
      { label: "Points remaining", value: land ? 0 : points },
      { label: "Rescue Essentials", value: rescue },
      {
        label: "Swirl and Electro-Charged bonus",
        value: rescue * 1.5,
        unit: "%",
      },
      { label: "Lunar-Charged bonus", value: rescue * 0.2, unit: "%" },
      { label: "Stellar Swirl bonus", value: rescue * 0.24, unit: "%" },
      {
        label: "Travel cost reduction",
        value: kit.has(6) && !s.combat && hover && !land ? 20 : 0,
        unit: "%",
      },
    );
    return {
      packets,
      facts,
      swirl: action === "swirl" ? absorbableElements[s.swirled - 1] : undefined,
      buffs: [
        kit.buff("passive1", {
          id: "medic",
          target: "team",
          effect: () => ({
            reactionBonuses: {
              Swirl: rescue * 0.015,
              "Electro-Charged": rescue * 0.015,
            },
          }),
        }),
        kit.buff("passive2", {
          id: "night",
          target: "self",
          when: () => medic,
          effect: () => ({ stats: { em: 80 } }),
        }),
        kit.buff(4, {
          id: "field",
          target: "self",
          when: () => field,
          effect: () => ({ stats: { em: 100 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
