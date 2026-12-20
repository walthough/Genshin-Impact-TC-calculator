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

const attacks = standardAttacks([[1, 1], [2], [3], [4, 4], [5]], 9);

const yoimiyaCombat: CombatAdapter = {
  stats: ["baseAtk", "atk"],
  actions: {
    ...attacks.actions,
    aimed: { label: "Aimed shot" },
    full: { label: "Fully charged aimed shot" },
    dance: { label: "Activate Niwabi Fire-Dance" },
    burst: { label: "Ryuukin Saxifrage impact" },
    blaze: { label: "Aurous Blaze teammate-triggered explosion" },
  },
  fields: {
    flight: aimedFlight,
    danceAge: ageField("Age of Niwabi Fire-Dance when arrow is fired"),
    stacks: countField("A1 Pyro stacks at hit or Burst cast", 0, 10),
    stackAge: ageField("Age of the active A1 stack refresh"),
    pyCritAge: ageField("Age of last successful Pyro CRIT hit"),
    burstAge: ageField("Age of Aurous Blaze mark"),
    partyStacks: countField(
      "A1 stacks captured when the previous Burst was cast",
      0,
      10,
    ),
    defeatAge: ageField("Age of last defeat of an Aurous Blaze target"),
    explosionAge: ageField("Age of last Aurous Blaze explosion"),
    cooldownExplosions: countField(
      "Explosions during the current Skill cooldown",
    ),
    triggeredByAlly: countField(
      "Another party member hits the marked enemy (0 or 1)",
      1,
      1,
    ),
    c6Arrow: countField(
      "C6 arrow succeeds on this Normal Attack (0 or 1)",
      0,
      1,
    ),
    kindling: countField("Kindling arrows hitting the target", 0, 3),
    weakPoint: countField("Aimed shot hits a weak point (0 or 1)", 0, 1),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const dance = s.danceAge >= 0 && s.danceAge < e.param2;
    const duration = q.param4 + (kit.has(1) ? 4 : 0);
    const stacks = s.stackAge >= 0 && s.stackAge < 3 ? s.stacks : 0;
    const burstAge = action === "burst" ? 0 : s.burstAge;
    const partyStacks = action === "burst" ? stacks : s.partyStacks;
    const buffs = [
      kit.buff("passive1", {
        id: "yoimiya-tricks",
        target: "self",
        element: "Pyro",
        duration: 3,
        events: s.stackAge >= 0 ? [{ time: -s.stackAge }] : [],
        effect: () => ({ modifiers: { extraBonus: 0.02 * stacks } }),
      }),
      kit.buff("passive2", {
        id: "yoimiya-summer-dawn",
        target: "allies",
        duration: 15,
        timing: "snapshot",
        events: burstAge >= 0 ? [{ time: -burstAge }] : [],
        effect: () => ({ stats: { atkPct: 0.1 + 0.01 * partyStacks } }),
      }),
      kit.buff(1, {
        id: "yoimiya-agate",
        target: "self",
        duration: 20,
        events: s.defeatAge >= 0 ? [{ time: -s.defeatAge }] : [],
        effect: () => ({ stats: { atkPct: 0.2 } }),
      }),
      kit.buff(2, {
        id: "yoimiya-procession",
        target: "self",
        element: "Pyro",
        duration: 6,
        events: s.pyCritAge >= 0 ? [{ time: -s.pyCritAge }] : [],
        effect: () => ({ modifiers: { extraBonus: 0.25 } }),
      }),
    ];
    const packets = attacks.packets(
      action,
      n,
      action.startsWith("n") && dance ? "Pyro" : "Physical",
    );
    if (dance && packets[0]?.kind === "normal") {
      for (const packet of packets) packet.coefficient *= e.param4;
      if (kit.has(6) && s.c6Arrow) {
        packets.push(
          talentHit(
            "Naganohara Meteor Swarm arrow",
            "normal",
            "Pyro",
            0.6 * packets[0].coefficient,
          ),
        );
      }
    }
    const facts: Fact[] = [
      {
        label: "Party ATK bonus for other members",
        value:
          kit.talent("passive2").unlocked && burstAge >= 0 && burstAge < 15
            ? 10 + partyStacks
            : 0,
        unit: "%",
      },
    ];
    if (action === "aimed" || action === "full") {
      const full = action === "full";
      packets.push(
        aimedArrow(
          s,
          "Aimed shot",
          full ? "Pyro" : "Physical",
          full ? n.param7 : n.param6,
        ),
      );
      if (full && !dance) {
        for (let i = 1; i <= s.kindling; i++)
          packets.push(
            talentHit("Kindling arrow " + i, "charged", "Pyro", n.param8),
          );
      }
    }
    if (action === "dance") {
      facts.push(
        { label: "Skill duration", value: e.param2, unit: "s" },
        { label: "Skill cooldown", value: e.param3, unit: "s" },
      );
    } else if (s.danceAge >= 0) {
      const reduction = kit.has(4) ? 1.2 * s.cooldownExplosions : 0;
      facts.push({
        label: "Skill cooldown remaining",
        value: Math.max(0, e.param3 - s.danceAge - reduction),
        unit: "s",
      });
    }
    if (action === "burst") {
      packets.push(
        talentHit("Ryuukin Saxifrage impact", "burst", "Pyro", q.param1),
      );
      facts.push(
        { label: "Burst cooldown", value: q.param5, unit: "s" },
        { label: "Burst energy cost", value: q.param6 },
        { label: "Aurous Blaze mark duration", value: duration, unit: "s" },
      );
    }
    if (
      action === "blaze" &&
      s.triggeredByAlly &&
      burstAge >= 0 &&
      burstAge < duration &&
      (s.explosionAge < 0 || s.explosionAge >= 2)
    ) {
      packets.push(
        talentHit("Aurous Blaze explosion", "burst", "Pyro", q.param2),
      );
      facts.push({
        label: "This explosion reduces the Skill cooldown by",
        value: kit.has(4) ? 1.2 : 0,
        unit: "s",
      });
    }
    return { packets, buffs, facts };
  },
};

export default yoimiyaCombat;
