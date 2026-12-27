import {
  ageField,
  countField,
  physicalAttacks,
  talentHit,
  within,
  type CombatAdapter,
  type Fact,
} from "./characterCombatDefinition";
import { directDamage } from "./advanced";
import { calculatePacket } from "./transformative";

const attacks = physicalAttacks(3, 7, [4, 5]);
export default {
  stats: ["atk", "hp", "em"],
  actions: {
    ...attacks.actions,
    skill: { label: "Start Pirouette" },
    wheel: { label: "Whirling step" },
    burst: { label: "Lotus of Distant Waters" },
    aeon: { label: "Lingering Aeon on marked enemy" },
    core: { label: "One party Bloom" },
    lunar: { label: "Teammate direct Lunar-Bloom hit" },
    dendro: { label: "Party member hit by Dendro" },
  },
  fields: {
    pirouette: ageField("Uninterrupted Pirouette age"),
    step: {
      label: "Current Pirouette step",
      initial: 1,
      min: 1,
      max: 3,
      step: 1,
    },
    prayer: ageField("Uninterrupted Lunar Prayer age"),
    aura: ageField("Since Water Wheel"),
    valid: countField("Only Hydro and Dendro, both present (1 yes)", 1, 1),
    bounty: ageField("Since qualifying Pirouette completion"),
    mastery: ageField("Since qualifying Dendro hit"),
    hydro: ageField("Since qualifying Hydro damage to target"),
    bloom: ageField("Since qualifying Bloom or Lunar-Bloom damage to target"),
    third: ageField("Since third Pirouette step hit"),
    miss: countField("Dance step misses (1 yes)", 0, 1),
    ally: countField("Core created by teammate (1 yes)", 0, 1),
    allyLevel: {
      label: "Teammate level",
      initial: 90,
      min: 1,
      max: 100,
      step: 1,
    },
    allyEm: { label: "Teammate EM before Bounty", initial: 0, min: 0 },
    lunarBase: {
      label: "Teammate Lunar-Bloom talent damage before bonuses",
      initial: 0,
      min: 0,
    },
    lunarBaseBonus: { label: "Lunar-Bloom base bonus (%)", initial: 0, min: 0 },
    lunarFlat: { label: "Lunar-Bloom additive damage", initial: 0, min: 0 },
    lunarElevation: { label: "Lunar-Bloom elevation (%)", initial: 0, min: 0 },
    lunarBonus: {
      label: "Teammate Lunar-Bloom reaction bonus (%)",
      initial: 0,
      min: 0,
    },
    lunarRate: {
      label: "Teammate Lunar-Bloom CRIT Rate (%)",
      initial: 5,
      min: 0,
    },
    lunarCrit: {
      label: "Teammate Lunar-Bloom CRIT DMG (%)",
      initial: 50,
      min: 0,
    },
    extra: { label: "Other Bloom bonus (%)", initial: 0, min: 0 },
  },
  evaluate(kit, action, s) {
    const n = kit.talent("combat1").parameters,
      e = kit.talent("combat2").parameters,
      q = kit.talent("combat3").parameters;
    const facts: Fact[] = [];
    const dancing = within(s.pirouette, e.param11),
      prayer = within(s.prayer, e.param10);
    if (dancing && prayer)
      throw RangeError("Pirouette and Lunar Prayer cannot overlap");
    const normal = ["n1", "n2", "n3"].indexOf(action) + 1;
    const sword = normal > 0 && (dancing || prayer),
      wheel = action === "wheel" && dancing;
    const step = dancing ? s.step : normal;
    const finish = (sword || wheel) && dancing && step === 3;
    const illusion = sword && step === 3;
    const blocked =
      (action === "charged" && (dancing || prayer)) ||
      (action === "wheel" && !dancing);
    const packets = attacks.packets(sword || blocked ? "" : action, n, facts);
    if (blocked)
      facts.push({
        label: "Attack availability",
        value: "Unavailable in current stance",
      });
    if (sword || wheel) {
      const param = (sword ? [6, 7, 4] : [2, 3, 5])[step - 1];
      if (!s.miss)
        packets.push(
          talentHit(
            illusion
              ? "Luminous Illusion"
              : wheel && finish
                ? "Water Wheel"
                : sword
                  ? "Sword Dance"
                  : "Whirling Steps",
            "skill",
            "Hydro",
            e["param" + param],
            "hp",
          ),
        );
      if (finish && sword)
        facts.push({
          label: "Lunar Prayer duration",
          value: e.param10,
          unit: "s",
        });
    }
    if (action === "skill") {
      packets.push(talentHit("Pirouette", "skill", "Hydro", e.param1, "hp"));
      facts.push(
        { label: "Cooldown", value: e.param9, unit: "s" },
        { label: "Pirouette duration", value: e.param11, unit: "s" },
      );
    }
    if (action === "burst" || action === "aeon") {
      const first = action === "burst";
      packets.push(
        talentHit(
          first ? "Lotus" : "Lingering Aeon",
          "burst",
          "Hydro",
          first ? q.param1 : q.param2,
          "hp",
        ),
      );
      if (first)
        facts.push(
          { label: "Cooldown", value: q.param3, unit: "s" },
          { label: "Energy cost", value: q.param4 },
        );
    }
    const a1 = kit.talent("passive1").unlocked;
    const bounty = a1 && !!s.valid && (finish || within(s.bounty, 30));
    const em =
      a1 && ((bounty && action === "dendro") || within(s.mastery, 10))
        ? 100
        : 0;
    const bonus =
      bounty && kit.talent("passive2").unlocked
        ? Math.min(4, Math.max(0, s.hp - 30000) * 0.00009)
        : 0;
    const aura = e.param8 + (kit.has(1) ? 6 : 0);
    const shred = (age: number) =>
      kit.has(2) && a1 && within(age, 10) ? 0.35 : 0;
    const crit = Math.min(50000, s.hp) * 0.000006;
    facts.push(
      {
        label: "Tranquility Aura remaining",
        value:
          finish && wheel ? aura : within(s.aura, aura) ? aura - s.aura : 0,
        unit: "s",
      },
      {
        label: "Bountiful Cores",
        value: bounty ? "Yes, no Hyperbloom or Burgeon" : "No",
      },
      { label: "Party EM bonus", value: em },
      { label: "Bountiful Core bonus", value: 100 * bonus, unit: "%" },
      {
        label: "Energy restored",
        value: kit.has(4) && finish && !s.miss ? 15 : 0,
      },
      { label: "Hydro RES reduction", value: 100 * shred(s.hydro), unit: "%" },
      { label: "Dendro RES reduction", value: 100 * shred(s.bloom), unit: "%" },
    );
    if (kit.has(2) && a1) {
      const remaining = (age: number, triggered: boolean) =>
        triggered ? 10 : within(age, 10) ? 10 - age : 0;
      facts.push(
        {
          label: "Hydro RES reduction remaining after hit",
          value: remaining(
            s.hydro,
            !!s.valid &&
              within(s.bounty, 30) &&
              packets.some((p) => p.element === "Hydro"),
          ),
          unit: "s",
        },
        {
          label: "Dendro RES reduction remaining after hit",
          value: remaining(s.bloom, action === "core" || action === "lunar"),
          unit: "s",
        },
      );
    }
    return {
      facts,
      standaloneReactionFacts: (reactionBonus) => {
        const reactionFacts: Fact[] = [];
        if (action === "lunar" && s.lunarBase > 0) {
          const hit = directDamage({
            event: { name: "Lunar-Bloom" },
            talent: s.lunarBase,
            resistance: s.resistance / 100 - shred(s.bloom),
            stats: {
              em: s.allyEm + em,
              baseBonus: s.lunarBaseBonus / 100,
              flat: s.lunarFlat,
              elevation: s.lunarElevation / 100,
              reactionBonus: s.lunarBonus / 100 + reactionBonus("recipient", "Dendro", "Lunar-Bloom"),
              critRate: s.lunarRate / 100,
              critDamage: s.lunarCrit / 100,
            },
          });
          reactionFacts.push(
            { label: "Lunar-Bloom damage", value: hit.normal },
            { label: "Lunar-Bloom critical damage", value: hit.critical },
            { label: "Lunar-Bloom average damage", value: hit.average, damage: { type: "Lunar-Bloom", owner: "recipient" } },
          );
        }
        if (action === "core") {
          const core = calculatePacket(
            "Bloom",
            {
              id: s.ally ? "ally" : "nilou",
              level: s.ally ? s.allyLevel : s.level,
              em: (s.ally ? s.allyEm : s.em) + em,
              bonuses: { Bloom: bonus + s.extra / 100 + reactionBonus(s.ally ? "recipient" : "self", "Dendro", "Bloom") },
            },
            { Dendro: s.resistance / 100 - shred(s.bloom) },
          );
          reactionFacts.push({ label: "Core damage", value: core.average, damage: { type: "Bloom", owner: s.ally ? "recipient" : "self" } });
        }
        return reactionFacts;
      },
      packets,
      buffs: [
        kit.buff("passive1", {
          id: "chalice",
          target: "team",
          effect: () => ({ stats: { em } }),
        }),
        kit.buff(1, {
          id: "illusion",
          target: "self",
          kind: "skill",
          when: () => illusion,
          effect: () => ({ modifiers: { extraBonus: 0.65 } }),
        }),
        kit.buff(2, {
          id: "skies",
          target: "team",
          effect: (c) => ({
            modifiers: {
              resReduction:
                c.element === "Hydro"
                  ? shred(s.hydro)
                  : c.element === "Dendro"
                    ? shred(s.bloom)
                    : 0,
            },
          }),
        }),
        kit.buff(4, {
          id: "pulse",
          target: "self",
          kind: "burst",
          when: () => within(s.third, 8),
          effect: () => ({ modifiers: { extraBonus: 0.5 } }),
        }),
        kit.buff(6, {
          id: "melody",
          target: "self",
          effect: () => ({ stats: { critRate: crit, critDamage: 2 * crit } }),
        }),
      ],
    };
  },
} satisfies CombatAdapter;
