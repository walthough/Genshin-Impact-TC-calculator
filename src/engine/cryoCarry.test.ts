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

const slugs = ["ganyu", "kamisatoayaka", "eula"];

const g = (action: string, c: number, s = {}, a = 6) =>
  preview("ganyu", action, c, { atk: 1000, ...s }, a);
it("applies Dew-Drinker between arrow and bloom, with a single refund", () => {
  const r = g("arrow", 1, { weak: 1, previous: 4.9 });
  expect(r.packets[0].normal).toBeCloseTo(576);
  expect(r.packets[1].normal).toBeCloseTo(2176 * 0.5 * 1.025);
  expect(r.packets.map((x) => x.rate)).toEqual([1, 0.25]);
  expect(fact(r, "Energy restored")).toBe(2);
  expect(g("bloom", 1, { previous: 5, shred: 6 }).packets[0]).toMatchObject({
    rate: 0.05,
    effectiveResistance: 0.1,
  });
  expect(g("arrow", 0, { previous: 1 }, 0).packets[1].rate).toBe(0.05);
});
it("separates Shower snapshot from dynamic C4 exposure", () => {
  expect(
    g("shard", 4, { fieldAge: 14, exposure: 3 }).packets[0].normal,
  ).toBeCloseTo(878.4 * 1.3 * 0.45);
  expect(
    g("shard", 4, { fieldAge: 15, exposure: 12, exit: 2.99 }).packets[0]
      .totalBonus,
  ).toBe(0.25);
  expect(g("n1", 4, { exposure: 12, exit: 3 }).packets[0].totalBonus).toBe(0);
});
it("keeps random placements and AoE hits out of Shower targeting history", () => {
  expect(() => g("targeting", 4, { enemies: 0, splash: 1 })).toThrow(
    /at least one enemy/,
  );
  expect(g("shard", 4, { enemies: 0 }).packets).toHaveLength(1);
  const solo = { latest: 1, exposure: 2.99 };
  const miss = g("targeting", 4, solo);
  expect(miss.packets).toHaveLength(0);
  expect(fact(miss, "Next history, oldest first")).toBe("0, 0, 1, 0");
  const splash = g("targeting", 4, { ...solo, splash: 1 });
  expect(splash.packets[0].normal).toBeCloseTo(878.4 * 1.05 * 0.45);
  expect(fact(splash, "Eligible enemies")).toBe(0);
  expect(g("targeting", 4, { dodge: 1 }).packets).toHaveLength(0);
});
it("rolls the last four targets forward even across five-drop boundaries", () => {
  const s = { enemies: 5, oldest: 2, older: 3, previousTwo: 4, latest: 5 };
  const hit = g("targeting", 4, { ...s, exposure: 12 });
  expect(fact(hit, "Eligible enemies")).toBe(1);
  expect(fact(hit, "Next history, oldest first")).toBe("3, 4, 5, 1");
  expect(hit.packets[0].totalBonus).toBe(0.25);
  const group = { ...s, enemies: 7, pick: 2 };
  const other = g("targeting", 4, group);
  expect(fact(other, "Eligible enemies")).toBe(3);
  expect(fact(other, "Target ID (0 for random location)")).toBe(6);
  expect(other.packets).toHaveLength(0);
  expect(() => g("targeting", 4, { ...group, pick: 4 })).toThrow();
  expect(() => g("targeting", 4, { ...s, latest: 2 })).toThrow();
});
it("uses boosted Ice Lotus HP, damage, charges and C6 expiry", () => {
  const r = g("lotus", 5, { hp: 10000 });
  expect(fact(r, "Lotus HP")).toBe(15000);
  expect(fact(r, "Charges")).toBe(2);
  expect(r.packets[0].base).toBe(1650);
  for (const age of [29, 30])
    expect(
      fact(g("arrow", 6, { lotusAge: age }), "Instant shot consumed"),
    ).toBe(Number(age < 30));
});
const ay = (action: string, c: number, s = {}, a = 6) =>
  preview("kamisatoayaka", action, c, { atk: 1000, ...s }, a);
it("keeps Senho contact and infusion independent", () => {
  const r = ay("dash", 0, { dashTime: 2 });
  expect(fact(r, "Stamina spent")).toBe(40);
  expect(fact(r, "Stamina restored")).toBe(10);
  expect(fact(ay("dash", 0, {}, 3), "Stamina restored")).toBe(0);
  expect(
    ay("n4", 0, { dashAge: 5, contact: 5, skillAge: 6 }).packets,
  ).toHaveLength(3);
  expect(
    ay("n4", 0, { dashAge: 5, contact: 5, skillAge: 6 }).packets[2],
  ).toMatchObject({ element: "Physical", totalBonus: 0 });
});
it("limits C1 and clears the C6 bonus before its ten second recharge", () => {
  const s = { dashAge: 1, contact: 9, skillAge: 5, proc: 1, lastProc: 0.1 };
  const r = ay("charged", 6, s);
  expect(fact(r, "Skill cooldown reduction")).toBe(0.3);
  expect(
    fact(ay("n1", 1, { ...s, lastProc: 0.099 }), "Skill cooldown reduction"),
  ).toBe(0);
  expect(r.packets).toHaveLength(3);
  expect(r.packets[2].normal).toBeCloseTo(551.26 * 4.46 * 0.45);
  for (const age of [0.49, 0.5, 10.49, 10.5])
    expect(ay("charged", 6, { lastCharged: age }).packets[0].totalBonus).toBe(
      age < 0.5 || age >= 10.5 ? 2.98 : 0,
    );
});
it("resolves smaller storms and previous DEF reduction separately", () => {
  const r = ay("bloom", 4, { small: 2, stormAge: 5 });
  expect(r.packets).toHaveLength(3);
  expect(r.packets[2].normal).toBeCloseTo((2105.625 * 0.2 * 0.9) / 1.7);
  expect(ay("cut", 4, { stormAge: 6 }).packets[0].defense).toBe(0.5);
  expect(ay("skill", 5, { contact: 10 }).packets[0].normal).toBeCloseTo(
    2990 * 0.45,
  );
});
const eu = (action: string, c: number, s = {}, a = 6) =>
  preview("eula", action, c, { atk: 1000, ...s }, a);
it("respects Grimheart gain interval, cap, expiry and A4 reset", () => {
  expect(
    fact(eu("tap", 0, { hearts: 1, heartAge: 0.29 }), "Grimheart after action"),
  ).toBe(1);
  expect(
    fact(eu("tap", 0, { hearts: 1, heartAge: 0.3 }), "DEF after action"),
  ).toBe(1160);
  expect(eu("hold", 0, { hearts: 2, heartAge: 18 }).packets).toHaveLength(1);
  expect(fact(eu("burst", 0, { hearts: 2 }), "Grimheart after action")).toBe(2);
  expect(fact(eu("burst", 0, {}, 3), "Skill cooldown reset")).toBe(0);
});
it("separates Brands and A1 sword and applies C4 only below half HP", () => {
  const r = eu("hold", 5, { hearts: 2, enemyHp: 49 });
  expect(fact(r, "Skill cooldown")).toBe(4);
  expect(fact(r, "Physical bonus duration")).toBe(18);
  expect(r.packets).toHaveLength(4);
  expect(r.packets[0].normal).toBeCloseTo(3070 * 0.45);
  expect(r.packets[2].normal).toBeCloseTo(1200 * 0.5 * 1.045);
  expect(r.packets[3].normal).toBeCloseTo(4694.8 * 0.5 * 1.55 * 0.5 * 1.045);
  expect(eu("hold", 4, { hearts: 2, enemyHp: 50 }).packets[3].totalBonus).toBe(
    0.3,
  );
  expect(eu("hold", 0, { hearts: 2 }, 0).packets).toHaveLength(3);
});
it("expires RES and C1 independently and validates C6 gains", () => {
  expect(eu("n3", 1, { spent: 1, holdAge: 7 }).packets[1]).toMatchObject({
    effectiveResistance: 0.1,
    totalBonus: 0.3,
  });
  expect(eu("n5", 1, { spent: 1, holdAge: 12 }).packets[0].totalBonus).toBe(0);
  expect(
    eu("lightfall", 6, { hits: 10, rolls: 4 }).packets[0].base,
  ).toBeCloseTo(4694.8 + 19 * 959.2);
  expect(
    fact(eu("lightfall", 6, { hits: 20, rolls: 20 }), "Sword stacks"),
  ).toBe(30);
  expect(() => eu("lightfall", 6, { hits: 2, rolls: 3 })).toThrow(/exceed/);
  expect(() => eu("hold", 0, { hearts: 3 })).toThrow(/Invalid/);
});

it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
