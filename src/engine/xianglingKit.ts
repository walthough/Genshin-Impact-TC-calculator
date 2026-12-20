import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2], [3, 3], [4, 4, 4, 4], [5]], 8);

const xianglingCombat: CombatAdapter = {
  stats: ["baseAtk", "atk"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    guoba: { label: "Guoba flame hit" },
    implode: { label: "Implode explosion (C2)" },
    swing1: { label: "Pyronado first swing" },
    swing2: { label: "Pyronado second swing" },
    swing3: { label: "Pyronado third swing" },
    orbit: { label: "Pyronado orbit hit" },
  },
  fields: {
    guobaAge: {
      label: "Time from Guoba deployment to flame hit (s)",
      initial: 2,
      min: 0,
    },
    guobaHitAge: ageField("Age of last successful Guoba hit on target"),
    guobaDefeat: countField("This flame defeats an enemy (0 or 1)", 0, 1),
    pepperAge: ageField("Age of Go for the Max pickup"),
    ownPepper: countField("Xiangling picked up the pepper (0 or 1)", 1, 1),
    burstAge: ageField("Age of Pyronado activation"),
    sureImplode: countField(
      "Target has an Implode mark expiring now (0 or 1)",
      0,
      1,
    ),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const duration = q.param5 * (kit.has(4) ? 1.4 : 1);
    const burstAge = action === "swing3" ? 0 : s.burstAge;
    const buffs = [
      kit.buff("passive2", {
        id: "xiangling-chili",
        target: "self",
        timing: "snapshot",
        duration: 10,
        events: s.ownPepper && s.pepperAge >= 0 ? [{ time: -s.pepperAge }] : [],
        effect: () => ({ stats: { atkPct: 0.1 } }),
      }),
      kit.buff(1, {
        id: "xiangling-crispy",
        target: "team",
        element: "Pyro",
        duration: 6,
        events: s.guobaHitAge >= 0 ? [{ time: -s.guobaHitAge }] : [],
        effect: () => ({ modifiers: { resReduction: 0.15 } }),
      }),
      kit.buff(6, {
        id: "xiangling-condensed-pyronado",
        target: "team",
        element: "Pyro",
        timing: "snapshot",
        duration,
        events: burstAge >= 0 ? [{ time: -burstAge }] : [],
        when: ({ actor, kind }) =>
          actor !== "xiangling" || kind !== "burst" || action === "swing3",
        effect: () => ({ modifiers: { extraBonus: 0.15 } }),
      }),
    ];
    const packets = attacks.packets(action, n, "Physical");
    const facts: Fact[] = [
      {
        label: "Pepper recipient ATK bonus",
        value:
          kit.talent("passive2").unlocked &&
          s.pepperAge >= 0 &&
          s.pepperAge < 10
            ? 10
            : 0,
        unit: "%",
      },
    ];
    if (action === "charged") {
      packets.push(
        talentHit("Charged thrust", "charged", "Physical", n.param6),
      );
      facts.push({ label: "Stamina cost", value: n.param7 });
    }
    if (action === "n5" && kit.has(2))
      facts.push({ label: "Implode delay on hit", value: 2, unit: "s" });
    if (action === "implode" && kit.has(2) && s.sureImplode) {
      packets.push(talentHit("Implode explosion", "proc", "Pyro", 0.75));
    }
    if (action === "guoba") {
      if (s.guobaAge < 7)
        packets.push(talentHit("Guoba flame", "skill", "Pyro", e.param1));
      facts.push(
        { label: "Guoba cooldown", value: e.param2, unit: "s" },
        {
          label: "Guoba flame range increase",
          value: kit.talent("passive1").unlocked ? 20 : 0,
          unit: "%",
        },
        {
          label: "Pyro particles from this flame",
          value: packets.length && !s.guobaDefeat ? 1 : 0,
        },
        {
          label: "Pyro RES reduction applied by this hit",
          value: packets.length && kit.has(1) ? 15 : 0,
          unit: "%",
        },
      );
    }
    if (
      action === "swing1" ||
      action === "swing2" ||
      action === "swing3" ||
      action === "orbit"
    ) {
      if (action !== "orbit" || (burstAge >= 0 && burstAge < duration)) {
        const param = action === "orbit" ? "param4" : "param" + action[5];
        packets.push(
          talentHit(
            action === "orbit"
              ? "Pyronado orbit"
              : "Pyronado swing " + action[5],
            "burst",
            "Pyro",
            q[param],
          ),
        );
      }
      facts.push(
        { label: "Pyronado duration", value: duration, unit: "s" },
        { label: "Burst cooldown", value: q.param6, unit: "s" },
        { label: "Burst energy cost", value: q.param7 },
      );
    }
    return {
      packets,
      facts,
      buffs,
      castAge:
        action === "guoba"
          ? s.guobaAge
          : action === "orbit" && burstAge >= 0
            ? burstAge
            : undefined,
    };
  },
};

export default xianglingCombat;
