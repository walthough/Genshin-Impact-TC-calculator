import { describe, it, expect } from "vitest";
import { calculateStats, type Conversion } from "./stats";
import { defaults, evaluate, c } from "../data/build";
const base = {
  characterAtk: 100,
  weaponAtk: 400,
  hp: 10000,
  def: 500,
  critRate: 0.05,
  critDamage: 0.5,
};
const hpAtk: Conversion = {
  source: "Skill",
  from: "hp",
  to: "atk",
  rate: 0.06,
  cap: { base: "atk", ratio: 4 },
};
describe("stat totals", () => {
  it("starts with base values and neutral resource stats", () => {
    expect(calculateStats(base).total).toEqual({
      atk: 500,
      hp: 10000,
      def: 500,
      critRate: 0.05,
      critDamage: 0.5,
      em: 0,
      er: 1,
    });
  });
  it("adds percentages on the appropriate base before flat points", () => {
    const x = calculateStats(base, [
      {
        source: "Gear",
        atkPct: 0.2,
        hpPct: 0.3,
        defPct: 0.4,
        atk: 20,
        hp: 500,
        def: 80,
        em: 100,
        er: 0.2,
        critRate: 0.15,
        critDamage: 0.25,
      },
      { source: "Team", atkPct: 0.3, em: 40 },
    ]);
    expect(x.total).toEqual({
      atk: 770,
      hp: 13500,
      def: 780,
      em: 140,
      er: 1.2,
      critRate: 0.2,
      critDamage: 0.75,
    });
    expect(x.sources.map((v) => v.source)).toEqual(["Gear", "Team"]);
  });
  it("keeps overcap CRIT for display and preserves fractional stats", () => {
    const x = calculateStats(base, [
      { source: "Gear", critRate: 1, atkPct: -0.12345 },
    ]);
    expect(x.total.critRate).toBe(1.05);
    expect(x.total.atk).toBeCloseTo(438.275, 10);
  });
  it("rejects invalid numbers and negative final base stats", () => {
    expect(() => calculateStats({ ...base, hp: NaN })).toThrow();
    expect(() =>
      calculateStats(base, [{ source: "Bad", hp: Infinity }]),
    ).toThrow();
    expect(() =>
      calculateStats(base, [{ source: "Bad", atk: -501 }]),
    ).toThrow();
    expect(() => calculateStats(base, [], [{ ...hpAtk, cap: -1 }])).toThrow();
    expect(() =>
      calculateStats(base, [], [{ ...hpAtk, rate: Infinity }]),
    ).toThrow();
  });
});
describe("conversions", () => {
  it("uses total HP but only base ATK for the cap", () => {
    const x = calculateStats(
      base,
      [{ source: "Gear", hpPct: 3, atkPct: 1, atk: 200 }],
      [hpAtk],
    );
    expect(x.total.atk).toBe(3200);
    expect(x.conversions[0]).toMatchObject({
      input: 40000,
      raw: 2400,
      limit: 2000,
      applied: 2000,
    });
  });
  it("uses the same pre-conversion snapshot regardless of order", () => {
    const other: Conversion = {
      source: "Share",
      from: "atk",
      to: "em",
      rate: 0.1,
    };
    for (const conversions of [
      [other, hpAtk],
      [hpAtk, other],
    ]) {
      const x = calculateStats(base, [], conversions);
      expect(x.total.em).toBe(50);
      expect(x.total.atk).toBe(1100);
    }
  });
  it("supports thresholds, fixed limits and multiple conversions into a stat", () => {
    const bonus: Conversion = {
      source: "ER share",
      from: "er",
      to: "critRate",
      threshold: 1,
      rate: 0.5,
      cap: 0.2,
    };
    expect(calculateStats(base, [], [bonus]).total.critRate).toBe(0.05);
    expect(
      calculateStats(
        base,
        [{ source: "Gear", er: 0.8 }],
        [bonus, { ...bonus, source: "Second", cap: 0.1 }],
      ).total.critRate,
    ).toBeCloseTo(0.35);
  });
});
describe("Hu Tao skill", () => {
  it("uses archive HP, DEF and the level 10 HP coefficient", () => {
    const x = evaluate({ ...defaults, skill: 10 });
    expect(x.stats.total.hp).toBeCloseTo(15552.3066196, 7);
    expect(x.stats.total.def).toBeCloseTo(876.1519818, 7);
    expect(x.attack).toBeCloseTo(507.7279699 + 15552.3066196 * 0.06256, 8);
    expect(x.element).toBe("Pyro");
  });
  it("keeps skill off by default and applies manual bonuses once", () => {
    const x = evaluate({
      ...defaults,
      atkPct: 20,
      flatAtk: 100,
      flatHp: 3000,
      critRate: 90,
    });
    expect(x.element).toBe("Physical");
    expect(x.attack).toBeCloseTo(507.7279699 * 1.2 + 100, 8);
    expect(x.rate).toBe(1);
    expect(x.average).toBe(x.critical);
  });
  it("clamps a high HP build, with no carryover into the next evaluation", () => {
    const h = evaluate({ ...defaults, skill: 10, flatHp: 30000 });
    expect(h.attack).toBeCloseTo(507.7279699 * 5, 8);
    expect(evaluate(defaults).stats.conversions).toHaveLength(0);
  });
  it("uses the selected character ascension row", () => {
    expect(evaluate({ ...defaults, character: 0 }).stats.total.hp).toBe(
      c.levels[0].base_hp,
    );
  });
});
it("converts manual percent inputs and point values at the UI boundary", () => {
  const h = evaluate({
    ...defaults,
    hpPct: 50,
    defPct: 25,
    flatDef: 40,
    em: 85,
    er: 30,
    critDamage: 25,
  });
  expect(h.stats.total.hp).toBeCloseTo(15552.3066196 * 1.5, 8);
  expect(h.stats.total.def).toBeCloseTo(876.1519818 * 1.25 + 40, 8);
  expect(h.stats.total.em).toBe(85);
  expect(h.stats.total.er).toBe(1.3);
  expect(h.critDamage).toBeCloseTo(1.134);
});
it.each([-1, 11, 1.5])("rejects unknown skill level %s", (skill) =>
  expect(() => evaluate({ ...defaults, skill })).toThrow(RangeError),
);
