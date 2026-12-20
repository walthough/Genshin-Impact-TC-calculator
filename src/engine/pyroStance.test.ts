import { expect, it } from "vitest";
import catalog from "../data/generated/kits.json?raw";
import {
  characterCombatAdapter,
  evaluateCharacterCombat,
} from "./characterCombat";
import type { Kit } from "./talents";

const kits: Kit[] = JSON.parse(catalog);

function preview(
  slug: string,
  action: string,
  constellation: number,
  inputs = {},
  ascension = 6,
) {
  const kit = kits.find((entry) => entry.slug === slug)!;
  return evaluateCharacterCombat(
    kit,
    { ascension, constellation, trained: {} },
    action,
    inputs,
  );
}

function fact(result: ReturnType<typeof preview>, label: string) {
  return result.facts.find((row) => row.label === label)?.value;
}

const slugs = ["gaming", "yanfei"];

const y = (action: string, c: number, s = {}, a = 6) =>
  preview("yanfei", action, c, { atk: 1000, hp: 20000, ...s }, a);
it("consumes four seals before impact and separates conditional Blazing Eye", () => {
  const v = y("charged", 6, { seals: 4, crit: 1, burstAge: 14, enemyHp: 49 });
  expect(v.packets[0].normal).toBeCloseTo(1675.678 * 1.6 * 0.45);
  expect(v.packets[1].normal).toBeCloseTo(800 * 1.6 * 0.45);
  expect(v.packets[1].rate).toBe(0.25);
  expect(fact(v, "Stamina cost")).toBe(0);
  expect(fact(v, "Seals after action")).toBe(0);
  expect(y("charged", 2, { crit: 1 }, 3).packets).toHaveLength(1);
});
it("expires and replaces Proviso and Brilliance independently", () => {
  const s = {
    age: 10,
    seals: 3,
    previous: 5,
    spent: 3,
    burstAge: 15,
    enemyHp: 50,
  };
  expect(y("charged", 2, s).packets[0]).toMatchObject({
    totalBonus: 0,
    rate: 0.05,
  });
  expect(y("skill", 3, s).packets[0].normal).toBeCloseTo(2120 * 1.15 * 0.45);
  expect(y("n1", 0, { ...s, previous: 6 }).packets[0].totalBonus).toBe(0);
  expect(fact(y("grant", 0, { burstAge: 1 }), "Seals after action")).toBe(1);
  expect(fact(y("grant", 0, s), "Seals after action")).toBe(0);
  expect(fact(y("burst", 4), "Against Pyro")).toBe(22500);
  expect(fact(y("burst", 4), "Seals after action")).toBe(3);
  expect(() => y("charged", 6, { seals: 5 })).toThrow(/Invalid/);
});
const g = (action: string, c: number, s = {}, a = 6) =>
  preview("gaming", action, c, { atk: 1000, baseAtk: 500, hp: 10000, ...s }, a);
it("distinguishes the A4 and summon thresholds and caps landing cost", () => {
  const v = g("cloud", 6, { hpPercent: 50, burstAge: 1, last: 0.2 });
  expect(v.packets[0].critical).toBeCloseTo(2880 * 1.2 * 0.45 * 1.9);
  expect(v.packets[0].rate).toBe(0.25);
  expect(fact(v, "Summon Man Chai")).toBe(0);
  expect(fact(v, "HP after action")).toBe(3500);
  expect(fact(v, "Energy restored")).toBe(2);
  expect(
    fact(g("cloud", 4, { hpPercent: 11, last: 0.19 }), "HP after action"),
  ).toBe(1000);
  expect(fact(g("cloud", 4, { last: 0.19 }), "Energy restored")).toBe(0);
  expect(g("high", 6).packets[0].rate).toBe(0.05);
  expect(fact(g("pounce", 0, { burstAge: 11 }), "Summon Man Chai")).toBe(1);
  expect(
    fact(g("pounce", 0, { burstAge: 11, away: 1 }), "Summon Man Chai"),
  ).toBe(0);
});
it("rechecks incoming healing per tick and gates C1 on stance", () => {
  expect(fact(g("heal", 0, { hpPercent: 49 }), "Gross healing")).toBeCloseTo(
    180 + 450,
  );
  expect(
    fact(g("link", 1, { hpPercent: 49, burstAge: 11 }), "Gross healing"),
  ).toBeCloseTo(1800);
  expect(fact(g("link", 1, { burstAge: 12 }), "Skill cooldown reset")).toBe(0);
  expect(fact(g("cloud", 4, { hit: 0 }), "Recovery ticks")).toBe(0);
});
it("requires actual overflow for C2 before Smash", () => {
  expect(g("burst", 5, { hpPercent: 70 }).packets[0].base).toBeCloseTo(4630);
  expect(g("burst", 5, { hpPercent: 71 }).packets[0].base).toBeCloseTo(5093);
  expect(g("n1", 2, { overflow: 5 }).packets[0].base).toBeCloseTo(838.56);
});
it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
