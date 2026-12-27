import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";

it("keeps Alyosha's maul and field intervals independent", () => {
  const s = { burst: 5, mark: 1, fieldHit: 2, maulHit: 1.999 };
  expect(fact(preview("alyosha", "field", 2, s), "Mark remaining")).toBe(15);
  const blocked = preview("alyosha", "maul", 2, s);
  expect(blocked.packets).toHaveLength(0);
  expect(fact(blocked, "Mark remaining")).toBe(14);
  expect(fact(blocked, "Active healing")).toBeUndefined();
  const ready = { ...s, fieldHit: 1.99, maulHit: 2 };
  expect(preview("alyosha", "field", 2, ready).packets).toHaveLength(0);
  expect(
    fact(preview("alyosha", "maul", 2, ready), "Precision stacks after action"),
  ).toBe(1);
});

it("checks Lohen's split Joy hits even when the opener is blocked", () => {
  const joy = (s = {}) =>
    fact(
      preview("lohen", "n3", 0, { mode: 2, gap2: 0.04, gap3: 0.06, ...s }),
      "Joy",
    );
  expect(joy()).toBe(34);
  expect(joy({ gap2: 0.03, gap3: 0.07 })).toBe(34);
  expect(joy({ gap3: 0.059 })).toBe(17);
  expect(joy({ lastJoy: 0.06 })).toBe(17);
  expect(joy({ gap2: 0.1, gap3: 0.1 })).toBe(51);
  expect(joy({ gap2: 0.1, gap3: 0.1, uses: 3 })).toBe(0);
  expect(() => joy({ gap2: -2 })).toThrow();
});
it("ends Masterstroke on swap without clearing C4's separate refund", () => {
  const burst = (mode: number, full = 1) =>
    preview("lohen", "burst", 4, { mode, full, swapped: 1, will: 150 });
  expect(fact(burst(5), "Masterstroke remaining")).toBe(0);
  expect(fact(burst(5), "Will to Win")).toBe(0);
  expect(fact(burst(14.999), "Energy restored")).toBe(15);
  expect(fact(burst(15), "Energy restored")).toBe(0);
  expect(fact(burst(5, 0), "Energy restored")).toBe(0);
});
it("does not refresh carried Beacons when the Steady Core consumes all new ones", () => {
  const burst = (beacons: number) =>
    preview("mitya", "burst", 0, { core: 2, created: 7, beacons });
  expect(fact(burst(4), "Beacon lifetime remaining")).toBe(3);
  expect(fact(burst(3), "Beacon lifetime remaining")).toBe(10);
  expect(burst(4).packets).toHaveLength(4);
});
it("shares Nicole's Pyro shred without sharing Guidance or stacking reductions", () => {
  const ally = (owner: number, active: number) =>
    preview("nicole", "ally", 2, { owner, active, skillAge: 6, elemental: 1 });
  const label = "Recipient element RES reduction";
  expect(fact(ally(1, 1), "Guidance")).toBe(0);
  const p = preview("nicole", "projection", 2, {
    owner: 1,
    active: 1,
    skillAge: 6,
    elemental: 1,
    burstAge: 2,
    unity: 1,
    atk: 1000,
    allyAtk: 1000,
  });
  expect(p.packets[0].normal).toBeCloseTo(1382.5 * 0.99 * 0.5 * 1.075);
  expect(fact(ally(1, 1), label)).toBe(25);
  expect(fact(ally(1, 3), label)).toBe(25);
  expect(fact(ally(2, 1), label)).toBe(0);
  expect(fact(ally(2, 3), label)).toBe(25);
});
it("separates Grace eligibility from shield ATK", () => {
  const s = { atk: 3000, snapshot: 2000 };
  const p = preview("nicole", "skill", 3, s);
  expect(fact(p, "Shield at creation")).toBeCloseTo(
    (27648 / 10000) * 3000 + 1837.4,
  );
  const later = preview("nicole", "ally", 3, {
    ...s,
    skillAge: 4,
    shieldAtk: 3100,
  });
  expect(fact(later, "Grace ATK")).toBe(fact(p, "Grace ATK"));
  expect(fact(later, "Shield at creation")).toBeCloseTo(2.7648 * 3100 + 1837.4);
});
it("intersects Odette's replacement window with the prior Coda cooldown", () => {
  const window = (a: string, last: number, summon = 4) =>
    fact(
      preview("odette", a, 0, { last, summon }),
      "Coda window remaining after cooldown",
    );
  expect(window("burst", 9)).toBe(0);
  expect(window("skill", 10)).toBe(1);
  expect(window("wing", 15)).toBe(2);
  expect(window("coda", 15)).toBe(0);
  expect(window("plume", -1, 6)).toBe(0);
});
