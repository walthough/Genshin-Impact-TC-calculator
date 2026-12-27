import { expect, it } from "vitest";
import { fact, preview } from "./combatPreviewFixture";

it("shares Furina's Salon particle clock independently of C4", () => {
  for (const action of ["usher", "crabaletta", "chevalmarin"]) {
    const ready = preview("furina", action, 4, {
      salon: 5,
      particle: 2.5,
      refund: 2,
    });
    expect(fact(ready, "Hydro particles")).toBe(1);
    expect(fact(ready, "Energy restored")).toBe(0);
    const early = preview("furina", action, 4, { salon: 5, particle: 2.49 });
    expect(fact(early, "Hydro particles")).toBe(0);
    expect(fact(early, "Energy restored")).toBe(4);
    expect(
      fact(preview("furina", action, 0, { salon: 30 }), "Hydro particles"),
    ).toBe(0);
  }
  for (const action of ["skill", "singer"])
    expect(
      fact(
        preview("furina", action, 0, {
          salon: 1,
          pneuma: Number(action === "singer"),
        }),
        "Hydro particles",
      ),
    ).toBe(0);
});

it("applies Sigewinne C2 between the first Bubblebalm and the delayed Blade", () => {
  const hit = (c: number, shred: number) =>
    preview("sigewinne", "bounce", c, { shred }).packets.map(
      (p) => p.effectiveResistance,
    );
  expect(hit(1, 0)).toEqual([0.1, 0.1]);
  expect(hit(2, 8)).toEqual([0.1, expect.closeTo(-0.25)]);
  expect(hit(2, 7.99)).toEqual([expect.closeTo(-0.25), expect.closeTo(-0.25)]);
});

it("counts Yelan marks for particles but requires a hit for a Lifeline wave", () => {
  const s = { marked: 3, dodged: 1, burstAge: 1 };
  const miss = preview("yelan", "skill", 2, s);
  expect(miss.packets).toHaveLength(0);
  expect(fact(miss, "Hydro particles")).toBe(4);
  expect(
    fact(preview("yelan", "skill", 0, { marked: 0 }), "Hydro particles"),
  ).toBe(0);
  expect(preview("yelan", "lifelineThrow", 2, s).packets).toHaveLength(0);
  expect(
    preview("yelan", "lifelineThrow", 2, { ...s, dodged: 0 }).packets,
  ).toHaveLength(4);
  expect(preview("yelan", "throw", 2, s).packets).toHaveLength(4);
});

it("estimates Judgment first hit from live Droplets only", () => {
  const first = (drops: number, dropAge = 0) =>
    fact(
      preview("neuvillette", "charge", 0, { drops, dropAge }),
      "Estimated first Judgment hit from charge start",
    );
  expect([0, 1, 2, 3].map((n) => first(n))).toEqual([221, 9 + 153, 9 + 98, 9]);
  expect(first(3, 15)).toBe(221);
});

it("stops drain before the beam endpoint, including extensions", () => {
  const drain = (elapsed: number, extra = 0) =>
    fact(
      preview("neuvillette", "loss", 6, { hp: 40000, elapsed, extra }),
      "HP loss",
    );
  expect([0.5, 1, 1.5, 2, 2.5, 3].map((t) => drain(t))).toEqual([
    3200, 3200, 3200, 3200, 3200, 0,
  ]);
  expect(drain(3, 1)).toBe(3200);
  expect(drain(4, 1)).toBe(0);
});

it("uses the Lunar-Bloom teammate's stats and only previous Nilou C2 reduction", () => {
  const s = {
    hp: 70000,
    allyEm: 900,
    mastery: 1,
    bounty: 1,
    extra: 200,
    lunarBase: 1000,
    lunarRate: 25,
    lunarCrit: 100,
    lunarFlat: 100,
    lunarBaseBonus: 10,
    lunarBonus: 20,
    lunarElevation: 25,
  };
  const hit = preview("nilou", "lunar", 6, { ...s, bloom: 9.99 });
  const normal = (1100 * 3.2 + 100) * 1.25 * 1.125;
  expect(fact(hit, "Lunar-Bloom damage")).toBeCloseTo(normal);
  expect(fact(hit, "Lunar-Bloom critical damage")).toBeCloseTo(normal * 2);
  expect(fact(hit, "Lunar-Bloom average damage")).toBeCloseTo(normal * 1.25);
  expect(
    fact(
      preview("nilou", "lunar", 6, { ...s, bloom: 10 }),
      "Lunar-Bloom damage",
    ),
  ).toBeCloseTo((1100 * 3.2 + 100) * 1.25 * 0.9);
  expect(() => preview("nilou", "lunar", 2, { lunarBase: -1 })).toThrow();
});
