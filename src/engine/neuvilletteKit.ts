import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks(3, 11);
const reactions = {
  vaporize: "Vaporize",
  frozen: "Frozen",
  electro: "Electro-Charged or Lunar-Charged",
  bloom: "Bloom or Lunar-Bloom",
  swirl: "Hydro Swirl",
  crystal: "Hydro or Lunar-Crystallize",
};
export default {
  stats: ["atk", "hp", "hpPercent", "healingBonus"],
  actions: {
    ...attacks.actions,
    charged: { label: "Release incomplete Seal" },
    charge: { label: "Legal Evaluation" },
    beam: { label: "Equitable Judgment hit" },
    loss: { label: "Judgment HP drain tick" },
    absorb: { label: "C6 mid-beam Droplet" },
    heal: { label: "External healing received" },
    skill: { label: "Raging Waterfall" },
    burst: { label: "O Tides, I Have Returned" },
  },
  fields: {
    ...Object.fromEntries(
      Object.entries(reactions).map(([id, name]) => [
        id,
        ageField("Latest " + name + " on enemy"),
      ]),
    ),
    entry: ageField("Since taking the field"),
    drops: countField("Available Droplets absorbed while charging", 0, 3),
    dropAge: { label: "Age of selected Droplets (s)", initial: 0, min: 0 },
    elapsed: { label: "Judgment elapsed time (s)", initial: 0, min: 0 },
    extra: countField("Previous C6 extensions this beam"),
    last: ageField("Previous additional currents"),
    refund: ageField("Last C4 Droplet"),
    off: countField("Off field for external healing (1 yes)", 0, 1),
    thorn: ageField("Previous Pneuma thorn"),
    miss: countField("Skill missed (1 yes)", 0, 1),
    waterfalls: countField("Burst waterfalls hitting target", 2, 2),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(action, n, "Hydro"),
      facts: Fact[] = [];
    const stacks = kit.talent("passive1").unlocked
      ? Math.min(
          3,
          Object.keys(reactions).filter((key) => within(s[key], 30)).length +
            Number(kit.has(1) && within(s.entry, 30)),
        )
      : 0;
    const ratio = [1, 1.1, 1.25, 1.6][stacks];
    const hydro = kit.talent("passive2").unlocked
      ? Math.min(0.3, Math.max(0, s.hpPercent - 30) * 0.006)
      : 0;
    const duration = 3 + (kit.has(6) ? s.extra : 0),
      active = within(s.elapsed, duration);
    const beam = action === "beam" && active,
      charge = action === "charge",
      absorb = action === "absorb" && active && kit.has(6);
    const drops = within(s.dropAge, e.param3)
      ? charge
        ? s.drops
        : Number(absorb)
      : 0;
    const heal = drops * n.param7 * s.hp * (1 + s.healingBonus / 100);
    const onField = action !== "heal" || !s.off;
    const refund =
      kit.has(4) &&
      onField &&
      (drops > 0 || action === "heal") &&
      !within(s.refund, 4);
    let created = Number(refund);
    if (action === "charged") {
      packets.push(talentHit("Rupturing blast", "charged", "Hydro", n.param4));
      facts.push({ label: "Stamina cost", value: n.param6 });
    }
    if (charge || action === "absorb") {
      facts.push(
        { label: "Droplets absorbed", value: drops },
        { label: "Healing", value: heal },
        { label: "Instant Seal", value: charge && drops === 3 ? "Yes" : "No" },
      );
    }
    if (charge)
      facts.push({
        label: "Estimated first Judgment hit from charge start",
        value: [221, 162, 107, 9][drops],
        unit: "frames at 60 fps",
      });
    if (beam) {
      packets.push(
        talentHit(
          "Equitable Judgment",
          "charged",
          "Hydro",
          n.param5 * ratio,
          "hp",
        ),
      );
      if (kit.has(6) && !within(s.last, 2))
        for (let i = 1; i <= 2; i++)
          packets.push(
            talentHit("Current " + i, "charged", "Hydro", 0.1 * ratio, "hp"),
          );
      facts.push({ label: "Stamina cost", value: 0 });
    }
    if (action === "loss")
      facts.push(
        {
          label: "HP loss",
          value:
            s.elapsed >= n.param9 &&
            Number.isInteger(s.elapsed / n.param9) &&
            s.elapsed < duration &&
            s.hpPercent > 50
              ? s.hp * n.param8
              : 0,
        },
        { label: "Drain interval", value: n.param9, unit: "s" },
      );
    if (action === "skill") {
      if (!s.miss) {
        packets.push(
          talentHit("Raging Waterfall", "skill", "Hydro", e.param1, "hp"),
        );
        created += 3;
      }
      if (!within(s.thorn, e.param5))
        packets.push(talentHit("Pneuma thorn", "skill", "Hydro", e.param2));
      facts.push({ label: "Cooldown", value: e.param4, unit: "s" });
    }
    if (action === "burst") {
      packets.push(talentHit("Tides", "burst", "Hydro", q.param1, "hp"));
      for (let i = 1; i <= s.waterfalls; i++)
        packets.push(
          talentHit("Waterfall " + i, "burst", "Hydro", q.param2, "hp"),
        );
      created += 6;
      facts.push(
        { label: "Cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      );
    }
    facts.push(
      { label: "Past Draconic Glories", value: stacks },
      { label: "Hydro bonus", value: 100 * hydro, unit: "%" },
      { label: "New Droplets", value: created },
      { label: "Droplet duration", value: e.param3, unit: "s" },
      {
        label: "Judgment duration",
        value: charge ? 3 : duration + (absorb ? drops : 0),
        unit: "s",
      },
      {
        label: "Increased interruption resistance",
        value:
          kit.has(1) &&
          (charge || (active && ["beam", "absorb", "loss"].includes(action)))
            ? "Yes"
            : "No",
      },
    );
    return {
      packets,
      facts,
      onField,
      buffs: [
        kit.buff("passive2", {
          id: "discipline",
          target: "self",
          element: "Hydro",
          effect: () => ({ modifiers: { extraBonus: hydro } }),
        }),
        kit.buff(2, {
          id: "law",
          target: "self",
          kind: "charged",
          when: () => beam,
          effect: () => ({ stats: { critDamage: 0.14 * stacks } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
