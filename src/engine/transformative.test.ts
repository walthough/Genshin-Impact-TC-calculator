import { it, expect } from "vitest";
import {
  calculatePacket,
  resolveEvents,
  type Owner,
  type ReactionEvent,
} from "./transformative";
import { defaults, evaluate } from "../data/build";
const a: Owner = { id: "a", level: 90, em: 0 };
const b: Owner = { id: "b", level: 80, em: 500 };
const L = 1446.853458;
const start = { time: 0, target: "boss", owner: a };
const core = { ...start, type: "core", id: "seed", trigger: "Hydro" } as const;
const rupture = {
  type: "rupture",
  id: "seed",
  time: 6,
  target: "boss",
} as const;
it.each([
  ["Burning", 0.25, "Pyro"],
  ["Swirl", 0.6, "Cryo"],
  ["Superconduct", 1.5, "Cryo"],
  ["Electro-Charged", 2, "Electro"],
  ["Bloom", 2, "Dendro"],
  ["Overloaded", 2.75, "Pyro"],
  ["Shatter", 3, "Physical"],
  ["Hyperbloom", 3, "Dendro"],
  ["Burgeon", 3, "Dendro"],
] as const)(
  "calculates %s separately from talent damage",
  (name, k, element) => {
    const x = calculatePacket(
      name,
      a,
      { [element]: 0.1 },
      name === "Swirl" ? "Cryo" : undefined,
    );
    expect(x.element).toBe(element);
    expect(x.average).toBeCloseTo(L * k * 0.9, 8);
    expect(x.critical).toBe(x.normal);
  },
);
it("uses owner EM and matching bonus, then effective RES", () => {
  const x = calculatePacket(
    "Hyperbloom",
    { ...b, bonuses: { Hyperbloom: 0.4, Bloom: 1 } },
    { Dendro: -0.2 },
  );
  expect(x.average).toBeCloseTo(1077.443668 * 3 * 4.6 * 1.1, 8);
});
it("supports explicit reaction-only crit overrides", () => {
  const x = calculatePacket(
    "Bloom",
    { ...a, crit: { Bloom: { rate: 0.2, damage: 1 } } },
    {},
  );
  expect(x.average).toBeCloseTo(2 * L * 1.2);
  expect(x.critical).toBeCloseTo(4 * L);
});
it.each(["Pyro", "Electro", "Hydro", "Cryo"] as const)(
  "Swirl uses Anemo owner and %s RES",
  (element) => {
    const [x] = resolveEvents([{ ...start, type: "swirl", element }], {
      [element]: 0.3,
    });
    expect(x.owner).toBe("a");
    expect(x.normal).toBeCloseTo(0.6 * L * 0.7);
  },
);
it("resolves Aggravated Swirl and amplified Swirl before RES once", () => {
  const [x, y] = resolveEvents(
    [
      { ...start, type: "swirl", element: "Electro", secondary: "Quicken" },
      { ...start, time: 1, type: "swirl", element: "Pyro", secondary: "Hydro" },
    ],
    { Electro: 0.1, Pyro: 0.2 },
  );
  expect(x.normal).toBeCloseTo((0.6 + 1.15) * L * 0.9);
  expect(y.normal).toBeCloseTo(0.6 * 1.5 * L * 0.8);
});
it("preserves the core creator until rupture", () => {
  const [x] = resolveEvents([core, rupture]);
  expect(x.name).toBe("Bloom");
  expect(x.owner).toBe("a");
});
it.each([
  ["Pyro", "Burgeon"],
  ["Electro", "Hyperbloom"],
] as const)("transfers seed damage to %s trigger", (trigger, name) => {
  const det = {
    ...start,
    time: 1,
    type: "detonate",
    trigger,
    id: "seed",
    owner: b,
  } as const;
  const [x] = resolveEvents([core, det]);
  expect(x.name).toBe(name);
  expect(x.owner).toBe("b");
  expect(x.em).toBe(500);
  expect(() => resolveEvents([core, det, rupture])).toThrow();
});
it("resists conversion of bountiful cores and expired cores", () => {
  const det = {
    ...start,
    type: "detonate",
    trigger: "Electro",
    id: "seed",
  } as const;
  expect(() => resolveEvents([{ ...core, bountiful: true }, det])).toThrow();
  expect(() => resolveEvents([core, { ...det, time: 6 }])).toThrow();
});
it("ruptures the oldest core at overflow and resolves remaining ordinary cores at expiry", () => {
  const events = Array.from({ length: 6 }, (_, i) => ({
    ...core,
    id: String(i),
    time: i,
    owner: i ? b : a,
  }));
  const x = resolveEvents(events, {}, 12);
  expect(x.map((v) => v.time)).toEqual([5, 7, 8, 9, 10, 11]);
  expect(x[0].owner).toBe("a");
});
it.each(["Burning", "Electro-Charged"] as const)(
  "updates %s attribution on qualifying refreshes only",
  (name) => {
    const refresh = {
      ...start,
      type: "refresh",
      name,
      trigger: name === "Burning" ? "Dendro" : "Hydro",
    } as const;
    const tick = { time: 0, target: "boss", type: "tick", name } as const;
    const x = resolveEvents([
      refresh,
      tick,
      { ...refresh, time: 1, owner: b, applies: false },
      { ...tick, time: 1 },
      { ...refresh, time: 2, owner: b },
      { ...tick, time: 2 },
    ]);
    expect(x.map((v) => v.owner)).toEqual(["a", "a", "b"]);
    expect(() =>
      resolveEvents([refresh, { ...tick, target: "other" }]),
    ).toThrow();
    expect(() =>
      resolveEvents([refresh, { ...tick, type: "end" }, tick]),
    ).toThrow();
  },
);
it("rejects invalid triggers and missing owners", () => {
  expect(() =>
    resolveEvents([
      { ...start, type: "refresh", name: "Burning", trigger: "Hydro" },
    ]),
  ).toThrow();
  expect(() =>
    resolveEvents([
      { ...start, type: "direct", name: "Superconduct", trigger: "Pyro" },
    ]),
  ).toThrow();
  expect(() => resolveEvents([rupture])).toThrow();
});
it("shares bloom-family limits per owner and target, with an exclusive upper boundary", () => {
  const events: ReactionEvent[] = [];
  for (const [i, owner] of [a, a, a, b, a, a].entries()) {
    const id = String(i),
      time = i === 5 ? 0.5 : 0,
      target = i === 4 ? "other" : "boss";
    events.push(
      { ...core, id, time, target },
      {
        ...start,
        id,
        time,
        target,
        owner,
        type: "detonate",
        trigger: i === 2 ? "Pyro" : "Electro",
      },
    );
  }
  const x = resolveEvents(events);
  expect(x.map((v) => v.suppressed)).toEqual([
    false,
    false,
    true,
    false,
    false,
    false,
  ]);
  expect(x[2].average).toBe(0);
});
it("limits Overloaded to one damage event per 0.5s per owner and target", () => {
  const event = {
    ...start,
    type: "direct",
    name: "Overloaded",
    trigger: "Electro",
  } as const;
  expect(
    resolveEvents([
      event,
      event,
      { ...event, owner: b },
      { ...event, time: 0.5 },
    ]).map((x) => x.suppressed),
  ).toEqual([false, true, false, false]);
});
it("rejects invalid stats, times, duplicate core IDs and missing Swirl elements", () => {
  expect(() => calculatePacket("Swirl", a, {})).toThrow();
  for (const bad of [
    { level: 91 },
    { id: "" },
    { em: -1 },
    { em: NaN },
    { bonuses: { Bloom: Infinity } },
    { crit: { Bloom: { rate: 2, damage: 1 } } },
  ])
    expect(() => calculatePacket("Bloom", { ...a, ...bad }, {})).toThrow();
  expect(() => resolveEvents([core, core])).toThrow();
  expect(() =>
    resolveEvents([
      { ...core, time: 1 },
      { ...core, time: 0, id: "2" },
    ]),
  ).toThrow();
});
it("emits Hu Tao overload independently of normal attack bonuses and only when infused", () => {
  const s = { ...defaults, skill: 10, aura: 3, em: 500, overloadedBonus: 40 };
  const x = evaluate(s);
  expect(x.packet?.average).toBeCloseTo(L * 2.75 * 4.6 * 0.9);
  expect(x.average).toBe(evaluate({ ...s, aura: 0 }).average);
  expect(
    evaluate({ ...s, extraBonus: 100, defIgnore: 100 }).packet?.average,
  ).toBe(x.packet?.average);
  expect(evaluate({ ...s, skillAge: 9 }).packet).toBeUndefined();
});
it("assigns chained Electro-Charged ticks to the source owner on another target", () => {
  const e = {
    ...start,
    type: "refresh",
    name: "Electro-Charged",
    trigger: "Hydro",
  } as const;
  const events: ReactionEvent[] = [
    e,
    { ...e, target: "second", owner: b },
    { type: "spreadEC", from: "boss", target: "second", time: 1 },
    { type: "tick", time: 2, name: e.name, target: "second" },
  ];
  expect(resolveEvents(events).map((x) => x.owner)).toEqual(["a", "a"]);
  expect(() => resolveEvents(events.slice(2))).toThrow();
});
it("shares Electro-Charged damage cooldown across owners", () => {
  const e = {
    ...start,
    type: "refresh",
    name: "Electro-Charged",
    trigger: "Electro",
  } as const;
  const tick = { type: "tick", time: 0, name: e.name, target: "boss" } as const;
  expect(
    resolveEvents([
      e,
      tick,
      { ...e, owner: b },
      tick,
      { ...tick, time: 0.5 },
    ]).map((x) => x.average),
  ).toEqual([L * 2, 0, calculatePacket(e.name, b).average]);
});
it("does not automatically rupture Bountiful Cores on the ordinary timer", () => {
  const seed = { ...core, bountiful: true };
  expect(resolveEvents([seed], {}, 8)).toHaveLength(0);
  expect(resolveEvents([seed, { ...rupture, time: 0.4 }])[0].owner).toBe("a");
});
it("does not let a detonated core rupture again at the time horizon", () => {
  const x = resolveEvents(
    [
      core,
      { ...start, type: "detonate", trigger: "Pyro", id: "seed", time: 1 },
    ],
    {},
    9,
  );
  expect(x.map((v) => v.name)).toEqual(["Burgeon"]);
});
it("applies timed Overloaded bonuses and effective Pyro resistance", () => {
  const x = evaluate({
    ...defaults,
    aura: 3,
    skill: 1,
    resReduction: 40,
    buffs: [
      {
        id: "rx",
        source: "bonus",
        target: "team",
        owner: "ally",
        effect: () => ({ reactionBonuses: { Overloaded: 0.25 } }),
      },
    ],
  });
  expect(x.packet?.normal).toBeCloseTo(L * 2.75 * 1.25 * 1.15);
});
it("rejects invalid horizons and invalid owners", () => {
  expect(() => resolveEvents([core], {}, -1)).toThrow();
  expect(() =>
    resolveEvents([
      {
        ...start,
        type: "direct",
        trigger: "Physical",
        name: "Shatter",
        owner: { ...a, id: "" },
      },
    ]),
  ).toThrow();
});
it("preserves simultaneous explicit ruptures when another event shares the timestamp", () => {
  const next = { ...core, id: "next", owner: b };
  const x = resolveEvents([
    core,
    next,
    { ...start, type: "direct", time: 6, name: "Shatter", trigger: "Physical" },
    rupture,
    { ...rupture, id: "next" },
  ]);
  expect(x.filter((p) => p.name === "Bloom").map((p) => p.owner)).toEqual([
    "a",
    "b",
  ]);
});
it.each(["Shatter", "Superconduct", "Swirl"] as const)(
  "limits repeated %s instances on the same enemy",
  (name) => {
    const event: ReactionEvent =
      name === "Swirl"
        ? { ...start, type: "swirl", element: "Cryo" }
        : {
            ...start,
            type: "direct",
            name,
            trigger: name === "Shatter" ? "Physical" : "Cryo",
          };
    expect(
      resolveEvents([event, event, event, { ...event, time: 0.5 }]).map(
        (x) => x.suppressed,
      ),
    ).toEqual([false, false, true, false]);
  },
);
