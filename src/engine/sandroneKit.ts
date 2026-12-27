import {
  ageField,
  countField,
  standardAttacks,
  talentHit,
  within,
  type CombatAdapter,
} from "./characterCombatDefinition";
import { radiance, radianceFields } from "./cryoRadiance";
const attacks = standardAttacks(3, 8);
export default {
  stats: ["atk", "em"],
  actions: {
    ...attacks.actions,
    sweep: { label: "Sweeping fire" },
    beam: { label: "Condensed beam" },
    overdrive: { label: "Overdrive shot" },
    skill: { label: "Hover and Prism Shots" },
    burst: { label: "Bombardment and ray" },
    repair: { label: "Power loss outside Decoding" },
  },
  fields: {
    ...radianceFields,
    power: { label: "Decoding Power", initial: 0, min: 0, max: 100 },
    hot: countField("Already in Overdrive", 0, 1),
    gain: { label: "Unmodified power gained this attack", initial: 0, min: 0 },
    lost: { label: "Observed power loss during Hover or repair", initial: 0, min: 0 },
    partial: {
      label: "Previous loss toward next stack",
      initial: 0,
      min: 0,
      max: 9.999,
    },
    beams: countField("Previous beams this Decoding"),
    tactics: countField("Refined Tactics", 0, 10),
    last: ageField("Tactics gain"),
    near: countField("Enemy in range", 1, 1),
    cannon: ageField("Last coordinated cannon"),
    extras: countField("Connected cluster extras", 4, 4),
    sprint: ageField("Hover sprint duration"),
    away: countField("Repair off-field", 0, 1),
  },
  evaluate(kit, a, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const packets = attacks.packets(a, n, "Physical");
    const hot = s.power === 100 || (!!s.hot && s.power >= 50);
    const beam = !hot && a === "beam",
      decoding = beam || (!hot && a === "sweep");
    const bonus = kit.has(1) && decoding ? 0.3 : 0;
    const r = radiance(s, s.atk, bonus, kit.has(6) ? 0.2 : 0);
    const a1 = kit.talent("passive1").unlocked,
      stacks = a1 && within(s.last, 60) ? s.tactics : 0;
    const spend = a === "burst" && r.active ? stacks : 0;
    const loss = a === "repair" || a === "skill" ? Math.min(s.power, s.lost) : 0;
    const power = Math.min(
      100,
      s.power - loss + (decoding ? s.gain * (kit.has(1) ? 0.5 : 1) : 0),
    );
    const em = kit.talent("passive2").unlocked
      ? Math.min(160, 0.08 * s.atk)
      : 0;
    const crit = beam && r.active ? 0.4 + 0.2 * Math.min(3, s.beams) : 0;
    if (decoding && !beam)
      packets.push(talentHit("Sweep", "charged", "Cryo", n.param4));
    if (a === "overdrive" && hot)
      packets.push(talentHit("Overdrive", "charged", "Cryo", n.param7));
    if (beam) {
      packets.push(
        r.active
          ? r.hit("Beam", n.param6, n.param11)
          : talentHit("Beam", "charged", "Cryo", n.param5),
      );
      if (kit.has(6) && s.beams >= 3)
        for (let i = 1; i <= s.extras; i++)
          packets.push(
            r.active
              ? r.hit("Cluster " + i, 0.8, 1.2)
              : talentHit("Cluster " + i, "charged", "Cryo", 1),
          );
    }
    if (a === "skill" && s.near) {
      const mult = a1 && s.power > 50 ? 4 : 1;
      packets.push(
        talentHit("Prism 1", "skill", "Cryo", e.param1),
        r.active
          ? r.hit("Prism 2", mult * e.param2, mult * e.param4)
          : talentHit("Prism 2", "skill", "Cryo", e.param1),
      );
    }
    if (a === "burst") {
      for (let i = 1; i <= 3; i++)
        packets.push(talentHit("Bombardment " + i, "burst", "Cryo", q.param1));
      const mult = 1 + 0.1 * spend;
      packets.push(
        r.active
          ? r.hit("Ray", q.param3 * mult, q.param6 * mult)
          : talentHit("Ray", "burst", "Cryo", q.param2),
      );
    }
    const beamHits = beam ? packets.length : 0;
    if (kit.has(4) && packets.some((p) => p.direct) && !within(s.cannon, 4))
      packets.push(r.hit("Coordinated cannon", 1.25, 1.875));
    return {
      packets,
      onField: a !== "repair" || !s.away,
      facts: [
        ...r.facts,
        { label: "Power after action", value: power },
        {
          label: "Power Overdrive",
          value: Number(power === 100 || (hot && power >= 50)),
        },
        {
          label: "Passive cooling rate",
          value: a === "repair" && s.away ? 300 : 100,
          unit: "%",
        },
        {
          label: "Refined Tactics remaining",
          value: a1
            ? Math.min(10, stacks - spend + Math.floor((loss + s.partial) / 10))
            : 0,
        },
        {
          label: "Loss toward next stack",
          value: a1 ? (loss + s.partial) % 10 : 0,
        },
        { label: "Bonus EM", value: em },
        { label: "Party Stellar bonus", value: 100 * bonus, unit: "%" },
        {
          label: "Hover sprint stamina",
          value:
            a === "skill" && s.sprint >= 0
              ? 10 + 15 * Math.min(s.sprint, 6)
              : 0,
        },
        { label: "Skill cooldown", value: e.param3, unit: "s" },
        { label: "Burst cooldown", value: q.param4, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      ],
      buffs: [
        kit.buff("passive2", {
          id: "fagio",
          target: "self",
          effect: () => ({ stats: { em } }),
        }),
        kit.buff(2, {
          id: "beam",
          target: "self",
          when: ({ kindIndex }) => (kindIndex ?? 0) < beamHits,
          effect: () => ({ stats: { critDamage: crit } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
