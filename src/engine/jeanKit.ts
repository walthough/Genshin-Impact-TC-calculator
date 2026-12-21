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

const attacks = standardAttacks(5, 8);

const jeanCombat: CombatAdapter = {
  stats: ["atk", "em", "healingBonus"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Release Gale Blade" },
    fall: { label: "Enemy ground or wall impact" },
    burst: { label: "Dandelion Breeze cast" },
    boundary: { label: "Dandelion Field entry or exit hit" },
    healing: { label: "Dandelion Field healing tick" },
    swirl: { label: "Jean-owned Swirl, including Dandelion self-Swirl" },
  },
  fields: {
    enemyHp: { label: "Enemy Max HP", initial: 100000, min: 1 },
    impact: {
      label: "Observed impact damage (% of enemy Max HP)",
      initial: 0,
      min: 0,
      max: 100,
    },
    hold: { label: "Gale Blade hold duration (s)", initial: 0, min: 0, max: 5 },
    particleAge: ageField("Age of last particle or orb picked up by Jean"),
    fieldAge: ageField("Age of Dandelion Field"),
    targetInside: countField("Enemy is inside the field (0 or 1)", 1, 1),
    recipientInside: countField(
      "Active character is inside the field (0 or 1)",
      1,
      1,
    ),
    leftAge: ageField("Time since recipient last left the field"),
    hitsAfterLeaving: countField(
      "Incoming attacks since recipient left the field",
    ),
    swirlElement: elementField("Element spread to the target by Jean’s Swirl"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const casting = action === "burst";
    const age = casting ? 0 : s.fieldAge;
    const field = age >= 0 && age < 10;
    const c1 = kit.has(1) && s.hold > 1;
    const c2 = kit.has(2) && s.particleAge >= 0 && s.particleAge < 15;
    const recipient = field && s.recipientInside;
    const mitigating =
      kit.has(6) &&
      (recipient ||
        (s.leftAge >= 0 && s.leftAge < 10 && s.hitsAfterLeaving < 3));
    const healing = 1 + s.healingBonus / 100;
    const buffs = [
      kit.buff(1, {
        id: "jean-spiraling-tempest",
        target: "self",
        kind: "skill",
        when: () => c1,
        effect: () => ({ modifiers: { extraBonus: 0.4 } }),
      }),
      kit.buff(4, {
        id: "jean-dandelion-shred",
        target: "team",
        element: "Anemo",
        when: () => field && !!s.targetInside,
        effect: () => ({ modifiers: { resReduction: 0.4 } }),
      }),
    ];
    const packets = attacks.packets(action, n, "Physical");
    const facts: Fact[] = [
      {
        label: "Party movement and attack speed bonus",
        value: c2 ? 15 : 0,
        unit: "%",
      },
      {
        label: "Recipient incoming damage reduction",
        value: mitigating ? 35 : 0,
        unit: "%",
      },
    ];
    if (packets[0]?.kind === "normal" && kit.talent("passive1").unlocked) {
      facts.push(
        { label: "Normal Attack healing chance", value: 50, unit: "%" },
        {
          label: "Healing per proc per party member",
          value: 0.15 * s.atk * healing,
        },
      );
    }
    if (action === "charged") {
      packets.push(talentHit("Charged slash", "charged", "Physical", n.param6));
      facts.push({ label: "Stamina cost", value: n.param7 });
    }
    if (action === "fall") {
      facts.push({
        label: "Enemy fall damage",
        value: s.enemyHp * (s.impact / 100),
      });
    }
    if (action === "skill") {
      packets.push(talentHit("Gale Blade", "skill", "Anemo", e.param1));
      facts.push(
        { label: "Faster C1 pull", value: c1 ? "Yes" : "No" },
        { label: "Hold stamina consumed", value: e.param2 * s.hold },
        { label: "Skill cooldown", value: e.param4, unit: "s" },
      );
    }
    if (casting) {
      packets.push(
        talentHit("Dandelion Breeze impact", "burst", "Anemo", q.param1),
      );
      facts.push(
        {
          label: "Activation healing per party member",
          value: (s.atk * q.param3 + q.param4) * healing,
        },
        { label: "Burst cooldown", value: q.param7, unit: "s" },
        { label: "Burst energy cost", value: q.param8 },
        {
          label: "Energy restored at cast",
          value: kit.talent("passive2").unlocked ? 0.2 * q.param8 : 0,
        },
      );
    }
    if (action === "boundary" && age >= 0 && age <= 10) {
      packets.push(
        talentHit("Field boundary damage", "burst", "Anemo", q.param2),
      );
    }
    if (action === "healing") {
      facts.push({
        label: "Active recipient healing per tick",
        value: recipient ? (s.atk * q.param5 + q.param6) * healing : 0,
      });
    }
    return {
      packets,
      buffs,
      facts,
      swirl:
        action === "swirl" ? absorbableElements[s.swirlElement - 1] : undefined,
    };
  },
};

export default jeanCombat;
