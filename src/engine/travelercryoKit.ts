import {
  ageField,
  countField,
  talentHit,
  type CombatAdapter,
} from "./characterCombatDefinition";
import { swirlFields, swirlRadiance } from "./cryoRadiance";
import {
  travelerActions,
  travelerFields,
  travelerAttack,
} from "./travelerCombat";

export default {
  stats: ["atk", "baseAtk", "em"],
  actions: {
    ...travelerActions,
    skill: { label: "Ice Fog Piercer" },
    crystal: { label: "Periodic ice crystal" },
    coordinated: { label: "Crystal on Traveler attack hit" },
    burst: { label: "Frostbound Javelin" },
    glimmer: { label: "Other Stellar Glimmer damage by Traveler" },
  },
  fields: {
    ...travelerFields("Cryo"),
    field: countField("Inside Polestar Field (0 or 1)", 0, 1),
    applications: countField("Polestar applications"),
    ...swirlFields,
    starAge: ageField("Frostpierce Star age"),
    last: ageField("Last coordinated crystal"),
    glow: countField("Frostglow stacks", 0, 8),
    out: ageField("Continuous time out of combat"),
    energyAge: ageField("Last C1 Energy gain"),
    crystalAge: ageField("Previous C2 ice crystal hit"),
    enhanced: countField(
      "C2 recipient already triggered or dealt Stellar damage (0 or 1)",
      0,
      1,
    ),
    burstAge: ageField("Previous Burst age"),
    consumed: countField("Stacks spent on previous Burst", 0, 8),
    stellarBonus: {
      label: "Other Stellar reaction DMG Bonus (%)",
      initial: 0,
      min: 0,
    },
  },
  evaluate(kit, action, s) {
    const e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;

    const conduct = !!s.field;
    const swirl = !conduct && swirlRadiance(s);
    const duration = e.param4 * (kit.has(4) ? 1.25 : 1);
    const star = s.starAge >= 0 && s.starAge < duration;
    const infused = star && conduct && kit.talent("passive1").unlocked;
    const { packets, buffs, facts, special } = travelerAttack(
      "Cryo",
      kit,
      action,
      s,
      infused ? "Cryo" : "Physical",
    );
    const atk = s.atk + 0.2 * s.upgrade * s.resPyro * s.baseAtk;
    const em = kit.talent("passive2").unlocked ? Math.min(160, 0.08 * atk) : 0;
    const baseBonus = Math.min(0.07, 0.000035 * atk);
    const stacks = s.out >= 30 ? 0 : s.glow;
    const crystal =
      star &&
      (conduct
        ? action === "coordinated" && (s.last < 0 || s.last >= 0.2)
        : action === "crystal");
    const burst = action === "burst";
    if (infused && !special)
      for (const p of packets)
        p.additionalScaling = [{ stat: "atk", coefficient: 0.8 }];
    if (action === "skill") {
      packets.push(talentHit("Ice Fog Piercer", "skill", "Cryo", e.param1));
      facts.push(
        { label: "Skill cooldown", value: e.param3, unit: "s" },
        { label: "Star duration", value: duration, unit: "s" },
      );
    }
    if (crystal)
      packets.push(talentHit("Ice crystal", "skill", "Cryo", e.param2));
    if (burst) {
      const coefficient = conduct
        ? q.param8 + stacks * q.param9
        : swirl
          ? q.param10 + stacks * q.param11
          : q.param1 + stacks * q.param2;
      for (let i = 1; i <= q.param3 + (stacks === 8 ? q.param4 : 0); i++)
        packets.push(talentHit("Javelin " + i, "burst", "Cryo", coefficient));
      facts.push(
        { label: "Energy cost", value: q.param7 },
        { label: "Burst cooldown", value: q.param6, unit: "s" },
      );
    }
    const direct = (burst || special) && (conduct || swirl);
    if (direct)
      for (const p of packets) {
        p.label += conduct ? " · Stellar-Conduct" : " · Stellar Swirl";
        p.direct = {
          event: conduct
            ? {
                name: "Stellar-Conduct",
                element: "Cryo",
                applications: s.applications,
              }
            : { name: "Stellar Swirl", element: "Cryo" },
          baseBonus,
          reactionBonus: s.stellarBonus / 100,
        };
      }
    const energy =
      kit.has(1) &&
      (direct || action === "glimmer") &&
      (s.energyAge < 0 || s.energyAge >= 0.5);
    const age = crystal ? 0 : s.crystalAge;
    const activeEM =
      kit.has(2) && age >= 0 && age < 5 ? (s.enhanced ? 120 : 60) : 0;
    const allyBonus = kit.has(6)
      ? 5 *
        (burst ? stacks : s.burstAge >= 0 && s.burstAge < 15 ? s.consumed : 0)
      : 0;
    buffs.push(
      kit.buff("passive2", {
        id: "lucent-ice",
        target: "self",
        effect: () => ({ stats: { em } }),
      }),
      kit.buff(2, {
        id: "crystal-em",
        target: "active",
        duration: 5,
        events: age >= 0 ? [{ time: -age }] : [],
        effect: () => ({ stats: { em: activeEM } }),
      }),
    );
    facts.push(
      {
        label: "Radiance",
        value: conduct ? "Stellar-Conduct" : swirl ? "Stellar Swirl" : "None",
      },
      {
        label: "Frostglow after action",
        value: burst
          ? 0
          : Math.min(8, stacks + Number(crystal) + 2 * Number(special)),
      },
      { label: "Traveler EM gain from ATK", value: em },
      { label: "Stellar base damage bonus", value: 100 * baseBonus, unit: "%" },
      { label: "C1 Energy restored", value: energy ? 5 : 0 },
      { label: "Active character EM gain", value: activeEM },
      {
        label: "Other party members’ Stellar DMG bonus",
        value: allyBonus,
        unit: "%",
      },
    );
    return { packets, buffs, facts };
  },
} satisfies CombatAdapter;
