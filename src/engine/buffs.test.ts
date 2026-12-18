import { it, expect } from "vitest";
import { resolveBuffs, type Buff, type EventContext } from "./buffs";
import { evaluate, defaults } from "../data/build";
const ctx: EventContext = {
  time: 5,
  actor: "hu",
  active: "hu",
  element: "Pyro",
  kind: "normal",
  hp: 0.5,
};
const buff: Buff = {
  id: "a",
  source: "A",
  owner: "hu",
  target: "self",
  effect: () => ({ stats: { atkPct: 0.1 } }),
};
const run = (b: Partial<Buff>, c: Partial<EventContext> = {}) =>
  resolveBuffs([{ ...buff, ...b }], { ...ctx, ...c });
it.each([
  ["self", "hu", true],
  ["self", "other", false],
  ["team", "other", true],
  ["allies", "hu", false],
  ["allies", "other", true],
  ["active", "other", false],
  ["active", "hu", true],
] as const)("checks %s for %s", (target, actor, ok) =>
  expect(run({ target }, { actor }).active.length).toBe(+ok),
);
it("checks filters and conditions before applying", () => {
  const b: Partial<Buff> = {
    element: "Pyro",
    kind: "normal",
    when: (c) => c.hp <= 0.5,
  };
  expect(run(b).active).toHaveLength(1);
  for (const c of [{ element: "Physical" }, { kind: "skill" }, { hp: 0.51 }])
    expect(run(b, c).active).toHaveLength(0);
});
it("includes start, excludes end and resets elapsed on refresh", () => {
  const b: Partial<Buff> = { events: [{ time: 2 }, { time: 5 }], duration: 4 };
  expect(run(b, { time: 1 }).active).toHaveLength(0);
  expect(run(b, { time: 2 }).active[0].elapsed).toBe(0);
  expect(run(b).active[0]).toMatchObject({ elapsed: 0, stacks: 1 });
  expect(run(b, { time: 9 }).active).toHaveLength(0);
});
const stack: Partial<Buff> = {
  events: [{ time: 0 }, { time: 1 }, { time: 3 }],
  duration: 4,
  maxStacks: 2,
  effect: ({ stacks }) => ({ stats: { em: 50 * stacks } }),
};
it("caps stacks and refreshes the shared timer", () => {
  expect(run(stack).sources[0].em).toBe(100);
  expect(run(stack, { time: 7 }).active).toHaveLength(0);
});
it("expires stacks independently, replacing the oldest at cap", () => {
  expect(run({ ...stack, independent: true }).sources[0].em).toBe(50);
  expect(run({ ...stack, independent: true }, { time: 4 }).sources[0].em).toBe(
    100,
  );
});
it("consumes oldest stacks once without mutating the timeline", () => {
  const b = {
    ...stack,
    events: [
      ...stack.events!,
      { time: 4, consume: true },
      { time: 6, consume: true },
    ],
  };
  expect(run(b).active[0].stacks).toBe(1);
  expect(run(b, { time: 6 }).active).toHaveLength(0);
  expect(run(b, { time: 3 }).active[0].stacks).toBe(2);
});
it("captures expiring effects at cast while dynamic effects read the hit", () => {
  const a: Buff = {
    ...buff,
    timing: "snapshot",
    duration: 2,
    when: (c) => c.hp > 0.5,
  };
  const x = resolveBuffs([a, { ...a, id: "b", timing: "dynamic" }], ctx, {
    ...ctx,
    time: 1,
    hp: 1,
  });
  expect(x.active.map((v) => v.id)).toEqual(["a"]);
  expect(x.sources[0].atkPct).toBe(0.1);
});
it("combines damage sources and preserves conversion rules", () => {
  const x = resolveBuffs(
    [
      buff,
      {
        ...buff,
        id: "b",
        effect: () => ({
          modifiers: { extraBonus: 0.3, defReduction: 0.2 },
          conversion: { from: "hp", to: "atk", rate: 0.05 },
        }),
      },
    ],
    ctx,
    undefined,
    { extraBonus: 0.1 },
  );
  expect(x.modifiers).toMatchObject({ extraBonus: 0.4, defReduction: 0.2 });
  expect(x.conversions[0]).toMatchObject({ source: "A", rate: 0.05 });
});
it("rejects duplicate IDs, invalid timeline data and invalid snapshots", () => {
  expect(() => resolveBuffs([buff, buff], ctx)).toThrow();
  for (const b of [
    { duration: -1 },
    { maxStacks: 0 },
    { events: [{ time: 2 }, { time: 1 }] },
    { events: [{ time: NaN }] },
  ])
    expect(() => run(b)).toThrow();
  expect(() => resolveBuffs([], ctx, { ...ctx, time: 8 })).toThrow();
  expect(() => resolveBuffs([], ctx, { ...ctx, actor: "other" })).toThrow();
});
const skill = { ...defaults, skill: 10 };
it("activates Sanguine Rouge only with A4, Pyro and at or below half HP", () => {
  expect(evaluate({ ...skill, hpPercent: 50 }).totalBonus).toBeCloseTo(0.81);
  for (const s of [
    { ...defaults, hpPercent: 40 },
    { ...skill, hpPercent: 51 },
    { ...skill, hpPercent: 40, character: 0 },
  ])
    expect(evaluate(s).totalBonus).toBeCloseTo(0.48);
});
it("snapshots HP at skill cast while current HP buffs expire", () => {
  const x = evaluate({
    ...skill,
    skillAge: 5,
    buffs: [
      {
        ...buff,
        owner: "hutao",
        duration: 2,
        effect: () => ({ stats: { hpPct: 0.2 } }),
      },
    ],
  });
  expect(x.stats.conversions[0].input).toBeCloseTo(x.stats.total.hp * 1.2);
  expect(x.attack).toBeCloseTo(507.7279699 + 15552.3066196 * 1.2 * 0.06256);
});
it("applies resonance before conversion and expires the skill at 9s", () => {
  const x = evaluate({ ...skill, hydro: 1 });
  expect(x.stats.total.hp).toBeCloseTo(15552.3066196 * 1.25);
  expect(x.stats.conversions[0].input).toBe(x.stats.total.hp);
  const end = evaluate({ ...skill, skillAge: 9, hpPercent: 40 });
  expect(end.element).toBe("Physical");
  expect(end.stats.conversions).toHaveLength(0);
  expect(end.normal).toBe(evaluate(defaults).normal);
});
it.each([
  [0, 0.01],
  [1, 0.045],
  [10, 0.36],
  [14, 0.5],
  [15, 0],
])("uses Yelan elapsed time %s", (yelanAge, value) => {
  expect(evaluate({ ...defaults, yelan: 1, yelanAge }).totalBonus).toBeCloseTo(
    0.48 + value,
  );
});
it("combines manual, weapon and conditional bonuses once and resets cleanly", () => {
  expect(
    evaluate({
      ...skill,
      hpPercent: 25,
      yelan: 1,
      yelanAge: 10,
      extraBonus: 20,
    }).totalBonus,
  ).toBeCloseTo(1.37);
  expect(evaluate(defaults).totalBonus).toBe(0.48);
});
it("uses a teammate stat captured by a sharing effect and applies its cap", () => {
  const ownerEM = 1000;
  const b: Buff = {
    ...buff,
    owner: "support",
    target: "allies",
    effect: () => ({
      conversion: {
        from: "em",
        capturedValue: ownerEM,
        to: "em",
        rate: 0.25,
        cap: 200,
      },
    }),
  };
  expect(evaluate({ ...defaults, em: 55, buffs: [b] }).stats.total.em).toBe(
    255,
  );
});
it("does not snapshot the normal hit at skill cast", () => {
  const x = evaluate({
    ...skill,
    skillAge: 5,
    buffs: [
      {
        ...buff,
        owner: "hutao",
        events: [{ time: 3 }],
        effect: () => ({ stats: { hpPct: 0.2, atk: 150 } }),
      },
    ],
  });
  expect(x.stats.total.hp).toBeCloseTo(15552.3066196 * 1.2);
  expect(x.attack).toBeCloseTo(507.7279699 + 150 + 15552.3066196 * 0.06256);
});
it("rejects invalid context values, invalid ages and nonfinite effects", () => {
  expect(() => run({}, { hp: 1.1 })).toThrow();
  expect(() => run({}, { time: NaN })).toThrow();
  expect(() => evaluate({ ...skill, skillAge: -1 })).toThrow();
  expect(() => evaluate({ ...skill, yelan: 1, yelanAge: -1 })).toThrow();
  expect(() =>
    run({ effect: () => ({ modifiers: { extraBonus: Infinity } }) }),
  ).toThrow();
});
it("can model a dispel by consuming the final stack and later reapply", () => {
  const b = { events: [{ time: 0 }, { time: 2, consume: true }, { time: 7 }] };
  expect(run(b).active).toHaveLength(0);
  expect(run(b, { time: 7 }).active[0].elapsed).toBe(0);
});
