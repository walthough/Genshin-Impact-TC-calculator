import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const p = (a: string, c = 6, s = {}, asc = 6) =>
  preview("ifa", a, c, { atk: 1000, em: 200, ...s }, asc);
it("applies C2 above sixty, including other party points, only while hovering", () => {
  const s = { points: 50, others: 10, swirled: 2 };
  expect(fact(p("swirl", 2, s), "Rescue Essentials")).toBe(60);
  expect(fact(p("swirl", 2, { ...s, others: 11 }), "Rescue Essentials")).toBe(
    65,
  );
  expect(fact(p("skill", 2, { others: 30 }), "Rescue Essentials")).toBe(200);
  expect(fact(p("skill", 1, { others: 90 }), "Rescue Essentials")).toBe(150);
  expect(fact(p("swirl", 2, { others: 100 }), "Rescue Essentials")).toBe(0);
  expect(fact(p("skill", 2, {}, 0), "Rescue Essentials")).toBe(0);
  expect(p("swirl", 2, s).swirl?.normal).toBeCloseTo(
    1446.853458 * 0.6 * (1 + 3200 / 2200 + 0.9) * 0.9,
    1,
  );
});
it("separates Hold followup and checks both timed EM sources", () => {
  const s = { points: 25, roll: 1, night: 9.99, burstAge: 14.99, refund: 8 };
  const v = p("hold", 6, s);
  expect(v.packets.map((x) => x.base)).toEqual([1667, 1200]);
  expect(fact(v, "Healing per member")).toBeCloseTo(
    2 * (380 * 0.252 + 63.7989),
  );
  expect(fact(v, "Energy restored")).toBe(6);
  expect(p("tap", 6, s).packets).toHaveLength(1);
  const plain = p("tap", 6, { ...s, night: 10, burstAge: 15, refund: 7.99 });
  expect(fact(plain, "Healing per member")).toBeCloseTo(114.1989);
  expect(fact(plain, "Energy restored")).toBe(0);
  expect(() => p("tap")).toThrow();
});
it("distinguishes cancel, landing, Transmission and emergency healing", () => {
  expect(fact(p("cancel", 0, { points: 30 }), "Points remaining")).toBe(30);
  expect(fact(p("high", 0, { points: 30 }), "Points remaining")).toBe(0);
  expect(fact(p("swap", 0, { transmission: 10 }), "Points remaining")).toBe(32);
  const s = { area: 1, phlogiston: 10, percent: 39.99, last: 10 };
  expect(fact(p("rescue", 0, s), "Emergency healing")).toBe(4000);
  for (const t of [
    { percent: 40 },
    { last: 9.99 },
    { area: 0 },
    { phlogiston: 9 },
  ])
    expect(fact(p("rescue", 0, { ...s, ...t }), "Emergency healing")).toBe(0);
});
it("caps targets and resolves marks separately", () => {
  expect(fact(p("burst", 5, { targets: 5 }), "Marks applied")).toBe(4);
  expect(p("mark", 5, { aura: 3 }).packets[0].base).toBe(1362);
  expect(p("mark").packets).toHaveLength(0);
});
it("keeps Stellar Swirl and Lunar-Charged scaling separate", () => {
  const base = p("skill", 0, { others: 70 });
  expect(fact(base, "Stellar Swirl bonus")).toBe(36);
  expect(fact(base, "Lunar-Charged bonus")).toBe(30);
  expect(fact(p("skill", 2, { others: 8 }), "Stellar Swirl bonus")).toBe(48);
  expect(fact(p("high", 2, { points: 80 }), "Stellar Swirl bonus")).toBe(0);
});
it("evaluates every Ifa action at C6", () => {
  for (const a of Object.keys(characterCombatAdapter("ifa")!.actions))
    p(a, 6, { points: ["tap", "hold"].includes(a) ? 1 : 0 });
});
