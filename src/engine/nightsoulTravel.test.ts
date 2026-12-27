import { expect, it } from "vitest";
import { preview, fact } from "./combatPreviewFixture";

it("heals independently on C6 Hold hits while sharing a single refund", () => {
  const shot = (s = {}, c = 6) =>
    preview("ifa", "hold", c, {
      points: 5,
      em: 0,
      healingBonus: 25,
      roll: 1,
      ...s,
    });
  expect(fact(shot(), "Healing per member")).toBeCloseTo(159.49725);
  expect(fact(shot(), "Energy restored")).toBe(6);
  for (const p of [
    shot({ hit: 0 }),
    shot({ extraHit: 0 }),
    shot({ roll: 0 }),
    shot({}, 5),
  ]) {
    expect(p.packets).toHaveLength(1);
    expect(fact(p, "Healing per member")).toBeCloseTo(79.748625);
  }
  expect(fact(shot({ hit: 0, refund: 7.999 }), "Energy restored")).toBe(0);
  expect(fact(shot({ hit: 0, extraHit: 0 }), "Healing per member")).toBe(0);
});

it("uses the drained hover balance for Rescue and falls back to fuel", () => {
  const move = (s = {}) =>
    preview("ifa", "cancel", 6, {
      points: 8,
      travel: 10,
      combat: 0,
      others: 15,
      ...s,
    });
  expect(fact(move(), "Rescue Essentials")).toBe(0);
  expect(fact(move({ fuel: 1 }), "Rescue Essentials")).toBe(15);
  expect(fact(move({ points: 0, fuel: 1 }), "Travel Phlogiston spent")).toBe(8);
  expect(() => move({ combat: 1 })).toThrow(/Split/);
});

it("discounts surfing before checking Bite eligibility and requires observed overlap", () => {
  const move = (s = {}, c = 1) =>
    preview("mualani", "bite", c, { points: 10, travel: 10, ...s });
  expect(move().packets).toHaveLength(0);
  expect(fact(move({ combat: 0 }), "Nightsoul")).toBe(3);
  expect(fact(move({ liquid: 1 }), "Nightsoul")).toBe(3.5);
  expect(fact(move({ liquid: 2, combat: 0 }, 0), "Nightsoul")).toBe(7.5);
  expect(() => move({ liquid: 2, combat: 0 })).toThrow(/combined/);
  expect(
    fact(
      move({ liquid: 2, combat: 0, combined: 80, points: 0, fuel: 1 }),
      "Travel Phlogiston spent",
    ),
  ).toBe(2);
  expect(() => move({ liquid: 1, fuel: 1 })).toThrow(/Natlan/);
});

const va = (action: string, s = {}, c = 0) => preview("varesa", action, c, s);
it("tracks serial base recharge independently of the extra Tap", () => {
  const s = { passion: 1, points: 40, charges: 0, recharge: 8.999 };
  const bonus = va("skill", s);
  expect(fact(bonus, "Extra Tap left")).toBe(0);
  expect(fact(bonus, "Recharge progress")).toBe(8.999);
  expect(() => va("hold", s)).toThrow(/charge/);
  expect(() => va("skill", { ...s, bonusSpent: 1 })).toThrow(/charge/);
  expect(fact(va("hold", { ...s, recharge: 9 }), "Base charges left")).toBe(0);
  expect(fact(va("skill", { ...s, recharge: 11 }), "Recharge progress")).toBe(
    2,
  );
  expect(fact(va("skill", { ...s, recharge: 18 }), "Base charges left")).toBe(
    2,
  );
  expect(fact(va("low", { points: 15 }), "Extra Tap left")).toBe(1);
});

it("ends Passion on depletion or observed early exit even during fueled Onrush", () => {
  const s = { passion: 2, points: 7, onrush: 1, travel: 10, fuel: 1 };
  expect(fact(va("n1", s, 1), "Fiery Passion after")).toBe(0);
  expect(
    fact(va("n1", { ...s, points: 0 }, 1), "Travel Phlogiston spent"),
  ).toBe(7);
  expect(
    fact(va("n1", { ...s, points: 10, exited: 1 }, 1), "Extra Tap left"),
  ).toBe(0);
  expect(() => va("n1", { ...s, onrush: 0 }, 1)).toThrow(/Onrush/);
});
