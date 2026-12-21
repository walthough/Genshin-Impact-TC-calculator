import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const neu = (action: string, c = 6, s = {}, asc = 6) =>
  preview("neuvillette", action, c, { atk: 1000, hp: 40000, ...s }, asc);
it("tracks distinct reaction families, entry and expiry", () => {
  const s = { electro: 29.99, bloom: 3, entry: 2 };
  const v = neu("beam", 2, s);
  expect(v.packets[0].base).toBeCloseTo(2927.44 * 1.6);
  expect(v.packets[0].critical).toBeCloseTo(v.packets[0].normal * 1.92);
  expect(neu("beam", 2, { ...s, electro: 30 }).packets[0].base).toBeCloseTo(
    2927.44 * 1.25,
  );
  expect(neu("beam", 0, { crystal: 1 }).packets[0].base).toBeCloseTo(
    2927.44 * 1.1,
  );
  expect(neu("beam", 0, s, 0).packets[0].base).toBeCloseTo(2927.44);
  expect(neu("charged", 2, s).packets[0].base).toBeCloseTo(1368);
});
it("checks dynamic Hydro bonus separately from drain ticks", () => {
  for (const [hpPercent, bonus] of [
    [30, 0],
    [50, 0.12],
    [80, 0.3],
    [100, 0.3],
  ])
    expect(
      neu("beam", 0, { hpPercent }).packets[0].bonusMultiplier,
    ).toBeCloseTo(1 + bonus);
  expect(fact(neu("loss", 0, { hpPercent: 50, elapsed: 0.5 }), "HP loss")).toBe(
    0,
  );
  expect(
    fact(neu("loss", 0, { hpPercent: 50.1, elapsed: 0.5 }), "HP loss"),
  ).toBe(3200);
  expect(fact(neu("loss", 0, { elapsed: 0.75 }), "HP loss")).toBe(0);
  expect(neu("beam", 0, { elapsed: 3 }).packets).toHaveLength(0);
});
it("separates charging from C6 absorption and C4 refunds", () => {
  const v = neu("charge", 4, { drops: 3, dropAge: 14.99, refund: 4 });
  expect(fact(v, "Healing")).toBe(19200);
  expect(fact(v, "New Droplets")).toBe(1);
  expect(fact(neu("charge", 4, { drops: 3, dropAge: 15 }), "Healing")).toBe(0);
  expect(fact(neu("heal", 4, { off: 1 }), "New Droplets")).toBe(0);
  expect(
    fact(neu("absorb", 6, { elapsed: 2.99, refund: 3.99 }), "New Droplets"),
  ).toBe(0);
  expect(fact(neu("absorb", 6, { elapsed: 2.99 }), "Judgment duration")).toBe(
    4,
  );
  expect(fact(neu("absorb", 5), "Judgment duration")).toBe(3);
  expect(() => neu("charge", 6, { drops: 4 })).toThrow();
});
it("splits additional currents and checks HP versus ATK scaling", () => {
  const s = { extra: 1, elapsed: 3, last: 2, frozen: 1, swirl: 2 };
  const v = neu("beam", 6, s);
  expect(v.packets.map((x) => x.base)).toEqual([
    expect.closeTo(4680.5),
    5000,
    5000,
  ]);
  expect(neu("beam", 6, { ...s, last: 1.99 }).packets).toHaveLength(1);
  expect(neu("skill", 0, { thorn: 10 }).packets.map((x) => x.base)).toEqual([
    expect.closeTo(5145.6),
    208,
  ]);
  expect(fact(neu("skill", 0, { miss: 1 }), "New Droplets")).toBe(0);
  const burst = neu("burst");
  expect(burst.packets.map((x) => x.base)).toEqual([
    expect.closeTo(11128.92),
    expect.closeTo(4552.72),
    expect.closeTo(4552.72),
  ]);
  expect(fact(burst, "New Droplets")).toBe(6);
});
it("evaluates every neuvillette action at C6", () => {
  for (const action of Object.keys(
    characterCombatAdapter("neuvillette")!.actions,
  ))
    preview("neuvillette", action, 6);
});
