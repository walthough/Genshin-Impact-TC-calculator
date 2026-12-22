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
const attacks = standardAttacks([[1], [2, 3], [4, 5], [6]], 9);
export default {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged ring" },
    skill: { label: "Dash and shield" },
    rings: { label: "Airborne ring throw" },
    restore: { label: "Active ally Normal hit" },
    burst: { label: "Lustrous Moonrise" },
    swirl: { label: "Lan Yan Swirl" },
  },
  fields: {
    absorbed: elementField("Dash absorption"),
    swirled: elementField("Swirl element"),
    contacts: countField("Hits per ring", 3, 3),
    shield: ageField("Shield cast"),
    reset: countField("Replacement shield reset C2 cooldown (observed)", 0, 1),
    restoreAge: ageField("Previous C2 restoration"),
    burstAge: ageField("Burst cast"),
    castAtk: { label: "Shield cast ATK (0 uses current)", initial: 0, min: 0 },
    remaining: {
      label: "Shield remaining (%)",
      initial: 100,
      min: 0,
      max: 100,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(action, n, "Anemo"),
      facts: Fact[] = [];
    const cast = action === "skill",
      burst = action === "burst",
      normal = action.startsWith("n") || action === "restore";
    const element = kit.talent("passive1").unlocked
      ? absorbableElements[s.absorbed - 1]
      : undefined;
    const a4 = kit.talent("passive2").unlocked;
    const buff = burst || within(s.burstAge, 12);
    if (action === "charged") {
      for (let i = 1; i <= 3; i++)
        packets.push(
          talentHit("Charged hit " + i, "charged", "Anemo", n.param7),
        );
      facts.push({ label: "Stamina cost", value: n.param8 });
    }
    if (cast)
      facts.push(
        { label: "Shield duration", value: e.param4, unit: "s" },
        { label: "Charge cooldown", value: e.param5, unit: "s" },
        { label: "Charges", value: kit.has(6) ? 2 : 1 },
      );
    if (cast || normal) {
      const max = (cast ? s.atk : s.castAtk || s.atk) * e.param2 + e.param3;
      const current = cast
        ? max
        : within(s.shield, e.param4)
          ? (max * s.remaining) / 100
          : 0;
      const priorShield = s.restoreAge > s.shield;
      const cooling = within(s.restoreAge, 2) && !(s.reset && priorShield);
      const restored =
        normal && kit.has(2) && current > 0 && !cooling
          ? Math.max(0, Math.min(max * 0.4, max - current))
          : 0;
      facts.push(
        { label: "Restored absorption", value: restored },
        { label: "Shield after event", value: current + restored },
        { label: "Efficient element", value: element ?? "Anemo" },
        {
          label: "Anemo absorption",
          value: (current + restored) * (element ? 1 : 2.5),
        },
        { label: "Matching absorption", value: (current + restored) * 2.5 },
      );
    }
    if (action === "rings") {
      const rings = element && kit.has(1) ? 2 : 1;
      for (let r = 1; r <= rings; r++)
        for (let j = 1; j <= s.contacts; j++) {
          const label = "Ring " + r + " hit " + j;
          packets.push({
            ...talentHit(label, "skill", "Anemo", e.param1),
            additionalScaling: [{ stat: "em", coefficient: a4 ? 3.09 : 0 }],
          });
          if (element)
            packets.push({
              ...talentHit(
                label + " conversion",
                "skill",
                element,
                e.param1 / 2,
              ),
              additionalScaling: [
                { stat: "em", coefficient: a4 ? 3.09 / 2 : 0 },
              ],
            });
        }
    }
    if (burst) {
      for (let i = 1; i <= 3; i++)
        packets.push({
          ...talentHit("Swallow Array " + i, "burst", "Anemo", q.param1),
          additionalScaling: [{ stat: "em", coefficient: a4 ? 7.74 : 0 }],
        });
      facts.push(
        { label: "Cooldown", value: q.param2, unit: "s" },
        { label: "Energy cost", value: q.param3 },
      );
    }
    facts.push({ label: "Party EM bonus", value: buff && kit.has(4) ? 60 : 0 });
    return {
      packets,
      facts,
      swirl: action === "swirl" ? absorbableElements[s.swirled - 1] : undefined,
      buffs: [
        kit.buff(4, {
          id: "moonrise",
          target: "team",
          when: () => buff,
          effect: () => ({ stats: { em: 60 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
