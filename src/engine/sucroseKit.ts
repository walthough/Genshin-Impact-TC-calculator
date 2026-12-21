import type { Buff } from "./buffs";
import {
  absorbableElements,
  ageField,
  countField,
  elementField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks(4, 7);
const spiritKinds = ["normal", "charged", "plunge", "skill", "burst"];

const sucroseCombat: CombatAdapter = {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Small Wind Spirit hit" },
    burst: { label: "Create Large Wind Spirit" },
    tick: { label: "Large Wind Spirit pulse" },
    swirl: { label: "Sucrose-owned Swirl" },
  },
  fields: {
    swirlElement: elementField(
      "Swirl element for damage or most recent A1 grant",
    ),
    swirlAge: ageField("Age of last Swirl or Stellar Swirl A1 grant"),
    infused: elementField("Large Wind Spirit absorption element"),
    burstAge: ageField("Age of Large Wind Spirit"),
    smallAge: ageField("Age of Small Wind Spirit creation"),
    talentHitAge: ageField("Age of latest successful Skill or Burst hit"),
    emCaptured: {
      label: "Elemental Mastery at the previous A4 grant",
      initial: 0,
      min: 0,
    },
    hits: countField(
      "Eligible normal or charged hits up to and including this hit",
    ),
    cooldown: {
      label: "Current Skill charge cooldown before this attack (s)",
      initial: 15,
      min: 0,
      max: 15,
    },
    c4Roll: {
      label: "C4 cooldown reduction roll (s)",
      initial: 1,
      min: 1,
      max: 7,
      step: 1,
    },
    hexerei: countField(
      "Sucrose’s rite is unlocked with two Hexerei party members (0 or 1)",
      0,
      1,
    ),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const infusion = absorbableElements[s.infused - 1];
    const duration = q.param3 + (kit.has(2) ? 2 : 0);
    const burstAge = action === "burst" ? 0 : s.burstAge;
    const pulse = action === "tick" && burstAge >= 0 && burstAge <= duration;
    const hitsNow = action === "skill" || pulse;
    const talentHitAge = hitsNow ? 0 : s.talentHitAge;
    const emShare = (hitsNow ? s.em : s.emCaptured) * 0.2;
    const swirled = absorbableElements[s.swirlElement - 1];
    const swirlAge = action === "swirl" && swirled ? 0 : s.swirlAge;
    const burstEvents = burstAge >= 0 ? [{ time: -burstAge }] : [];
    const smallAge = action === "skill" ? 0 : s.smallAge;
    const buffs: Buff[] = [
      kit.buff("passive1", {
        id: "sucrose-catalyst-conversion",
        target: "allies",
        duration: 8,
        events: swirlAge >= 0 && swirled ? [{ time: -swirlAge }] : [],
        when: ({ actorElement }) => actorElement === swirled,
        effect: () => ({ stats: { em: 50 } }),
      }),
      kit.buff("passive2", {
        id: "sucrose-mollis-favonius",
        target: "allies",
        duration: 8,
        events: talentHitAge >= 0 ? [{ time: -talentHitAge }] : [],
        effect: () => ({ stats: { em: emShare } }),
      }),
      kit.buff(6, {
        id: "sucrose-chaotic-entropic",
        target: "team",
        element: infusion,
        duration,
        events: infusion ? burstEvents : [],
        effect: ({ hexerei }) => ({
          modifiers: {
            extraBonus: 0.2 + (s.hexerei && hexerei ? 0.0857142 : 0),
          },
        }),
      }),
      {
        id: "sucrose-small-rite",
        owner: "sucrose",
        source: "Hexerei: Secret Rite",
        target: "team",
        duration: 15,
        timing: "snapshot",
        events: s.hexerei && smallAge >= 0 ? [{ time: -smallAge }] : [],
        when: ({ kind }) => spiritKinds.includes(kind),
        effect: () => ({ modifiers: { extraBonus: 0.0571428 } }),
      },
      {
        id: "sucrose-secret-rite",
        owner: "sucrose",
        source: "Hexerei: Secret Rite",
        target: "team",
        duration: 20,
        timing: "snapshot",
        events: s.hexerei ? burstEvents : [],
        when: ({ hexerei, kind }) => !!hexerei && spiritKinds.includes(kind),
        effect: () => ({ modifiers: { extraBonus: 0.0714285 } }),
      },
    ];
    const packets = attacks.packets(action, n, "Anemo");
    const facts: Fact[] = [
      {
        label: "A4 Elemental Mastery granted to each other party member",
        value:
          kit.talent("passive2").unlocked &&
          talentHitAge >= 0 &&
          talentHitAge < 8
            ? emShare
            : 0,
      },
      {
        label: "A1 extra Elemental Mastery to matching-element allies",
        value:
          kit.talent("passive1").unlocked &&
          swirled &&
          swirlAge >= 0 &&
          swirlAge < 8
            ? 50
            : 0,
      },
    ];
    if (action === "charged") {
      packets.push(talentHit("Charged wind hit", "charged", "Anemo", n.param5));
      facts.push({ label: "Stamina cost", value: n.param6 });
    }
    if (action === "skill") {
      packets.push(
        talentHit("Small Wind Spirit hit", "skill", "Anemo", e.param1),
      );
      facts.push(
        { label: "Skill charges", value: kit.has(1) ? 2 : 1 },
        { label: "Skill cooldown per charge", value: e.param2, unit: "s" },
      );
    }
    if (action === "burst") {
      facts.push(
        { label: "Large Wind Spirit duration", value: duration, unit: "s" },
        { label: "Burst cooldown", value: q.param4, unit: "s" },
        { label: "Burst energy cost", value: q.param5 },
      );
    }
    if (pulse) {
      packets.push(
        talentHit("Large Wind Spirit pulse", "burst", "Anemo", q.param1),
      );
      if (infusion)
        packets.push(
          talentHit(
            "Absorbed " + infusion + " pulse",
            "burst",
            infusion,
            q.param2,
          ),
        );
    }
    if (packets[0]?.kind === "normal" || action === "charged") {
      const reduction =
        kit.has(4) && s.hits > 0 && s.hits % 7 === 0 ? s.c4Roll : 0;
      facts.push({
        label: "Current Skill charge cooldown after this hit",
        value: Math.max(0, s.cooldown - reduction),
        unit: "s",
      });
    }
    return {
      packets,
      buffs,
      facts,
      swirl: action === "swirl" ? swirled : undefined,
      castAge: pulse ? burstAge : undefined,
    };
  },
};

export default sucroseCombat;
