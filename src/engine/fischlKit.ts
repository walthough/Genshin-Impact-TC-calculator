import type { Buff } from "./buffs";
import {
  aimedArrow,
  aimedFlight,
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(5, 8);

const fischlCombat: CombatAdapter = {
  stats: ["baseAtk", "atk", "hp", "healingBonus"],
  actions: {
    ...attacks.actions,
    aimed: { label: "Aimed shot" },
    full: { label: "Fully charged aimed shot" },
    summon: { label: "Nightrider summon" },
    recall: { label: "Nightrider reposition" },
    oz: { label: "Oz turret hit" },
    shotOz: { label: "Fully charged shot into Oz (A1)" },
    retribution: { label: "Oz reaction follow-up (A4)" },
    coordinated: { label: "Oz coordinated attack (C6)" },
    burst: { label: "Midnight Phantasmagoria" },
    burstEnd: { label: "Midnight Phantasmagoria ends" },
  },
  fields: {
    flight: aimedFlight,
    ozAge: ageField("Age of active Oz summon"),
    coordinatedAge: ageField(
      "Last completed Oz coordinated attack before this action",
    ),
    ozSnapshotAge: ageField(
      "Age of latest Oz stat capture, if different from summon",
    ),
    weakPoint: countField("Attack hits the target’s weak point (0 or 1)", 0, 1),
    c1Hit: countField("C1 projectile connects with target (0 or 1)", 1, 1),
    reactionAge: ageField("Age of previous successful A4 follow-up"),
    eligibleReaction: countField(
      "Active character triggered an eligible Electro reaction (0 or 1)",
      0,
      1,
    ),
    coordinatedTrigger: countField(
      "Active character triggers a C6 shot (0 or 1)",
      1,
      1,
    ),
    burstContact: countField("Fischl passes through this enemy (0 or 1)", 1, 1),
    hexerei: countField(
      "Fischl’s rite is unlocked with two Hexerei party members (0 or 1)",
      0,
      1,
    ),
    overloadAge: ageField("Age of qualifying nearby Overloaded reaction"),
    chargedAge: ageField(
      "Age of qualifying nearby Electro-Charged or Lunar-Charged reaction",
    ),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const duration = e.param4 + (kit.has(6) ? 2 : 0);
    const oz = s.ozAge >= 0 && s.ozAge < duration;
    const snapshotAge = s.ozSnapshotAge >= 0 ? s.ozSnapshotAge : s.ozAge;
    if (oz && snapshotAge > s.ozAge)
      throw new RangeError("Oz cannot capture stats before he is summoned");
    const riteScale = (time: number) =>
      kit.has(6) && s.coordinatedAge >= 0 && within(s.coordinatedAge + time, 10)
        ? 2
        : 1;
    const buffs: Buff[] = [
      {
        id: "fischl-secret-rite-overload",
        source: "Hexerei: Secret Rite",
        owner: "fischl",
        target: "team",
        duration: 10,
        timing: "snapshot",
        events:
          s.hexerei && s.overloadAge >= 0 ? [{ time: -s.overloadAge }] : [],
        when: ({ actor, active }) => actor === "fischl" || actor === active,
        effect: ({ time }) => ({ stats: { atkPct: 0.225 * riteScale(time) } }),
      },
      {
        id: "fischl-secret-rite-charged",
        source: "Hexerei: Secret Rite",
        owner: "fischl",
        target: "team",
        duration: 10,
        timing: "snapshot",
        events: s.hexerei && s.chargedAge >= 0 ? [{ time: -s.chargedAge }] : [],
        when: ({ actor, active }) => actor === "fischl" || actor === active,
        effect: ({ time }) => ({ stats: { em: 90 * riteScale(time) } }),
      },
    ];
    const packets = attacks.packets(action, n, "Physical");
    const facts: Fact[] = [];
    if (packets[0]?.kind === "normal" && kit.has(1) && !oz && s.c1Hit) {
      packets.push(talentHit("Gaze of the Deep", "normal", "Physical", 0.22));
    }
    if (action === "aimed" || action === "full") {
      const full = action === "full";
      packets.push(
        aimedArrow(
          s,
          "Aimed shot",
          full ? "Electro" : "Physical",
          full ? n.param7 : n.param6,
        ),
      );
    }
    if (action === "shotOz" && oz && kit.talent("passive1").unlocked) {
      packets.push({
        ...talentHit(
          "Stellar Predator",
          "charged",
          "Electro",
          1.527 * n.param7,
        ),
        guaranteedCrit: !!s.weakPoint,
      });
    }
    if (action === "summon" || action === "recall") {
      if (action === "summon" && !oz) {
        packets.push(
          talentHit(
            "Nightrider summon",
            "skill",
            "Electro",
            e.param2 + (kit.has(2) ? 2 : 0),
          ),
        );
        facts.push({
          label: "Summon area increase",
          value: kit.has(2) ? 50 : 0,
          unit: "%",
        });
      }
      if (oz)
        facts.push({ label: "Reposition captures new stats", value: "Yes" });
      facts.push(
        { label: "Oz summon duration", value: duration, unit: "s" },
        { label: "Skill cooldown", value: e.param5, unit: "s" },
      );
    }
    if (oz) {
      if (action === "oz")
        packets.push(talentHit("Oz turret hit", "skill", "Electro", e.param1));
      if (
        action === "retribution" &&
        kit.talent("passive2").unlocked &&
        s.eligibleReaction &&
        (s.reactionAge < 0 || s.reactionAge >= 0.5)
      ) {
        packets.push(
          talentHit("Undone Be Thy Sinful Hex", "skill", "Electro", 0.8),
        );
      }
      if (action === "coordinated" && kit.has(6) && s.coordinatedTrigger) {
        packets.push(talentHit("Evernight Raven", "skill", "Electro", 0.3));
      }
    }
    if (action === "burst") {
      if (s.burstContact)
        packets.push(
          talentHit("Falling Thunder", "burst", "Electro", q.param1),
        );
      if (kit.has(4))
        packets.push(
          talentHit("Her Pilgrimage of Bleak", "burst", "Electro", 2.22),
        );
      facts.push(
        { label: "Burst cooldown", value: q.param5, unit: "s" },
        { label: "Burst energy cost", value: q.param6 },
      );
    }
    if (action === "burstEnd") {
      facts.push(
        {
          label: "Fischl gross recovery",
          value: kit.has(4) ? 0.2 * s.hp * (1 + s.healingBonus / 100) : 0,
        },
        { label: "Oz duration after Burst", value: duration, unit: "s" },
      );
    }
    if (s.hexerei) {
      const triggered = action === "coordinated" && packets.length > 0;
      const scale = triggered ? 2 : riteScale(0);
      facts.push(
        {
          label: "Secret Rite reaction ATK bonus",
          value: within(s.overloadAge, 10) ? 22.5 * scale : 0,
          unit: "%",
        },
        {
          label: "Secret Rite reaction Elemental Mastery bonus",
          value: within(s.chargedAge, 10) ? 90 * scale : 0,
        },
      );
    }
    const usesOzSnapshot =
      oz && ["oz", "retribution", "coordinated"].includes(action);
    return {
      packets,
      buffs,
      facts,
      castAge: usesOzSnapshot ? snapshotAge : undefined,
    };
  },
};

export default fischlCombat;
