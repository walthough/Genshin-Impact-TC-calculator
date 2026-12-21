import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const p = (a: string, c = 6, s = {}, asc = 6) =>
  preview("kaedeharakazuha", a, c, { atk: 1000, em: 800, ...s }, asc);
it("orders Soumon before Midare and uses both plunge bonuses", () => {
  const s = {
    skillAge: 4.99,
    air: 1,
    absorbed: 1,
    burstAge: 7.99,
    Pyro: 1,
    PyroEM: 750,
  };
  const v = p("high", 6, s);
  expect(v.packets.map((x) => x.base)).toEqual([
    2000,
    expect.closeTo(2043.855),
  ]);
  expect(v.packets[0].bonusMultiplier).toBeCloseTo(3.3);
  expect(v.packets[1].bonusMultiplier).toBe(3);
  expect(p("high", 6, { ...s, skillAge: 5 }).packets[1].bonusMultiplier).toBe(
    1,
  );
  expect(p("low", 6, { ...s, skillAge: 10 }).packets).toHaveLength(1);
  expect(p("collision", 6, s).packets).toHaveLength(1);
  expect(p("high", 0, s, 0).packets).toHaveLength(1);
});
it("checks independent A4 grants and single C2 EM application", () => {
  const s = {
    burstAge: 1,
    swirled: 1,
    Hydro: 7.99,
    HydroEM: 700,
    Electro: 8,
    ElectroEM: 900,
  };
  const v = p("swirl", 2, s);
  expect(fact(v, "Kazuha EM")).toBe(1000);
  expect(fact(v, "Pyro bonus")).toBe(40);
  expect(fact(v, "Hydro bonus")).toBe(28);
  expect(fact(v, "Electro bonus")).toBe(0);
  expect(fact(p("stellar", 2, { ...s, burstAge: 8 }), "Pyro bonus")).toBe(32);
  expect(fact(p("swirl", 2, { ...s, inside: 0 }), "Active ally EM bonus")).toBe(
    0,
  );
  expect(v.swirl?.normal).toBeCloseTo(
    1446.853458 * 0.6 * (1 + 16 / 3) * 0.9,
    1,
  );
});
it("uses cast A4 for the absorbed packet only", () => {
  const s = { burstAge: 1, absorbed: 2, Hydro: 1, HydroEM: 800, snapshot: 20 };
  const v = p("tick", 5, s);
  expect(v.packets.map((x) => x.base)).toEqual([450, 1500]);
  expect(v.packets.map((x) => x.bonusMultiplier)).toEqual([1.2, 1]);
  expect(p("tick", 5, { ...s, burstAge: 8 }).packets).toHaveLength(0);
});
it("resets cooldown and checks Energy before each gain", () => {
  expect(fact(p("burst", 1), "Skill reset")).toBe(1);
  expect(fact(p("press", 1), "Cooldown")).toBeCloseTo(5.4);
  expect(fact(p("hold", 1), "Cooldown")).toBeCloseTo(8.1);
  expect(p("hold", 3).packets[0].base).toBe(3260);
  for (const [a, n] of Object.entries({ press: 3, hold: 4, glide: 2 })) {
    expect(fact(p(a, 4, { energy: 44 }), "Energy restored")).toBe(n);
    expect(fact(p(a, 4, { energy: 45 }), "Energy restored")).toBe(0);
  }
});
it("evaluates every Kazuha action at C6", () => {
  for (const a of Object.keys(
    characterCombatAdapter("kaedeharakazuha")!.actions,
  ))
    p(a);
});
