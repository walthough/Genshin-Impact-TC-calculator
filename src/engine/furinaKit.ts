import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
const attacks = physicalAttacks(4, 7, [5]);
const members = ["usher", "chevalmarin", "crabaletta"];
export default {
  stats: ["atk", "hp", "baseHp", "healingBonus"],
  actions: {
    ...attacks.actions,
    skill: { label: "Salon Solitaire" },
    usher: { label: "Gentilhomme Usher" },
    chevalmarin: { label: "Surintendante Chevalmarin" },
    crabaletta: { label: "Mademoiselle Crabaletta" },
    singer: { label: "Singer healing tick" },
    burst: { label: "Let the People Rejoice" },
    overflow: { label: "Other healer overheals active character" },
    heal: { label: "C6 scheduled healing tick" },
  },
  fields: {
    pneuma: countField("Pneuma before action", 0, 1),
    blade: ageField("Last Surging Blade"),
    thorn: ageField("Last Spiritbreath Thorn"),
    salon: ageField("Salon cast"),
    eligible: countField("Nearby members above 50% HP at windup", 4, 4),
    revelry: ageField("Burst cast"),
    changes: {
      label: "Sum of absolute party HP changes since Burst through hit (%)",
      initial: 0,
      min: 0,
    },
    recipient: {
      label: "Recipient Max HP for overflow passive",
      initial: 16000,
      min: 1,
    },
    particle: ageField("Last Hydro particle from any Salon Member"),
    refund: ageField("Last C4 refund"),
    used: countField("Center of Attention triggers used", 0, 6),
    trigger: ageField("Last Center trigger"),
    remaining: {
      label: "C6 healing seconds left before action",
      initial: 0,
      min: 0,
      max: 17.4,
    },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [],
      packets = attacks.packets(action, n, facts);
    const cast = action === "burst",
      active = cast || within(s.revelry, q.param2);
    const points = active
      ? (kit.has(1) ? 150 : 0) + (cast ? 0 : s.changes) * (kit.has(2) ? 3.5 : 1)
      : 0;
    const fanfare = Math.min(points, q.param4 + (kit.has(1) ? 100 : 0));
    const increase = kit.has(2)
      ? Math.min(1.4, (points - fanfare) * 0.0035)
      : 0;
    const hp = s.hp + s.baseHp * increase,
      bonus = fanfare * q.param5,
      incoming = fanfare * q.param6,
      healing = 1 + s.healingBonus / 100 + incoming;
    const scale = kit.talent("passive2").unlocked ? Math.min(40, hp / 1000) : 0;
    const salon = within(s.salon, e.param2),
      pneuma = !!s.pneuma;
    const infusion = kit.has(6) && within(s.salon, 10) && s.used < 6;
    const proc =
      infusion &&
      packets.length > 0 &&
      action !== "collision" &&
      !within(s.trigger, 0.1);
    if (infusion)
      for (const p of packets) {
        p.element = "Hydro";
        p.additionalScaling = [
          { stat: "hp", coefficient: proc && pneuma ? 0.43 : 0.18 },
        ];
      }
    if (
      packets[0]?.kind === "normal" &&
      !(pneuma ? within(s.thorn, n.param11) : within(s.blade, n.param12))
    ) {
      const arkhe = talentHit(
        pneuma ? "Spiritbreath Thorn" : "Surging Blade",
        "normal",
        "Hydro",
        n.param10,
      );
      if (infusion)
        arkhe.additionalScaling = [{ stat: "hp", coefficient: 0.18 }];
      packets.push(arkhe);
    }
    if (action === "skill" && !pneuma)
      packets.push(talentHit("Ousia Bubble", "skill", "Hydro", e.param1, "hp"));
    if (cast)
      packets.push(talentHit("Revelry", "burst", "Hydro", q.param1, "hp"));
    const index = members.indexOf(action),
      attack = salon && !pneuma && index >= 0,
      sing = salon && pneuma && action === "singer";
    if (attack) {
      packets.push(
        talentHit(
          "Salon Member",
          "skill",
          "Hydro",
          e["param" + (3 + index)] * (1 + 0.1 * s.eligible),
          "hp",
        ),
      );
      facts.push({
        label: "Drain per eligible member",
        value: s.eligible ? 100 * e["param" + (6 + index)] : 0,
        unit: "% Max HP",
      });
    } else if (sing)
      facts.push({
        label: "Active healing",
        value: (hp * e.param9 + e.param10) * healing,
      });
    else if (index >= 0 || action === "singer")
      facts.push({ label: "Guest", value: "Absent or wrong alignment" });
    if (action === "overflow")
      facts.push({
        label: "Party healing per recipient every 2s for 4s",
        value: kit.talent("passive1").unlocked
          ? s.recipient * 0.02 * healing
          : 0,
      });
    const duration = kit.has(6) ? s.remaining + (proc && !pneuma ? 2.9 : 0) : 0;
    facts.push(
      {
        label: "Alignment after action",
        value: pneuma !== (action === "charged") ? "Pneuma" : "Ousia",
      },
      {
        label: "Salon time left",
        value: action === "skill" ? e.param2 : salon ? e.param2 - s.salon : 0,
        unit: "s",
      },
      {
        label: "Hydro particles",
        value: attack && !within(s.particle, 2.5) ? 1 : 0,
      },
      { label: "Fanfare", value: fanfare },
      { label: "Party DMG bonus", value: 100 * bonus, unit: "%" },
      { label: "Incoming healing bonus", value: 100 * incoming, unit: "%" },
      { label: "Max HP", value: hp },
      { label: "Singer interval reduction", value: scale * 0.4, unit: "%" },
      {
        label: "Energy restored",
        value: kit.has(4) && (attack || sing) && !within(s.refund, 5) ? 4 : 0,
      },
      {
        label: "Center triggers left",
        value:
          kit.has(6) && action === "skill"
            ? 6
            : infusion
              ? 6 - s.used - Number(proc)
              : 0,
      },
      {
        label: "Party drain",
        value: proc && pneuma ? 1 : 0,
        unit: "% current HP",
      },
      { label: "Party healing duration", value: duration, unit: "s" },
      {
        label: "C6 healing per second",
        value: duration > 0 ? 0.04 * hp * healing : 0,
      },
    );
    return {
      facts,
      packets,
      buffs: [
        kit.buff("combat3", {
          id: "fanfare",
          target: "team",
          effect: () => ({ modifiers: { extraBonus: bonus } }),
        }),
        kit.buff(2, {
          id: "overflow",
          target: "self",
          effect: () => ({ stats: { hpPct: increase } }),
        }),
        kit.buff("passive2", {
          id: "salon",
          target: "self",
          kind: "skill",
          when: () => attack,
          effect: () => ({ modifiers: { extraBonus: scale * 0.007 } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
