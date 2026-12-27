import { expect, it } from "vitest";
import { fact, preview } from "./combatPreviewFixture";

it("caps Pact surplus at missing HP only after repaying Bond", () => {
  const s = { hp: 10000, age: 1, bond: 100 };
  for (const [hpPercent, restored] of [
    [100, 0],
    [95, 500],
    [80, 1000],
  ]) {
    const p = preview("clorinde", "impale", 0, { ...s, hpPercent });
    expect(fact(p, "Healing after Bond")).toBeCloseTo(1000);
    expect(fact(p, "HP restored")).toBeCloseTo(restored);
  }
  const heal = preview("clorinde", "heal", 0, { ...s, hpPercent: 50 });
  expect(fact(heal, "HP restored")).toBe(0);
  expect(fact(heal, "Bond after action")).toBeCloseTo(110);
});

it("limits Balemoon Rising healing without changing the absorbed Bond", () => {
  const s = { hp: 10000, atk: 1000, mark: 1, hpPercent: 99 };
  const p = preview("arlecchino", "burst", 6, s);
  expect(fact(p, "Healing after Bond")).toBe(8000);
  expect(fact(p, "HP restored")).toBe(100);
  expect(fact(p, "Bond after action")).toBe(0);
  expect(() => preview("arlecchino", "burst", 6, { hpPercent: 101 })).toThrow();
});

it("clears tap Subtlety on expiry or early exit without granting Ruin", () => {
  for (const state of [{ mode: 12.5 }, { mode: 3, exited: 1 }]) {
    const s = { ...state, points: 60, ext: 1, one: 3 };
    const p = preview("skirk", "burst", 6, s);
    expect(p.packets).toHaveLength(0);
    expect(fact(p, "Subtlety left")).toBe(0);
    expect(fact(p, "Wither remaining")).toBe(0);
    expect(fact(p, "Sever left")).toBe(1);
    expect(fact(preview("skirk", "hold", 0, s), "Subtlety left")).toBe(45);
  }
  const live = preview("skirk", "burst", 0, { mode: 12.49, points: 60 });
  expect(fact(live, "Wither remaining")).toBe(10);
  expect(preview("skirk", "burst", 0, { points: 60 }).packets).toHaveLength(6);
});

it("spends the first returned pair on upgrade and keeps odd stock", () => {
  const s = { queued: 5, atk: 1000 };
  const p = preview("emilie", "restore", 2, s);
  expect(p.packets.map((hit) => hit.base)).toEqual([6000]);
  expect(fact(p, "Case level after event")).toBe(2);
  expect(fact(p, "Unspent Scents")).toBe(1);
  expect(preview("emilie", "restore", 2, s, 0).packets).toHaveLength(0);
  expect(() => preview("emilie", "restore", 2, { queued: 1.5 })).toThrow();
});

it("preserves pre-stow stock and resolves sequential Cologne resistance", () => {
  const s = { age: 21, levelTwo: 1, stock: 1, queued: 3, last: 7.99 };
  const p = preview("emilie", "restore", 2, s);
  expect(p.packets.map((hit) => hit.effectiveResistance)).toEqual([
    0.1,
    expect.closeTo(-0.2),
  ]);
  expect(fact(p, "Unspent Scents")).toBe(0);
  expect(
    preview("emilie", "restore", 2, { ...s, last: 8 }).packets,
  ).toHaveLength(0);
  expect(preview("emilie", "burst", 2, s).packets).toHaveLength(0);
});

it("compares both reported Focused counts without adding the initial photo", () => {
  for (const hits of [8, 9]) {
    const p = preview("charlotte", "series", 0, { hits, atk: 1000 });
    expect(p.packets).toHaveLength(hits);
    expect(
      p.packets.every((hit) => hit.kind === "skill" && hit.base === 406),
    ).toBe(true);
  }
  expect(() => preview("charlotte", "series", 0, { hits: 10 })).toThrow();
});
