import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";

const attacks = physicalAttacks([[1], [2], [3, 4], [5]], 9, [6, 7]);
export default {
  stats: ["atk", "hp"],
  actions: {
    ...attacks.actions,
    skill: { label: "Shower touches enemy" },
    bounce: { label: "Shower touches ally" },
    burst: { label: "Radiant Psalter" },
    hit: { label: "Active ally normal hit" },
    freeze: { label: "Frozen triggered" },
    break: { label: "Shield broken by damage" },
    fall: { label: "Active character falls" },
  },
  fields: {
    age: ageField("Favonian Favor"),
    gained: countField("Total Benison gained this Burst", 0, 4),
    used: countField("Benison consumed this Burst", 0, 4),
    hits: countField("Previous normal hits toward next Benison", 0, 3),
    last: ageField("Previous A1 Frozen trigger"),
    strength: ageField("Previous C2 replacement on this recipient"),
    revive: ageField("Previous revival"),
    recipient: { label: "Recipient Max HP", initial: 16000, min: 1 },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];

    const packets = attacks.packets(action, n, facts);
    const cast = action === "burst";
    const duration = q.param4 + (kit.has(4) ? 3 : 0);
    const favor = cast || within(s.age, duration);
    if (action === "skill" || action === "bounce") {
      if (action === "skill")
        packets.push(
          talentHit("Sacramental Shower", "skill", "Hydro", e.param1),
        );
      else facts.push({ label: "Ally launched", value: "Yes" });
      facts.push(
        { label: "Cooldown", value: e.param2, unit: "s" },
        { label: "Maximum Showers", value: 1 },
      );
    }
    if (cast) {
      packets.push(talentHit("Radiant Psalter", "burst", "Hydro", q.param1));
      facts.push(
        { label: "Favor duration", value: duration, unit: "s" },
        { label: "Cooldown", value: q.param6, unit: "s" },
        { label: "Energy cost", value: q.param5 },
      );
    }
    if (s.used > s.gained) throw RangeError("Benison consumed exceeds gains");
    const normal = action === "hit" || packets[0]?.kind === "normal";
    const frozen =
      action === "freeze" &&
      kit.talent("passive1").unlocked &&
      !within(s.last, 8);
    const gained =
      favor && !cast
        ? Math.min(4 - s.gained, frozen ? 2 : normal && s.hits === 3 ? 1 : 0)
        : 0;
    const replace = favor && action === "break" && s.gained > s.used;
    const strength =
      kit.has(2) && (replace || within(s.strength, 12)) ? 0.25 : 0;
    const speed = favor
      ? (kit.talent("passive2").unlocked ? Math.min(20, s.hp / 2000) : 0) +
        (kit.has(6) ? 10 : 0)
      : 0;
    if (cast || replace) {
      const shield = (q.param3 * s.hp + q.param2) * (1 + strength);
      facts.push(
        { label: "Effective shield", value: shield },
        { label: "Against Hydro", value: 2.5 * shield },
      );
    }
    if (action === "fall")
      facts.push({
        label: "Revived HP",
        value: favor && kit.has(6) && !within(s.revive, 900) ? s.recipient : 0,
      });
    facts.push(
      {
        label: "Benison after action",
        value:
          favor && !cast ? s.gained + gained - s.used - Number(replace) : 0,
      },
      { label: "Energy restored", value: kit.has(1) ? 2.5 * gained : 0 },
      { label: "Shield Strength", value: strength * 100, unit: "%" },
      { label: "Active ATK speed bonus", value: speed, unit: "%" },
    );
    return { packets, facts };
  },
} satisfies CombatAdapter;
