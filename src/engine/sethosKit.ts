import {
  aimedFlight,
  aimedArrow,
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = standardAttacks([[1], [2, 3], [4]], 9);
export default {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    aim: { label: "Aimed Shot" },
    charge: { label: "Charge level 1" },
    shadow: { label: "Shadowpiercing Shot" },
    skill: { label: "Thundering Sands" },
    burst: { label: "Twilight Shadowpiercer" },
  },
  fields: {
    flight: aimedFlight,
    weakPoint: countField("Arrow hits weak point (0 or 1)", 0, 1),
    burstAge: ageField("Uninterrupted Meditation"),
    energy: { label: "Energy at aim start", initial: 20, min: 0, max: 60 },
    sandAge: ageField("First empowered Shadowpiercing hit"),
    hits: countField("Empowered hits this cycle", 0, 4),
    reaction: countField("Skill triggers listed reaction (0 or 1)", 0, 1),
    stack1: ageField("First C2 trigger"),
    stack2: ageField("Second C2 trigger"),
    multi: ageField("Prior C4 multi-target hit"),
    targets: countField("Targets per Shadowpiercing Shot or Dusk Bolt", 1),
    refund: ageField("Last C6 refund"),
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const active = within(s.burstAge, q.param2);
    const packets = attacks.packets(action, n, "Physical");
    const dusk = active && packets[0]?.kind === "normal";
    if (dusk && !s.targets) packets.length = 0;
    if (dusk)
      for (const p of packets) {
        p.kind = "charged";
        p.element = "Electro";
        p.additionalScaling = [{ stat: "em", coefficient: q.param1 }];
      }
    const shadow = action === "shadow" && !active;
    let spent = 0;
    if (["aim", "charge", "shadow"].includes(action)) {
      if (active)
        facts.push({ label: "Aiming", value: "Disabled during Meditation" });
      else {
        const tally = kit.talent("passive1").unlocked
          ? Math.min(s.energy, 20)
          : 0;
        spent = shadow ? tally : action === "charge" ? tally * 0.5 : 0;
        if (shadow) {
          const sand =
            kit.talent("passive2").unlocked &&
            (s.sandAge < 0 || s.sandAge >= 15 || (s.sandAge < 5 && s.hits < 4));
          if (s.targets)
            packets.push({
              ...talentHit("Shadowpiercing", "charged", "Electro", n.param7),
              guaranteedCrit: !!s.weakPoint,
              additionalScaling: [
                { stat: "em", coefficient: n.param8 + (sand ? 7 : 0) },
              ],
            });
          facts.push(
            {
              label: "Charge time",
              value: Math.max(0.3, 6 - 0.285 * tally),
              unit: "s",
            },
            {
              label: "Energy refunded",
              value:
                kit.has(6) && s.targets && !within(s.refund, 15) ? spent : 0,
            },
          );
        } else
          packets.push(
            aimedArrow(
              s,
              "Aimed Shot",
              action === "aim" ? "Physical" : "Electro",
              action === "aim" ? n.param5 : n.param6,
            ),
          );
        facts.push({ label: "Energy spent", value: spent });
      }
    }
    if (action === "skill") {
      packets.push(talentHit("Thundering Sands", "skill", "Electro", e.param1));
      facts.push(
        { label: "Energy restored", value: s.reaction ? e.param2 : 0 },
        { label: "Cooldown", value: e.param3, unit: "s" },
      );
    }
    if (action === "burst")
      facts.push(
        { label: "Duration", value: q.param2, unit: "s" },
        { label: "Cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      );
    const trigger =
      spent > 0 || action === "burst" || (action === "skill" && !!s.reaction);
    const prior = Number(within(s.stack1, 10)) + Number(within(s.stack2, 10));
    const after = Math.min(2, prior + Number(trigger));
    const multi = within(s.multi, 10);
    facts.push(
      { label: "C2 stacks after action", value: kit.has(2) ? after : 0 },
      {
        label: "Party EM after action",
        value:
          kit.has(4) && (multi || ((dusk || shadow) && s.targets >= 2))
            ? 80
            : 0,
      },
    );
    return {
      packets,
      facts,
      buffs: [
        kit.buff(1, {
          id: "sealed",
          target: "self",
          when: () => shadow,
          effect: () => ({ stats: { critRate: 0.15 } }),
        }),
        kit.buff(2, {
          id: "papyrus",
          target: "self",
          element: "Electro",
          effect: () => ({
            modifiers: { extraBonus: 0.15 * (spent > 0 ? after : prior) },
          }),
        }),
        kit.buff(4, {
          id: "plumage",
          target: "team",
          when: () => multi,
          effect: () => ({ stats: { em: 80 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
