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

const attacks = standardAttacks([[1], [2], [3], [4, 5, 6], [7]], 10);

const heizouCombat: CombatAdapter = {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Heartstopper Strike" },
    burst: { label: "Windmuster Kick" },
    swirl: { label: "Heizou-owned Swirl" },
    swap: { label: "Switch to Heizou" },
  },
  fields: {
    stacks: countField("Declension stacks before this action", 0, 4),
    stackAge: ageField("Age of active Declension state"),
    holdToFull: countField(
      "Heartstopper charge reaches full before release (0 or 1)",
      0,
      1,
    ),
    swirlElement: elementField("Element of successful Swirl"),
    stellar: countField("Stellar Swirl occurred instead (0 or 1)", 0, 1),
    lastSwirlAge: ageField("Age of last A1 Declension gain"),
    triggerEligible: countField(
      "This reaction grants A1 Declension (0 or 1)",
      1,
      1,
    ),
    previousSwapAge: ageField("Age of previous successful C1 switch trigger"),
    skillHitAge: ageField("Age of previous successful Heartstopper hit"),
    onField: countField("Heizou is on field (0 or 1)", 1, 1),
    irisElement: elementField("Windmuster Iris element this target is hit by"),
    irisHits: countField("Matching Iris explosions hitting this target", 1, 4),
    irisTriggers: countField(
      "Total Windmuster Iris explosions this Burst",
      0,
      4,
    ),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const swirl =
      action === "swirl" && !s.stellar
        ? absorbableElements[s.swirlElement - 1]
        : undefined;
    const swap =
      action === "swap" &&
      kit.has(1) &&
      (s.previousSwapAge < 0 || s.previousSwapAge >= 10);
    const currentStacks =
      action === "skill" && s.holdToFull
        ? 4
        : s.stackAge >= 0 && s.stackAge < e.param5
          ? s.stacks
          : 0;
    const stackFromSwirl =
      action === "swirl" &&
      (swirl || !!s.stellar) &&
      s.onField &&
      s.triggerEligible &&
      kit.talent("passive1").unlocked &&
      (s.lastSwirlAge < 0 || s.lastSwirlAge >= 0.1);
    const skillAge = action === "skill" ? 0 : s.skillHitAge;
    const buffs = [
      kit.buff("passive2", {
        id: "heizou-penetrative-reasoning",
        target: "allies",
        duration: 10,
        events: skillAge >= 0 ? [{ time: -skillAge }] : [],
        effect: () => ({ stats: { em: 80 } }),
      }),
      kit.buff(6, {
        id: "heizou-curious-casebook",
        target: "self",
        kind: "skill",
        effect: () => ({
          stats: {
            critRate: 0.04 * currentStacks,
            critDamage: currentStacks === 4 ? 0.32 : 0,
          },
        }),
      }),
    ];
    const packets = attacks.packets(action, n, "Anemo");
    const facts: Fact[] = [
      { label: "Party sprint stamina reduction", value: 20, unit: "%" },
      {
        label: "C1 Normal Attack speed bonus",
        value:
          kit.has(1) &&
          (swap || (s.previousSwapAge >= 0 && s.previousSwapAge < 5))
            ? 15
            : 0,
        unit: "%",
      },
    ];
    if (action === "swirl" || action === "swap") {
      facts.push({
        label: "Declension stacks after action",
        value: Math.min(4, currentStacks + Number(!!(swap || stackFromSwirl))),
      });
    }
    if (action === "charged") {
      packets.push(talentHit("Charged kick", "charged", "Anemo", n.param8));
      facts.push({ label: "Stamina cost", value: n.param9 });
    }
    if (action === "skill") {
      const ratio =
        e.param1 +
        e.param2 * currentStacks +
        (currentStacks === 4 ? e.param3 : 0);
      packets.push(talentHit("Heartstopper Strike", "skill", "Anemo", ratio));
      facts.push(
        { label: "Declension stacks consumed", value: currentStacks },
        { label: "Skill cooldown", value: e.param4, unit: "s" },
      );
    }
    if (action === "burst") {
      packets.push(talentHit("Vacuum Slugger", "burst", "Anemo", q.param1));
      const iris = absorbableElements[s.irisElement - 1];
      if (iris) {
        for (let i = 1; i <= Math.min(s.irisHits, s.irisTriggers); i++) {
          packets.push(
            talentHit("Windmuster Iris " + i, "burst", iris, q.param2),
          );
        }
      }
      facts.push(
        { label: "Enhanced Windtunnel pull", value: kit.has(2) ? "Yes" : "No" },
        {
          label: "Energy restored by Iris explosions",
          value:
            kit.has(4) && s.irisTriggers > 0
              ? 9 + 1.5 * (s.irisTriggers - 1)
              : 0,
        },
        { label: "Burst cooldown", value: q.param3, unit: "s" },
        { label: "Burst energy cost", value: q.param4 },
      );
    }
    return { packets, facts, buffs, swirl, onField: !!s.onField };
  },
};

export default heizouCombat;
