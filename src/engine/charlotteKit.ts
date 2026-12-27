import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = standardAttacks(3, 6);
export default {
  stats: ["baseAtk", "atk", "healingBonus"],
  actions: {
    ...attacks.actions,
    charged: { label: "Charged photo" },
    press: { label: "Tap Skill" },
    hold: { label: "Early hold release" },
    finish: { label: "Finisher Frame" },
    tick: { label: "Mark tick" },
    series: { label: "Focused Impression ticks at fixed stats" },
    defeat: { label: "Marked enemy defeated" },
    burst: { label: "Newsflash cast" },
    field: { label: "Newsflash damage tick" },
    heal: { label: "Newsflash active heal" },
    verify: { label: "Verification heal" },
    ally: { label: "Ally Normal or Charged hit" },
  },
  fields: {
    fontaine: countField("Fontainian teammates", 0, 3),
    other: countField("Other teammates", 0, 3),
    thorn: ageField("Previous Pneuma thorn"),
    lens: countField("Zoom Lens active (1 yes)", 0, 1),
    targets: countField("Enemies photographed", 1, 5),
    mark: ageField("Target mark age"),
    focused: countField("Focused Impression (1 yes)", 0, 1),
    hits: { label: "Observed Focused ticks", initial: 8, min: 8, max: 9, step: 1 },
    defeats: countField("Prior A1 triggers in last 12s", 0, 4),
    buff: ageField("C2 photo age"),
    prior: countField("Enemies in C2 photo", 0, 5),
    field: ageField("Newsflash age"),
    refunds: countField("Prior C4 refunds in last 20s", 0, 5),
    previous: ageField("Previous coordinated hit"),
    tick: {
      label: "Verification tick (every 2s)",
      initial: 1,
      min: 1,
      max: 3,
      step: 1,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    if (s.fontaine + s.other > 3) throw RangeError("At most three teammates");
    const facts: Fact[] = [];
    const packets = attacks.packets(action, n, "Cryo");
    if (action === "charged") {
      packets.push(talentHit("Charged", "charged", "Cryo", n.param4));
      if (!within(s.thorn, n.param10))
        packets.push(talentHit("Pneuma thorn", "charged", "Cryo", n.param9));
      facts.push({ label: "Stamina cost", value: n.param5 });
    }
    const finish = action === "finish",
      hold = finish || action === "hold",
      photo = action === "press" || hold;
    const focused = !!s.focused,
      marked = within(s.mark, focused ? e.param8 : e.param5);
    const a4 = kit.talent("passive2").unlocked;
    const healing = 1 + s.healingBonus / 100 + (a4 ? s.fontaine * 0.05 : 0);
    const field = within(s.field, q.param7);
    const percent = kit.has(2) ? Math.min(3, s.prior) * 0.1 : 0;
    const atk = s.atk + (within(s.buff, 12) ? s.baseAtk * percent : 0);
    if (photo) {
      if (hold && s.lens)
        facts.push({ label: "Zoom Lens", value: "Photography only" });
      else {
        if (s.targets)
          packets.push(
            talentHit("Photo", "skill", "Cryo", hold ? e.param2 : e.param1),
          );
        facts.push(
          {
            label: "Cooldown",
            value: finish ? e.param10 : e.param9,
            unit: "s",
          },
          {
            label: "Mark duration",
            value: s.targets ? (finish ? e.param8 : e.param5) : 0,
            unit: "s",
          },
          {
            label: "Tick interval",
            value: finish ? e.param7 : e.param4,
            unit: "s",
          },
          {
            label: "New ATK bonus",
            value: kit.has(2) ? 10 * Math.min(3, s.targets) : 0,
            unit: "%",
          },
        );
      }
    }
    if (action === "series")
      for (let i = 1; i <= s.hits; i++)
        packets.push(talentHit("Focused tick " + i, "skill", "Cryo", e.param6));
    if (action === "tick" && marked)
      packets.push(
        talentHit(
          focused ? "Focused Impression" : "Snappy Silhouette",
          "skill",
          "Cryo",
          focused ? e.param6 : e.param3,
        ),
      );
    if (action === "defeat")
      facts.push({
        label: "Skill cooldown reduction",
        value:
          focused && marked && kit.talent("passive1").unlocked && s.defeats < 4
            ? 2
            : 0,
        unit: "s",
      });
    const burst = action === "burst",
      pulse = action === "field" && field;
    if (burst) {
      packets.push(talentHit("Newsflash", "burst", "Cryo", q.param3));
      facts.push(
        {
          label: "Healing per party member",
          value: (q.param1 * atk + q.param2) * healing,
        },
        { label: "Duration", value: q.param7, unit: "s" },
        { label: "Cooldown", value: q.param8, unit: "s" },
        { label: "Energy cost", value: q.param9 },
      );
    }
    if (pulse) packets.push(talentHit("Kamera", "burst", "Cryo", q.param6));
    if (action === "heal" && field)
      facts.push({
        label: "Active healing",
        value: (q.param4 * atk + q.param5) * healing,
      });
    if (action === "verify" && kit.has(1))
      facts.push(
        { label: "Verification time", value: 2 * s.tick, unit: "s" },
        { label: "Verification healing", value: 0.8 * atk * healing },
      );
    const coordinated =
      kit.has(6) &&
      marked &&
      focused &&
      !within(s.previous, 6) &&
      (action === "ally" ||
        packets[0]?.kind === "normal" ||
        action === "charged");
    if (coordinated) {
      packets.push(talentHit("Coordinated photo", "burst", "Cryo", 1.8));
      facts.push({ label: "Active healing", value: 0.42 * atk * healing });
    }
    const eligible = marked && (burst || pulse || coordinated);
    facts.push(
      {
        label: "Energy restored",
        value: eligible && kit.has(4) && s.refunds < 5 ? 2 : 0,
      },
      {
        label: "Verification applied",
        value:
          kit.has(1) && (burst || coordinated || (action === "heal" && field))
            ? "Yes"
            : "No",
      },
    );
    return {
      packets,
      facts,
      castAge: pulse ? s.field : undefined,
      buffs: [
        kit.buff("passive2", {
          id: "diversity",
          target: "self",
          element: "Cryo",
          effect: () => ({ modifiers: { extraBonus: 0.05 * s.other } }),
        }),
        kit.buff(2, {
          id: "truth",
          target: "self",
          events: s.buff < 0 ? [] : [{ time: -s.buff }],
          duration: 12,
          timing: "snapshot",
          effect: () => ({ stats: { atk: s.baseAtk * percent } }),
        }),
        kit.buff(4, {
          id: "oversight",
          target: "self",
          kind: "burst",
          when: () => marked,
          effect: () => ({ modifiers: { extraBonus: 0.1 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
