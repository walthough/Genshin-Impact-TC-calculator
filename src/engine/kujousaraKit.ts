import {
  aimedArrow,
  aimedFlight,
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(5, 8);

const kujouSaraCombat: CombatAdapter = {
  stats: ["baseAtk", "atk"],
  actions: {
    ...attacks.actions,
    aimed: { label: "Aimed shot" },
    full: { label: "Fully charged aimed shot" },
    skill: { label: "Cast Tengu Stormcall" },
    ambush: { label: "Crowfeather Ambush hit" },
    c2: { label: "Weaker Crowfeather hits (C2)" },
    burst: { label: "Titanbreaker strike" },
    storm: { label: "Stormcluster strikes" },
  },
  fields: {
    flight: aimedFlight,
    skillAge: ageField("Latest Skill cast, including spent Cover"),
    coverAge: ageField("Age of unspent Crowfeather Cover state"),
    buffAge: ageField("Age of last successful Tengu Juurai buff for recipient"),
    ambushCastAge: {
      label: "Time from Skill cast to this Ambush hit (s)",
      initial: 1.5,
      min: 0,
    },
    burstCastAge: {
      label: "Time from Burst cast to Stormcluster hits (s)",
      initial: 1,
      min: 0,
    },
    decorumAge: ageField("Age of last successful A4 Energy trigger"),
    recharge: { label: "Sara’s Energy Recharge (%)", initial: 100, min: 0 },
    cooldownEvents: countField(
      "Successful C1 cooldown triggers since Skill cast",
    ),
    clusters: countField("Stormclusters hitting this enemy", 1, 6),
    weakPoint: countField("Aimed shot hits a weak point (0 or 1)", 0, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const bonus = s.baseAtk * e.param2;
    const events = s.buffAge >= 0 ? [{ time: -s.buffAge }] : [];
    const buffs = [
      kit.buff("combat2", {
        id: "sara-tengu-juurai",
        target: "team",
        recipient: "kujousara",
        duration: e.param3,
        events,
        timing: "snapshot",
        effect: () => ({ stats: { atk: bonus } }),
      }),
      kit.buff(6, {
        id: "sara-sin-of-pride",
        target: "team",
        recipient: "kujousara",
        element: "Electro",
        duration: e.param3,
        events,
        effect: () => ({ stats: { critDamage: 0.6 } }),
      }),
    ];
    const packets = attacks.packets(action, n, "Physical");
    const facts: Fact[] = [
      {
        label: "Recipient’s ATK bonus",
        value: s.buffAge >= 0 && s.buffAge < e.param3 ? bonus : 0,
      },
    ];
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
      const cover = s.coverAge >= 0 && s.coverAge < 18;
      facts.push(
        {
          label: "Aimed shot charge time reduction",
          value: cover && kit.talent("passive1").unlocked ? 60 : 0,
          unit: "%",
        },
        {
          label: "Fully charged shot leaves Crowfeather",
          value: cover && full ? "Yes" : "No",
        },
      );
    }
    const skillAge = s.skillAge >= 0 ? s.skillAge : s.coverAge;
    if (action === "skill") {
      facts.push(
        { label: "Crowfeather Cover duration", value: 18, unit: "s" },
        { label: "Skill cooldown", value: e.param4, unit: "s" },
        {
          label: "Leaves a weaker Crowfeather",
          value: kit.has(2) ? "Yes" : "No",
        },
      );
    } else if (skillAge >= 0) {
      facts.push({
        label: "Skill cooldown remaining",
        value: Math.max(
          0,
          e.param4 - skillAge - (kit.has(1) ? s.cooldownEvents : 0),
        ),
        unit: "s",
      });
    }
    if (action === "ambush" || (action === "c2" && kit.has(2))) {
      packets.push(
        talentHit(
          action === "c2" ? "Weaker Ambush" : "Crowfeather Ambush",
          "skill",
          "Electro",
          e.param1 * (action === "c2" ? 0.3 : 1),
        ),
      );
      const ready =
        kit.talent("passive2").unlocked &&
        (s.decorumAge < 0 || s.decorumAge >= 3);
      facts.push(
        {
          label: "Direct Energy restored to each party member",
          value: ready ? (1.2 * s.recharge) / 100 : 0,
        },
        { label: "Electro particles", value: action === "c2" ? 0 : 3 },
      );
    }
    if (action === "burst") {
      packets.push(talentHit("Titanbreaker", "burst", "Electro", q.param1));
      facts.push(
        { label: "Burst cooldown", value: q.param3, unit: "s" },
        { label: "Burst energy cost", value: q.param4 },
      );
    }
    if (action === "storm") {
      for (let i = 1; i <= Math.min(s.clusters, kit.has(4) ? 6 : 4); i++) {
        packets.push(
          talentHit("Stormcluster " + i, "burst", "Electro", q.param2),
        );
      }
    }
    const castAge =
      action === "storm"
        ? s.burstCastAge
        : action === "ambush" || action === "c2"
          ? s.ambushCastAge
          : undefined;
    return { packets, buffs, facts, castAge };
  },
};

export default kujouSaraCombat;
