import { expect, it } from "vitest";
import { defaults, evaluate } from "../data/build";
import { resolveBuffs, type Buff } from "./buffs";
import { preview, fact } from "./combatPreviewFixture";

const hit = {
  actor: "A",
  active: "B",
  hp: 0.3,
  kind: "normal",
  element: "Electro",
  time: 0,
};
const rule: Buff = {
  id: "field",
  source: "Field",
  owner: "support",
  target: "active",
  effect: () => ({ stats: { atk: 100 } }),
};

it("exposes Diona ATK independently of healing", () => {
  const cast = (atk: number) =>
    preview("diona", "burst", 0, { atk }).packets[0].normal;
  expect(cast(1200)).toBeCloseTo(432);
  expect(cast(2400)).toBeCloseTo(864);
  const heal = (atk: number) =>
    fact(
      preview("diona", "tick", 0, { atk, fieldAge: 1 }),
      "Recipient healing per tick",
    );
  expect(heal(1200)).toBeGreaterThan(0);
  expect(heal(2400)).toBe(heal(1200));
});

it.each([-1e-7, 0, 1e-7])(
  "checks decimal snapshot expiry at offset %s",
  (delta) => {
    const sara = preview("kujousara", "storm", 6, {
      burstCastAge: 0.1,
      buffAge: 6.1 + delta,
    });
    const amber = preview("amber", "bunny", 0, {
      bunnyAge: 0.1,
      weakPointAge: 10.1 + delta,
    });
    expect(sara.packets[0].contributions[0].value).toBeCloseTo(
      delta < 0 ? 1522.2 : 1200,
    );
    expect(amber.packets[0].contributions[0].value).toBeCloseTo(
      delta < 0 ? 1290 : 1200,
    );
  },
);

it("expires before refresh and independent consumption", () => {
  const b: Buff = {
    ...rule,
    target: "team",
    duration: 0.2,
    maxStacks: 3,
    events: [{ time: 0.1 }, { time: 0.3 }],
  };
  expect(resolveBuffs([b], { ...hit, time: 0.3 }).active[0].stacks).toBe(1);
  expect(
    resolveBuffs(
      [
        {
          ...b,
          independent: true,
          events: [{ time: 0.1 }, { time: 0.2 }, { time: 0.3, consume: true }],
        },
      ],
      { ...hit, time: 0.3 },
    ).active,
  ).toHaveLength(0);
});

it("composes independent rule IDs in either order and rejects repeated grants", () => {
  const a = preview("ifa", "n1", 6).grants;
  const b = preview("kachina", "n1", 6).grants;
  for (const actor of ["ifa", "kachina", "other"]) {
    const event = { ...hit, actor };
    const run = (rules: Buff[]) => resolveBuffs(rules, event).sources;
    expect(run([...a, ...b])).toEqual(run([...b, ...a]));
  }
  expect(() => resolveBuffs([rule, rule], hit)).toThrow(/Duplicate/);
  expect(
    resolveBuffs([rule, { ...rule, instance: "second" }], hit).inactive,
  ).toHaveLength(2);
});

it("keeps independent Favor and Sara applications with the recipient after swaps", () => {
  const favor = (recipient: string, age: number) =>
    preview("baizhu", "n1", 6, { hp: 50000, favor: age }, 6, {
      recipient,
    }).grants.filter((b) => b.id === "favor");
  const a = favor("A", 1),
    both = [...a, ...favor("B", 4)];
  expect(resolveBuffs(a, hit).reactionBonuses.Bloom).toBe(1);
  expect(
    resolveBuffs(a, { ...hit, actor: "B" }).reactionBonuses.Bloom,
  ).toBeUndefined();
  expect(resolveBuffs(both, { ...hit, actor: "B" }).reactionBonuses.Bloom).toBe(
    1,
  );
  expect(
    resolveBuffs(both, { ...hit, actor: "B", time: 2 }).reactionBonuses.Bloom,
  ).toBeUndefined();
  expect(resolveBuffs(both, { ...hit, time: 2 }).reactionBonuses.Bloom).toBe(1);
  const sara = preview("kujousara", "n1", 6, { buffAge: 1 }, 6, {
    recipient: "A",
  }).grants;
  expect(resolveBuffs(sara, hit).sources).toEqual([
    expect.objectContaining({ atk: expect.closeTo(322.2) }),
    expect.objectContaining({ critDamage: 0.6 }),
  ]);
  expect(resolveBuffs(sara, { ...hit, actor: "B" }).sources).toHaveLength(0);
});

it("reads separate cast and hit field state, time and HP", () => {
  const cast = { time: 9, active: "kujousara", hp: 0.9 };
  const snapshot: Buff = {
    ...rule,
    timing: "snapshot",
    when: (c) => c.hp > 0.8,
  };
  const dynamic: Buff = {
    ...rule,
    id: "now",
    target: "team",
    when: (c) => c.hp < 0.5 && c.active === "A",
  };
  const result = preview(
    "kujousara",
    "storm",
    6,
    { hpPercent: 30, buffAge: 6.5 },
    6,
    { time: 10, active: "A", cast, buffs: [snapshot, dynamic] },
  );
  expect(result.packets[0].contributions[0].value).toBeCloseTo(1722.2);
  expect(() => preview("diona", "burst", 0, {}, 6, { cast })).toThrow(
    /snapshot/,
  );
});

it("applies Master of Weaponry once including on its owner", () => {
  const level = (slug: string) =>
    preview(slug, "n1", 0, {}, 6, { tartaglia: true }).packets[0].base;
  expect(level("diona")).toBeCloseTo(1200 * 0.3906);
  expect(level("tartaglia")).toBeCloseTo(1200 * 0.4464);
  expect(
    evaluate({ ...defaults, mastery: 1 }).character.kit.talent("combat1").level,
  ).toBe(11);
  expect(evaluate(defaults, { tartaglia: true }).average).toBeGreaterThan(
    evaluate(defaults).average,
  );
});

it("counts each selected reaction once with its own owner and target", () => {
  const row = { recipient: "A", target: "boss" };
  const swirl = preview("ifa", "swirl", 0, { swirled: 1 }, 6, row);
  const bloom = preview("nahida", "Bloom", 2, { mark: 0 }, 6, row);
  const lunar = preview(
    "baizhu",
    "lunar",
    0,
    { hp: 50000, favor: 1, ownerRate: 0 },
    6,
    row,
  );
  const direct = preview(
    "flins",
    "burst",
    0,
    { storm: 1, atk: 1000, critRate: 0 },
    0,
    row,
  );
  for (const [result, owner, type, expected] of [
    [swirl, "ifa", "Swirl", 0.6 * 1446.853458 * 0.9],
    [bloom, "A", "Bloom", 2 * 1446.853458 * 0.9 * 1.2],
    [lunar, "A", "Lunar-Bloom", 1000 * 1.35 * 0.9],
    [direct, "flins", "Lunar-Charged", 3 * 714.56 * 1.07 * 0.9],
  ] as const) {
    expect(result.events).toEqual([
      { owner, target: "boss", type, expected: expect.closeTo(expected) },
    ]);
    expect(result.combinedAverage).toBeCloseTo(expected);
    expect(result.reactionAverage).toBeCloseTo(expected);
  }
  const boosted = preview(
    "flins",
    "burst",
    0,
    { storm: 1, atk: 1000, critRate: 0 },
    0,
    {
      buffs: [
        {
          ...rule,
          effect: () => ({ directBonuses: { "Lunar-Charged": 0.25 } }),
        },
      ],
    },
  );
  expect(boosted.combinedAverage).toBeCloseTo(3 * 714.56 * 1.07 * 1.25 * 0.9);
  const hu = evaluate({ ...defaults, skill: 10, aura: 3 }, row);
  expect(hu.events.map((e) => e.type)).toEqual(["hit", "Overloaded"]);
  expect(hu.combinedAverage).toBeCloseTo(hu.average + hu.packet!.average);
});

it("adds live Aino bonuses once for the standalone reaction owner", () => {
  const grant = preview("aino", "burst", 6, { other: 1 }, 6, { time: 4 })
    .buffs.find((buff) => buff.id === "invention")!;
  const stacking: Buff = {
    ...grant,
    id: "stacking",
    recipient: "baizhu",
    maxStacks: 2,
    events: [{ time: 0 }, { time: 1 }],
    effect: ({ stacks }) => ({
      directBonuses: { "Lunar-Bloom": 0.05 * stacks },
    }),
  };
  const hit = (time: number, active: string, buffs: Buff[] = [grant]) =>
    preview("baizhu", "lunar", 0, {
      hp: 50000, favor: 1, ownerRate: 0, ownerBonus: 20,
    }, 6, { time, active, recipient: "baizhu", buffs });
  const base = 1000 * 0.9;
  for (const [result, bonus] of [
    [hit(18.999, "baizhu"), 0.35],
    [hit(18.999, "baizhu", [grant, stacking]), 0.45],
    [hit(18.999, "aino"), 0],
    [hit(19, "baizhu"), 0],
    [hit(18.999, "baizhu", []), 0],
  ] as const) {
    const expected = base * (1 + 0.35 + 0.20 + bonus);
    expect(result.events).toEqual([
      { owner: "baizhu", target: "enemy", type: "Lunar-Bloom", expected: expect.closeTo(expected) },
    ]);
    expect(result.reactionAverage).toBeCloseTo(expected);
    expect(result.facts.find((fact) => fact.label === "Reaction damage before CRIT")?.value)
      .toBeCloseTo(expected);
  }

  const row = { time: 5, active: "lauma", recipient: "lauma", buffs: [grant] };
  expect(preview("nahida", "Bloom", 0, { ownerBonus: 10 }, 6, row).reactionAverage)
    .toBeCloseTo(2 * 1446.853458 * 0.9 * 1.45);
  expect(preview("nilou", "lunar", 0, { lunarBase: 1000, lunarRate: 0, lunarBonus: 10 }, 6, row).reactionAverage)
    .toBeCloseTo(1000 * 0.9 * 1.45);
});

it("resolves standalone Bloom and Shatter bonuses by owner and damage element", () => {
  const grant: Buff = {
    ...rule,
    target: "active",
    element: "Dendro",
    effect: () => ({ reactionBonuses: { Bloom: 0.25 } }),
  };
  const core = preview("kaveh", "core", 0, { ally: 1 }, 6, {
    recipient: "lauma", active: "lauma", buffs: [grant],
  });
  const unbuffed = preview("kaveh", "core", 0, { ally: 1 }, 6);
  expect(core.reactionAverage - unbuffed.reactionAverage)
    .toBeCloseTo(2 * 1446.853458 * 0.9 * 0.25);

  const shatter = preview("freminet", "shatter", 0, {}, 6, {
    buffs: [{ ...grant, element: "Physical", effect: () => ({ reactionBonuses: { Shatter: 0.25 } }) }],
  });
  expect(shatter.reactionAverage).toBeCloseTo(3 * 1446.853458 * 0.9 * 1.25);
});
