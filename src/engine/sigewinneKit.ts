import {
  ageField,
  aimedArrow,
  aimedFlight,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks(3, 4);
export default {
  stats: ["atk", "hp", "healingBonus"],
  actions: {
    ...attacks.actions,
    aim: { label: "Aimed shot" },
    charged: { label: "Hydro arrow" },
    mini: { label: "Mini-Stration Bubble" },
    skill: { label: "Blow Bubblebalm" },
    bounce: { label: "One bounce" },
    burst: { label: "Burst cast" },
    wave: { label: "One Burst wave" },
    drop: { label: "Collect one droplet" },
    clear: { label: "Clear own Bond" },
    rescue: { label: "Check active character for underwater rescue" },
    ally: { label: "Another character deals Skill damage" },
  },
  fields: {
    flight: aimedFlight,
    weakPoint: countField("Arrow weak point", 0, 1),
    tier: countField("Initial Hold tiers", 0, 2),
    index: { label: "Bounce number", initial: 1, min: 1, max: 8, step: 1 },
    weakEnemy: countField("Weaker target susceptible to imprisonment", 0, 1),
    underwater: countField("Active character underwater", 0, 1),
    activeMax: { label: "Active character Max HP", initial: 20000, min: 1 },
    activePercent: {
      label: "Active character HP (%)",
      initial: 100,
      min: 0,
      max: 100,
    },
    lastRescue: ageField("Last rescue trigger in party"),
    enemy: countField("Bounce connects", 1, 1),
    blade: ageField("Previous Blade"),
    rest: ageField("Skill cast"),
    stacks: countField("Remaining Convalescence", 0, 18),
    off: countField("Skill ally off field", 1, 1),
    partyBond: { label: "Combined Bonds before healing", initial: 0, min: 0 },
    cleared: { label: "Own Bond cleared (HP)", initial: 0, min: 0 },
    drops: countField("Droplets in Burst range", 0, 3),
    shred: ageField("Prior Bubblebalm or wave hit on target"),
    heal: ageField("Previous healing"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(action, n, "Physical"),
      facts: Fact[] = [];
    const cast = action === "skill",
      bounce = action === "bounce",
      burst = action === "burst",
      wave = action === "wave",
      c1 = kit.has(1);
    const max = c1 ? 8 : 5;
    const rest =
      kit.talent("passive1").unlocked && (cast || within(s.rest, 18));
    const quota = rest ? (cast ? 10 : s.stacks) : 0;
    if (quota > (c1 ? 18 : 10))
      throw new Error("Convalescence exceeds available stacks");
    const consume = action === "ally" && s.off && quota > 0;
    const flat = Math.min(35000, Math.max(0, s.hp - 30000)) * (c1 ? 0.1 : 0.08);
    if (action === "aim")
      packets.push(aimedArrow(s, "Aimed shot", "Physical", n.param7));
    if (action === "charged")
      packets.push(aimedArrow(s, "Hydro arrow", "Hydro", n.param8));
    if (action === "mini")
      packets.push(
        talentHit("Mini-Stration Bubble", "charged", "Hydro", n.param9),
      );
    if (cast)
      facts.push(
        { label: "Droplets created", value: 2 },
        { label: "Bounces", value: max },
        { label: "Cooldown", value: e.param9, unit: "s" },
      );
    if (action === "rescue") {
      const trigger =
        !!s.underwater && s.activePercent < 50 && !within(s.lastRescue, 20);
      facts.push(
        { label: "Rescue triggered", value: Number(trigger) },
        {
          label: "Active character base healing",
          value: trigger ? s.activeMax / 2 : 0,
        },
        { label: "Healing duration", value: trigger ? 2.5 : 0, unit: "s" },
        {
          label: "Active character all Elemental and Physical RES change",
          value: trigger ? -10 : 0,
          unit: "%",
        },
        {
          label: "New RES penalty duration",
          value: trigger ? 10 : 0,
          unit: "s",
        },
        {
          label: "Rescue cooldown remaining",
          value: trigger
            ? 20
            : within(s.lastRescue, 20)
              ? 20 - s.lastRescue
              : 0,
          unit: "s",
        },
      );
    }
    if (bounce) {
      if (s.index > max) throw new Error("Bubblebalm already expired");
      const tier = Math.max(0, s.tier - Math.max(0, s.index - (c1 ? 4 : 1)));
      const factor = 1 + 0.05 * tier;
      if (s.enemy) {
        packets.push(
          talentHit("Bubblebalm", "skill", "Hydro", factor * e.param1, "hp"),
        );
        if (!within(s.blade, e.param8))
          packets.push(
            talentHit("Surging Blade", "skill", "Hydro", e.param7, "hp"),
          );
      }
      const healing =
        1 +
        s.healingBonus / 100 +
        (kit.talent("passive2").unlocked
          ? Math.min(0.3, s.partyBond * 0.00003)
          : 0);
      facts.push(
        {
          label: "Target imprisoned until next bounce",
          value: Number(!!s.enemy && !!s.weakEnemy && tier > 0),
        },
        { label: "Tier on impact", value: tier },
        {
          label: "Other member healing",
          value: (s.hp * e.param2 + e.param3) * factor * healing,
        },
        {
          label: "Self healing",
          value: s.index === max ? s.hp * e.param4 * healing : 0,
        },
      );
    }
    if (burst)
      facts.push(
        {
          label: "Duration",
          value: q.param4 + (kit.has(4) ? 3 : 0),
          unit: "s",
        },
        { label: "Cooldown", value: q.param2, unit: "s" },
        { label: "Energy cost", value: q.param3 },
      );
    if (burst || action === "drop")
      facts.push({
        label: "Bond gained",
        value: (burst ? Math.min(2, s.drops) : 1) * s.hp * e.param6,
      });
    if (action === "clear")
      facts.push({
        label: "Energy restored",
        value: Math.min(e.param11, Math.floor(s.cleared * e.param10)),
      });
    if (wave)
      packets.push(talentHit("Syringe wave", "burst", "Hydro", q.param1, "hp"));
    const shred = kit.has(2) && within(s.shred, 8);
    if (kit.has(2) && (burst || cast))
      facts.push(
        { label: "Casting shield", value: 0.3 * s.hp },
        { label: "Against Hydro", value: 0.75 * s.hp },
      );
    facts.push(
      { label: "Ally Skill additive damage", value: consume ? flat : 0 },
      {
        label: "Stacks after event",
        value: Math.min(
          18,
          quota + Number(rest && bounce && c1) - Number(!!consume),
        ),
      },
      {
        label: "Hydro RES reduction after hit",
        value: shred || (kit.has(2) && (wave || (bounce && s.enemy))) ? 35 : 0,
        unit: "%",
      },
    );
    const hp = Math.min(50000, s.hp);
    return {
      packets,
      facts,
      buffs: [
        kit.buff("passive1", {
          id: "rest",
          target: "self",
          when: (c) => rest && c.element === "Hydro",
          effect: () => ({ modifiers: { extraBonus: 0.08 } }),
        }),
        kit.buff(2, {
          id: "shield",
          target: "team",
          // The Blade lands after the triggering Bubblebalm on this target.
          when: (c) =>
            c.element === "Hydro" &&
            (shred ||
              (bounce && !!s.enemy && c.kind === "skill" && c.kindIndex === 1)),
          effect: () => ({ modifiers: { resReduction: 0.35 } }),
        }),
        kit.buff(6, {
          id: "crit",
          target: "self",
          when: (c) => within(s.heal, 15) && c.kind === "burst",
          effect: () => ({
            stats: { critRate: hp * 0.000004, critDamage: hp * 0.000022 },
          }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
