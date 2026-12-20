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

const slugs = ["cyno", "yaemiko"];

const y = (action: string, c: number, s = {}, a = 6) =>
  preview("yaemiko", action, c, { atk: 1000, em: 100, ...s }, a);
const sakura = { one: 1, two: 5, three: 13 };
it("levels live Sakura and applies C6 ignore only to lightning", () => {
  expect(y("tick", 0, { one: 14 }).packets).toHaveLength(0);
  expect(y("tick", 0, { ...sakura, three: 14 }, 3).packets[0].base).toBeCloseTo(
    758.4,
  );
  const v = y("tick", 6, { ...sakura, strike: 4 });
  expect(v.packets[0].normal).toBeCloseTo((1481.25 * 1.35 * 0.9) / 1.4);
  expect(
    y("tick", 6, { ...sakura, strike: 5 }).packets[0].totalBonus,
  ).toBeCloseTo(0.15);
  expect(
    fact(y("skill", 0, { one: 1, replace: 1 }), "Sakura after action"),
  ).toBe(1);
});
it("counts resets and Energy per thunderbolt", () => {
  const v = y("burst", 5, sakura);
  expect(v.packets).toHaveLength(4);
  expect(v.packets[3].normal).toBeCloseTo(4172.7 * 0.45);
  expect(fact(v, "Sakura after action")).toBe(0);
  expect(fact(v, "Energy restored")).toBe(24);
  expect(fact(v, "Charge resets")).toBe(3);
  expect(fact(y("burst", 1, sakura, 0), "Charge resets")).toBe(0);
  expect(
    y("burst", 5, { ...sakura, revelation: 1 }).packets[0].totalBonus,
  ).toBe(1);
  expect(() => y("tick", 0, { one: -2 })).toThrow(/Invalid/);
});
it("separates enhanced lightning from its Stellar packet", () => {
  const s = {
    ...sakura,
    three: 23,
    revelation: 1,
    field: 1,
    applications: 12,
    conduct: 9,
    pending: 1,
    last: 2.5,
    refund: 5,
  };
  const v = y("tick", 6, s);
  expect(fact(v, "Energy restored")).toBe(8);
  expect(v.packets[0].normal).toBeCloseTo((2281.25 * 1.95 * 0.9) / 1.4);
  expect(v.packets[1].critical).toBeCloseTo(
    4000 * (1.5 + 1800 / 2300) * 0.9 * 3.5,
  );
  expect(y("tick", 6, { ...s, last: 2.49 }).packets).toHaveLength(1);
  expect(y("skill", 6, s).packets[0].base).toBe(1000);
  expect(y("skill", 6, { ...s, field: 0 }).packets[0].base).toBe(400);
  expect(fact(y("tick", 6, { ...s, refund: 4.99 }), "Energy restored")).toBe(0);
});
const c = (action: string, rank: number, s = {}, a = 6) =>
  preview("cyno", action, rank, { atk: 1000, em: 100, ...s }, a);
it("applies Judication to the Rite only, then extends Burst", () => {
  const v = c("skill", 5, { age: 9, eye: 1 });
  expect(v.packets).toHaveLength(4);
  expect(v.packets[0].normal).toBeCloseTo(1960 * 1.35 * 0.45);
  expect(v.packets[3].normal).toBeCloseTo(1500 * 0.45);
  expect(fact(v, "Pactsworn duration after action")).toBe(14);
  expect(
    c("skill", 5, { age: 18, extensions: 2, eye: 1 }).packets[0].base,
  ).toBe(1630);
  expect(c("skill", 5, { age: 4, eye: 1 }, 0).packets).toHaveLength(1);
});
it("uses the Burst attack string, timed stacks and C6 consumption", () => {
  const s = {
    age: 11,
    extensions: 1,
    stacks: 5,
    last: 0.1,
    gain: 7,
    jackal: 8,
    bolt: 0.4,
  };
  const v = c("n4", 6, s);
  expect(v.packets).toHaveLength(3);
  expect(v.packets[1].normal).toBeCloseTo((661.205 + 300) * 1.5 * 0.45);
  expect(fact(v, "Jackal stacks after action")).toBe(7);
  expect(c("n4", 6, { ...s, bolt: 0.39 }).packets).toHaveLength(2);
  expect(c("n4", 6, { ...s, gain: 8 }).packets).toHaveLength(2);
  expect(c("charged", 6, { ...s, last: 4 }).packets[0].totalBonus).toBe(0);
  expect(
    fact(c("skill", 6, { ...s, eye: 1 }), "Normal attack speed bonus"),
  ).toBe(20);
  expect(
    fact(c("reaction", 4, { age: 1, refunds: 5 }), "Energy per ally"),
  ).toBe(0);
  expect(
    fact(c("reaction", 4, { age: 1, refunds: 4 }), "Energy per ally"),
  ).toBe(3);
});
it("limits Revelation entry and checks Together We Rise transfers", () => {
  const s = {
    age: 5,
    revelation: 1,
    field: 1,
    together: 1,
    short: 1,
    eye: 1,
    stars: 5,
  };
  expect(
    fact(c("skill", 0, { revelation: 1 }), "Pactsworn duration after action"),
  ).toBe(6);
  const v = c("skill", 6, s);
  expect(fact(v, "Pactsworn duration after action")).toBe(6);
  expect(v.packets[1].normal).toBeCloseTo(
    (2000 + 6 * 400) * (1 + 0.8 + 1) * 0.9,
  );
  expect(c("n1", 6, { ...s, age: 6 }).packets[0].element).toBe("Physical");
  expect(
    fact(c("ally", 4, { ...s, refund: 18 }), "Energy returned to Cyno"),
  ).toBe(20);
  expect(
    fact(c("ally", 4, { ...s, refund: 17 }), "Energy returned to Cyno"),
  ).toBe(0);
});
it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
