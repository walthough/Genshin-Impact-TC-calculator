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
  stats: ["atk", "baseAtk", "hp", "baseHp", "hpPercent", "healingBonus"],
  actions: {
    ...travelerActions,
    tap: { label: "Tap Aquacrest Saber" },
    start: { label: "Begin hold" },
    dew: { label: "Dewdrop hit" },
    cost: { label: "Suffusion second" },
    release: { label: "Release hold" },
    pickup: { label: "Collect Sourcewater Droplet" },
    burst: { label: "One Rising Waters hit" },
  },
  fields: {
    ...travelerFields("Hydro"),
    spent: {
      label: "Total HP spent this hold via Suffusion",
      initial: 0,
      min: 0,
    },
    lastThorn: ageField("Last Spiritbreath Thorn"),
    generated: countField("Droplets generated this cast", 0, 4),
    lastDrop: ageField("Last Droplet created"),
    intact: countField("Aegis still protecting Traveler before Dewdrop", 1, 1),
    lastRestore: ageField("Last Aegis restoration"),
    allyHp: { label: "Lowest HP% ally Max HP", initial: 16000, min: 1 },
  },
  evaluate(kit, action, s) {
    const e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;

    const { packets, buffs, facts, hp } = travelerAttack(
      "Hydro",
      kit,
      action,
      s,
    );
    const high = s.hpPercent > 50;
    const a1 = kit.talent("passive1").unlocked;
    if (
      action === "start" ||
      action === "tap" ||
      (action === "dew" && (s.lastRestore < 0 || s.lastRestore >= 2))
    ) {
      if (action === "dew" && kit.has(4))
        facts.push({
          label: "Aegis after Dewdrop",
          value: s.intact ? "Restored" : "Redeployed",
        });
      const shield = kit.has(4) ? 0.1 * hp : 0;
      facts.push(
        { label: "New Aegis", value: shield },
        { label: "Against Hydro", value: 2.5 * shield },
      );
    }
    if (action === "start")
      facts.push({ label: "Maximum hold", value: e.param9, unit: "s" });
    if (action === "cost")
      facts.push({ label: "Suffusion cost", value: high ? hp * e.param5 : 0 });
    if (action === "dew") {
      packets.push({
        ...talentHit("Dewdrop", "skill", "Hydro", e.param1),
        additionalScaling: high ? [{ stat: "hp", coefficient: e.param6 }] : [],
      });
      facts.push({
        label: "Droplet created",
        value:
          a1 && s.generated < 4 && (s.lastDrop < 0 || s.lastDrop >= 1) ? 1 : 0,
      });
    }
    if (action === "tap" || action === "release") {
      const bonus =
        action === "release" && kit.talent("passive2").unlocked
          ? Math.min(5000, 0.45 * s.spent)
          : 0;
      packets.push({
        ...talentHit("Torrent Surge", "skill", "Hydro", e.param2),
        additionalScaling: [{ stat: "fixed", coefficient: bonus }],
      });
      if (s.lastThorn < 0 || s.lastThorn >= e.param4)
        packets.push(
          talentHit("Spiritbreath Thorn", "skill", "Hydro", e.param3),
        );
      facts.push({ label: "Skill cooldown", value: e.param8, unit: "s" });
    }
    if (action === "pickup") {
      const factor = 1 + s.healingBonus / 100;
      facts.push(
        { label: "Traveler healing", value: a1 ? 0.07 * hp * factor : 0 },
        { label: "Energy restored", value: a1 && kit.has(1) ? 2 : 0 },
        {
          label: "Ally healing",
          value: kit.has(6) ? 0.06 * s.allyHp * factor : 0,
        },
      );
    }
    if (action === "burst") {
      packets.push(talentHit("Rising Waters", "burst", "Hydro", q.param1));
      facts.push(
        {
          label: "Bubble duration",
          value: q.param2 + (kit.has(2) ? 3 : 0),
          unit: "s",
        },
        { label: "Movement speed", value: kit.has(2) ? 70 : 100, unit: "%" },
        { label: "Burst cooldown", value: q.param3, unit: "s" },
        { label: "Energy cost", value: q.param4 },
      );
    }
    return { packets, buffs, facts };
  },
} satisfies CombatAdapter;
