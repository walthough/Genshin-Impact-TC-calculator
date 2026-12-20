import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1, 1]], 5);

const ningguangCombat: CombatAdapter = {
  stats: ["atk", "hp"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged gem and Star Jades" },
    screen: { label: "Cast Jade Screen" },
    shatter: { label: "Jade Screen shatters" },
    burst: { label: "Starshatter" },
  },
  fields: {
    jades: countField("Star Jades held before attack", 0, 7),
    jadesHit: countField("Maximum Star Jades that hit this enemy", 7, 7),
    screenAge: ageField("Age of intact Jade Screen"),
    screenResetAge: ageField("Age of last successful C2 reset"),
    screenParticlesAge: ageField("Age of last Jade Screen particle generation"),
    crossedAge: ageField("Age of recipient crossing Jade Screen"),
    casterGems: countField(
      "Starshatter gems from Ningguang hitting this enemy",
      6,
      6,
    ),
    screenGems: countField(
      "Starshatter gems from Jade Screen hitting this enemy",
      6,
      6,
    ),
    nearScreen: countField(
      "Recipient or Burst cast is near the screen (0 or 1)",
      1,
      1,
    ),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters;
    const e = kit.talent("combat2").parameters;
    const q = kit.talent("combat3").parameters;
    const screen = s.screenAge >= 0 && s.screenAge < 30 && !!s.nearScreen;
    const held = Math.min(s.jades, kit.has(6) ? 7 : 3);
    const buffs = [
      kit.buff("passive2", {
        id: "ningguang-strategic-reserve",
        target: "self",
        element: "Geo",
        timing: "snapshot",
        duration: 10,
        events: s.crossedAge >= 0 ? [{ time: -s.crossedAge }] : [],
        effect: () => ({ modifiers: { extraBonus: 0.12 } }),
      }),
    ];
    const packets = attacks.packets(action, n, "Geo");
    const facts: Fact[] = [
      {
        label: "Elemental RES bonus for nearby characters",
        value: kit.has(4) && (screen || action === "screen") ? 10 : 0,
        unit: "%",
      },
    ];
    if (action === "n1") {
      facts.push(
        {
          label: "Normal Attack damage shape",
          value: kit.has(1) ? "Area" : "Single target",
        },
        {
          label: "Star Jades held after this attack",
          value: Math.max(held, Math.min(3, held + 1)),
        },
      );
    }
    if (action === "charged") {
      packets.push(talentHit("Charged gem", "charged", "Geo", n.param2));
      for (let i = 1; i <= Math.min(held, s.jadesHit); i++) {
        packets.push(talentHit("Star Jade " + i, "charged", "Geo", n.param3));
      }
      facts.push(
        {
          label: "Stamina cost",
          value: held && kit.talent("passive1").unlocked ? 0 : n.param4,
        },
        { label: "Star Jades released", value: held },
      );
    }
    if (action === "screen") {
      packets.push(talentHit("Jade Screen hit", "skill", "Geo", e.param2));
      facts.push(
        { label: "Jade Screen inherited HP", value: s.hp * e.param3 },
        { label: "Jade Screen cooldown", value: e.param4, unit: "s" },
        {
          label: "Jade Screen can generate particles on hit",
          value:
            s.screenParticlesAge < 0 || s.screenParticlesAge >= 6
              ? "Yes"
              : "No",
        },
      );
    }
    if (action === "burst") {
      for (let i = 1; i <= s.casterGems; i++) {
        packets.push(
          talentHit("Starshatter gem " + i, "burst", "Geo", q.param1),
        );
      }
      if (screen) {
        for (let i = 1; i <= s.screenGems; i++) {
          packets.push({
            ...talentHit("Jade Screen gem " + i, "burst", "Geo", q.param1),
            castAge: s.screenAge,
          });
        }
      }
      facts.push(
        { label: "Burst cooldown", value: q.param2, unit: "s" },
        { label: "Burst energy cost", value: q.param3 },
        { label: "Star Jades held after cast", value: kit.has(6) ? 7 : held },
      );
    }
    if (action === "shatter" || (action === "burst" && screen)) {
      facts.push({
        label: "C2 Skill cooldown reset",
        value:
          kit.has(2) && (s.screenResetAge < 0 || s.screenResetAge >= 6)
            ? "Yes"
            : "No",
      });
    }
    return { packets, buffs, facts };
  },
};

export default ningguangCombat;
