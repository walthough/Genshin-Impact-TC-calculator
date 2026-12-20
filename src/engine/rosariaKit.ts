import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2], [3, 3], [4], [5, 6]], 9);

const rosariaCombat: CombatAdapter = {
  stats: ["atk"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged attack" },
    skill: { label: "Ravaging Confession" },
    burst: { label: "Rites of Termination cast" },
    lance: { label: "Ice Lance pulse" },
  },
  fields: {
    fromBehind: countField("Skill lands behind the target (0 or 1)", 0, 1),
    skillCrit: countField("At least one Skill hit crits (0 or 1)", 0, 1),
    behindAge: ageField("Age of previous successful behind-target Skill"),
    critAge: ageField("Age of previous CRIT hit"),
    burstAge: ageField("Age of last Burst cast"),
    physicalShredAge: ageField("Age of last Burst hit on this opponent"),
    worldHour: {
      label: "Overworld time in hours (−1 in a domain)",
      initial: -1,
      min: -1,
      max: 24,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const behindAge = action === "skill" && s.fromBehind ? 0 : s.behindAge;
    const burstAge = action === "burst" ? 0 : s.burstAge;
    const behindAtCast =
      kit.talent("passive1").unlocked &&
      behindAge >= burstAge &&
      behindAge - burstAge < 5;
    const shared = Math.min(
      0.15,
      0.15 * (s.critRate / 100 + (behindAtCast ? 0.12 : 0)),
    );
    const duration = q.param4 + (kit.has(2) ? 4 : 0);
    const buffs = [
      kit.buff("passive1", {
        id: "rosaria-probationum",
        target: "self",
        duration: 5,
        timing: "snapshot",
        events: behindAge >= 0 ? [{ time: -behindAge }] : [],
        effect: () => ({ stats: { critRate: 0.12 } }),
      }),
      kit.buff("passive2", {
        id: "rosaria-shadow-samaritan",
        target: "allies",
        duration: 10,
        timing: "snapshot",
        events: burstAge >= 0 ? [{ time: -burstAge }] : [],
        effect: () => ({ stats: { critRate: shared } }),
      }),
      kit.buff(1, {
        id: "rosaria-revelation",
        target: "self",
        kind: "normal",
        duration: 4,
        events: s.critAge >= 0 ? [{ time: -s.critAge }] : [],
        effect: () => ({ modifiers: { extraBonus: 0.1 } }),
      }),
      kit.buff(6, {
        id: "rosaria-divine-retribution",
        target: "team",
        element: "Physical",
        duration: 10,
        events: s.physicalShredAge >= 0 ? [{ time: -s.physicalShredAge }] : [],
        effect: () => ({ modifiers: { resReduction: 0.2 } }),
      }),
    ];
    const packets = attacks.packets(action, n, "Physical");
    const facts: Fact[] = [
      {
        label: "Rosaria C1 Attack Speed bonus",
        value: kit.has(1) && s.critAge >= 0 && s.critAge < 4 ? 10 : 0,
        unit: "%",
      },
      {
        label: "Nearby allies’ current Burst CRIT Rate bonus",
        value:
          kit.talent("passive2").unlocked && burstAge >= 0 && burstAge < 10
            ? 100 * shared
            : 0,
        unit: "%",
      },
      {
        label: "Party movement speed bonus",
        value:
          s.worldHour >= 18 || (s.worldHour >= 0 && s.worldHour < 6) ? 10 : 0,
        unit: "%",
      },
    ];
    if (action === "charged") {
      packets.push(
        talentHit("Charged thrust", "charged", "Physical", n.param7),
      );
      facts.push({ label: "Stamina cost", value: n.param8 });
    }
    if (action === "skill") {
      packets.push(
        talentHit("First Skill strike", "skill", "Cryo", e.param1),
        talentHit("Second Skill strike", "skill", "Cryo", e.param2),
      );
      facts.push(
        { label: "Skill cooldown", value: e.param3, unit: "s" },
        {
          label: "Energy gained from a CRIT hit",
          value: kit.has(4) && s.skillCrit ? 5 : 0,
        },
      );
    }
    if (action === "burst") {
      packets.push(
        talentHit("Weapon swing", "burst", "Cryo", q.param1),
        talentHit("Ice Lance impact", "burst", "Cryo", q.param2),
      );
      facts.push(
        { label: "Burst cooldown", value: q.param5, unit: "s" },
        { label: "Burst energy cost", value: q.param6 },
        { label: "Ice Lance duration", value: duration, unit: "s" },
      );
    }
    if (action === "lance" && burstAge > 0 && burstAge <= duration) {
      packets.push(talentHit("Ice Lance pulse", "burst", "Cryo", q.param3));
    }
    if (
      (action === "lance" || action === "burst") &&
      packets.length &&
      kit.has(6)
    ) {
      facts.push({
        label: "Physical RES reduction applied by this hit",
        value: 20,
        unit: "%",
      });
    }
    return {
      packets,
      facts,
      buffs,
      castAge: action === "lance" && burstAge >= 0 ? burstAge : undefined,
    };
  },
};

export default rosariaCombat;
