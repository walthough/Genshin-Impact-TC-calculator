import {
  ageField,
  countField,
  talentHit,
  type CombatAdapter,
} from "./characterCombatDefinition";
import {
  travelerActions,
  travelerFields,
  travelerAttack,
} from "./travelerCombat";

export default {
  stats: ["atk", "baseAtk"],
  actions: {
    ...travelerActions,
    skill: { label: "Starfell Sword" },
    destroy: { label: "Meteorite destroyed" },
    burst: { label: "Wake of Earth" },
  },
  fields: {
    ...travelerFields("Geo"),
    lumine: countField("Lumine hit order (0 Aether, 1 Lumine)", 0, 1),
    wallAge: ageField("Existing Wake of Earth at hit"),
    inside: countField("Inside prior wall radius (0 or 1)", 1, 1),
    meteorAge: ageField("Meteorite at destruction"),
    targets: countField("Distinct enemies struck by Burst", 1),
  },
  evaluate(kit, action, s) {
    const e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;

    const { packets, facts, buffs, special } = travelerAttack(
      "Geo",
      kit,
      action,
      s,
    );
    const meteor = e.param2 + (kit.has(6) ? 10 : 0),
      wall = q.param2 + (kit.has(6) ? 5 : 0);
    if (action === "n5" && kit.talent("passive2").unlocked)
      packets.splice(s.lumine, 0, talentHit("Collapse", "normal", "Geo", 0.6));
    if (action === "skill") {
      packets.push(talentHit("Starfell Sword", "skill", "Geo", e.param1));
      facts.push(
        {
          label: "Skill cooldown",
          value: e.param3 - (kit.talent("passive1").unlocked ? 2 : 0),
          unit: "s",
        },
        { label: "Meteorite duration", value: meteor, unit: "s" },
      );
    }
    if (
      action === "destroy" &&
      kit.has(2) &&
      s.meteorAge > 0 &&
      s.meteorAge <= meteor
    )
      packets.push({
        ...talentHit("Rockcore Meltdown", "skill", "Geo", e.param1),
        castAge: s.meteorAge,
      });
    if (action === "burst") {
      if (s.targets)
        for (let i = 1; i <= 4; i++)
          packets.push(talentHit("Shockwave " + i, "burst", "Geo", q.param1));
      facts.push(
        { label: "Stonewall duration", value: wall, unit: "s" },
        {
          label: "Energy restored",
          value: kit.has(4) ? 5 * Math.min(5, s.targets) : 0,
        },
        { label: "Burst cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      );
    }
    buffs.push(
      kit.buff(1, {
        id: "invincible-wall",
        target: "active",
        timing: "snapshot",
        duration: wall,
        events: s.inside && s.wallAge >= 0 ? [{ time: -s.wallAge }] : [],
        effect: () => ({ stats: { critRate: 0.1 } }),
      }),
    );
    facts.push(
      {
        label: "Increased interruption resistance",
        value:
          kit.has(1) && s.inside && s.wallAge >= 0 && s.wallAge < wall
            ? "Yes"
            : "No",
      },
      {
        label: "Party Shield Strength after action",
        value:
          special || (s.upgrade && s.specialAge >= 0 && s.specialAge < 15)
            ? 20
            : 0,
        unit: "%",
      },
    );
    return { packets, facts, buffs };
  },
} satisfies CombatAdapter;
