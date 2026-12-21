import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const l = (action: string, c = 6, s = {}, asc = 6) =>
  preview(
    "lynette",
    action,
    c,
    { atk: 1000, baseAtk: 500, hp: 10000, ...s },
    asc,
  );
it("applies healing before each current HP deduction", () => {
  const v = l("hold", 5, { hpPercent: 50, blade: 10 });
  expect(v.packets.map((x) => x.base)).toEqual([3350, 390]);
  expect(fact(v, "HP loss 1")).toBe(450);
  expect(fact(v, "HP loss 2")).toBe(423);
  expect(fact(v, "HP after drain")).toBeCloseTo(7500 * 0.94 ** 4);
  expect(fact(l("press", 0, { hpPercent: 90 }), "HP loss 1")).toBe(600);
  expect(fact(l("hold", 1, { hit: 0 }), "HP after drain")).toBeUndefined();
});
it("checks Shadowsign, charge unlock and blade lockout independently", () => {
  expect(fact(l("hold", 1), "Vortex created")).toBe(1);
  expect(fact(l("hold", 1, { mark: 0 }), "Vortex created")).toBe(0);
  expect(fact(l("press", 4), "Maximum charges")).toBe(2);
  expect(fact(l("press", 3), "Maximum charges")).toBe(1);
  expect(l("press", 0, { blade: 9.99 }).packets.map((x) => x.base)).toEqual([
    2680,
  ]);
});
it("recomputes party ATK independently of Box conversion", () => {
  const s = { types: 4, burstAge: 9.99, absorbed: 2 };
  const p = l("shot", 3, s).packets;
  expect(p).toHaveLength(2);
  expect(p[0].base).toBeCloseTo(627);
  expect(p[0].bonusMultiplier).toBe(1.15);
  expect(l("box", 3, { ...s, burstAge: 10 }).packets[0].base).toBe(640);
  expect(l("box", 3, { ...s, burstAge: 12 }).packets).toHaveLength(0);
  expect(l("shot", 1, s, 0).packets).toHaveLength(1);
  expect(l("shot", 1, s, 0).packets[0].bonusMultiplier).toBe(1);
  expect(l("shot", 1, { burstAge: 1 }).packets).toHaveLength(0);
  expect(l("burst", 3, { types: 1 }).packets[0].base).toBeCloseTo(1081.6);
});
it("infuses both slashes and stacks only Anemo Box damage", () => {
  expect(
    l("charged", 6, { thrust: 5.99 }).packets.map((p) => p.bonusMultiplier),
  ).toEqual([1.2, 1.2]);
  expect(
    l("n3", 6, { thrust: 6 }).packets.map((p) => p.bonusMultiplier),
  ).toEqual([1, 1]);
  const s = { burstAge: 1, absorbed: 4, thrust: 1 };
  expect(l("box", 6, s).packets[0].bonusMultiplier).toBeCloseTo(1.35);
  expect(l("shot", 6, s).packets[0].bonusMultiplier).toBe(1.15);
});
it("evaluates every Lynette action at C6", () => {
  for (const a of Object.keys(characterCombatAdapter("lynette")!.actions)) l(a);
});
