import { expect, it } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
it("spends Cannon resources on a miss without hit effects", () => {
  const p = preview("kinich", "cannon", 6, {
    points: 20,
    skillAge: 1,
    miss: 1,
    bounce: 1,
    latest: 3,
  });
  expect(p.packets).toHaveLength(0);
  for (const label of [
    "Dendro particles",
    "Desolation active",
    "Nightsoul after action",
    "Dendro RES reduction after hit",
  ])
    expect(fact(p, label)).toBe(0);
  expect(fact(p, "Hunter stacks consumed")).toBe(1);
  expect(fact(p, "C4 Energy")).toBe(5);
  expect(fact(p, "Expanded Cannon area")).toBe(1);
});
it("checks party Transmission cooldown before Sigil, grapple and fallback swing", () => {
  const go = (s = {}) =>
    preview("kinich", "transfer", 0, { transmission: 10, ...s });
  expect(fact(go({ transmission: 9.99 }), "Transmission")).toBe("On cooldown");
  expect(fact(go({ sigil: 1 }), "Skill cooldown")).toBe(0);
  expect(fact(go({ sigil: 1 }), "Blessing remaining")).toBe(0);
  expect(fact(go(), "Blessing remaining")).toBe(10);
  expect(fact(go({ combat: 0 }), "Skill cooldown")).toBeCloseTo(7.2);
});
it("shares C1 refund on Hold mount and caps immediate C2 recovery", () => {
  const cast = (c = 1, s = {}) =>
    preview("kachina", "skill", c, { hold: 1, pickup: 1, ...s });
  expect(fact(cast(), "Energy restored")).toBe(3);
  expect(fact(cast(1, { refund: 4.99 }), "Energy restored")).toBe(0);
  expect(fact(cast(1, { hold: 0 }), "Shards absorbed")).toBe(0);
  expect(fact(cast(0), "Shards absorbed")).toBe(0);
  expect(
    fact(
      preview("kachina", "burst", 2, { points: 60 }),
      "Nightsoul points remaining",
    ),
  ).toBe(60);
  for (const fuel of [0, 1])
    expect(
      fact(
        preview("kachina", "auto", 0, { points: 10, fuel }),
        "Maintained by Phlogiston after event",
      ),
    ).toBe(fuel);
});
it("can enter measured zero Scale recovery without spending Surging Force", () => {
  const tick = (recovery: number) =>
    preview("iansan", "restore", 6, {
      points: 30,
      scale: 2,
      distance: 1,
      force: 2,
      recovery,
    });
  expect(fact(tick(0), "Points after event")).toBe(30);
  expect(fact(tick(0), "Surging Force remaining")).toBe(2);
  expect(fact(tick(-1), "Points after event")).toBe(34.5);
  expect(() => tick(-0.5)).toThrow();
});
it("orders overlapping ally and Hypersense events at threshold and cap", () => {
  const hit = (points: number, gainFirst: number, s = {}) =>
    preview("ororon", "aligned", 0, {
      points,
      gainFirst,
      simultaneous: 1,
      skillAge: 1,
      gainAge: 0.3,
      last: 1.8,
      ...s,
    });
  expect(hit(5, 1).packets).toHaveLength(1);
  expect(hit(5, 0).packets).toHaveLength(0);
  expect(fact(hit(80, 1), "Nightsoul points")).toBe(70);
  expect(fact(hit(80, 0), "Nightsoul points")).toBe(75);
  expect(fact(hit(5, 1, { gainAge: 0.299 }), "Nightsoul points")).toBe(5);
  expect(fact(hit(5, 1, { last: 1.799 }), "Nightsoul points")).toBe(10);
  expect(fact(hit(5, 1, { gains: 10 }), "Nightsoul points")).toBe(5);
});
it("discounts surf cost and hands off to fuel only when available", () => {
  const move = (s = {}) =>
    preview("mualani", "move", 1, { points: 10, travel: 10, momentum: 2, ...s });
  expect(fact(move(), "Momentum")).toBe(0);
  expect(fact(move({ fuel: 1 }), "Momentum")).toBe(2);
  expect(() => move({ fuel: 1, travel: 12 })).toThrow(/Split travel/);
});
it("settles C2 before a movement segment and scales C1 on both targets", () => {
  const move = (points: number) => preview("mualani", "move", 2, {
    points,
    prior: 2,
    picked: 2,
    secondPickup: 2,
    credited: 4,
    travel: 6,
  });
  expect(fact(move(1), "Nightsoul")).toBe(3);
  expect(fact(move(59), "Nightsoul")).toBe(54);
  const b = preview("mualani", "bite", 1, {
    hp: 10000,
    points: 1,
    momentum: 3,
    others: 1,
  });
  expect(b.packets).toHaveLength(2);
  for (const hit of b.packets) expect(hit.base).toBeCloseTo(9408.4);
});
