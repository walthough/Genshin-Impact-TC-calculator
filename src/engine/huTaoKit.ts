import type { Buff } from "./buffs";
import { resolveKit, type Kit } from "./talents";
export const actions = [
  "Normal 1",
  "Normal 2",
  "Normal 3",
  "Normal 4",
  "Normal 5 � first",
  "Normal 5 � second",
  "Normal 6",
  "Charged attack",
  "Plunge collision",
  "Low plunge",
  "High plunge",
  "Blood Blossom tick",
  "Spirit Soother",
];
export const kitDefaults = {
  action: 0,
  inactiveSkill: 10,
  constellation: 0,
  burst: 10,
  targets: 1,
  c6Age: -1,
  markedDefeatAge: -1,
  blossomHp: 0,
};
export interface HealthEvent {
  age: number;
  before: number;
  after: number;
  max: number;
}
export function triggersButterfly({ age, before, after, max }: HealthEvent) {
  if (
    ![age, before, after, max].every(Number.isFinite) ||
    age < 0 ||
    max < 1 ||
    before <= 0 ||
    before > max ||
    after > max
  )
    throw RangeError("Invalid HP event");
  return after <= 1 || (before >= max * 0.25 && after < max * 0.25);
}
export function huTaoKit(
  data: Kit,
  ascension: number,
  s: typeof kitDefaults & {
    tartaglia?: boolean;
    talent: number;
    skill: number;
    skillAge: number;
    hpPercent: number;
    skillEndAge?: number;
    c6Triggers?: readonly number[];
    healthEvents?: readonly HealthEvent[];
  },
) {
  if (
    !actions[s.action] ||
    !Number.isInteger(s.targets) ||
    s.targets < 1 ||
    s.targets > 5 ||
    !Number.isFinite(s.blossomHp) ||
    s.blossomHp < 0
  )
    throw RangeError("Invalid hit assumptions");
  for (const t of [s.c6Age, s.markedDefeatAge])
    if (t !== -1 && (!Number.isFinite(t) || t < 0))
      throw RangeError("Invalid event time");
  const kit = resolveKit(data, {
    ascension,
    constellation: s.constellation,
    tartaglia: s.tartaglia,
    trained: {
      combat1: s.talent,
      combat2: s.skill || s.inactiveSkill,
      combat3: s.burst,
    },
  });
  const normal = kit.talent("combat1").parameters,
    skill = kit.talent("combat2").parameters,
    burst = kit.talent("combat3").parameters;
  const kind =
    s.action < 7
      ? "normal"
      : s.action === 7
        ? "charged"
        : s.action <= 10
          ? "plunge"
          : s.action === 11
            ? "skill"
            : "burst";
  if (
    s.skillEndAge !== undefined &&
    (!s.skill ||
      !Number.isFinite(s.skillEndAge) ||
      s.skillEndAge < 0 ||
      s.skillEndAge < s.skillAge - skill.param5 - 1e-9 ||
      s.skillEndAge > s.skillAge)
  )
    throw RangeError("Invalid Paramita Papilio end time");
  const sinceEnd = s.skillEndAge ?? s.skillAge - skill.param5;
  const active = s.skill > 0 && sinceEnd < 0;
  const element =
    active || kind === "skill" || kind === "burst" ? "Pyro" : "Physical";
  const low = s.hpPercent / 100 <= burst.param7;
  const rate =
    kind === "skill"
      ? skill.param3
      : kind === "burst"
        ? low
          ? burst.param2
          : burst.param1
        : normal["param" + (s.action + (kind === "plunge" ? 2 : 1))];
  const buffs: Buff[] = [
    kit.buff("passive2", {
      id: "sanguine",
      target: "self",
      element: "Pyro",
      when: (c) => c.hp <= 0.5,
      effect: () => ({ modifiers: { extraBonus: 0.33 } }),
    }),
  ];
  const allyBuffs: Buff[] = [];
  function share(source: string | number, age: number, duration: number) {
    if (age < 0 || age >= duration) return;
    allyBuffs.push(
      kit.buff(source, {
        id: "hutao:" + source,
        target: "allies",
        duration,
        events: [{ time: -age }],
        effect: () => ({ stats: { critRate: 0.12 } }),
      }),
    );
  }
  if (kit.talent("passive1").unlocked && s.skill)
    share("passive1", sinceEnd, 8);
  if (kit.has(4)) share(4, s.markedDefeatAge, 15);
  // Prior qualifying HP crossings, lethal strikes or 1 HP events, in seconds before this hit.
  const triggers =
    s.healthEvents?.filter(triggersButterfly).map((x) => x.age) ??
    s.c6Triggers ??
    (s.c6Age === -1 ? [] : [s.c6Age]);
  let last = Infinity;
  for (const t of [...triggers].sort((a, b) => b - a)) {
    if (!Number.isFinite(t) || t < 0) throw RangeError("Invalid C6 trigger");
    if (last - t >= 60) last = t;
  }
  const c6 = kit.has(6) && last < 10;
  if (c6)
    buffs.push(
      kit.buff(6, {
        id: "hutao-c6",
        target: "self",
        effect: () => ({ stats: { critRate: 1 } }),
      }),
    );
  return {
    kit,
    kind,
    element,
    rate,
    active,
    buffs,
    allyBuffs,
    skillRate: active ? skill.param2 : 0,
    stamina: kind === "charged" && !(active && kit.has(1)) ? normal.param9 : 0,
    appliesBlossom:
      (kind === "charged" && active) || (kind === "burst" && kit.has(2)),
    blossomRatio: kind === "skill" && kit.has(2) ? 0.1 : 0,
    healing:
      kind === "burst" ? (low ? burst.param4 : burst.param3) * s.targets : 0,
    skillCost: skill.param1,
    blossomDuration: skill.param4,
    blossomInterval: skill.param7,
    c6,
    resistanceBonus: c6 ? 2 : 0,
    interruptionResistance: c6
      ? "Greatly increased"
      : active
        ? "Increased"
        : "Base",
    cookingChance: 0.18,
  } as const;
}
