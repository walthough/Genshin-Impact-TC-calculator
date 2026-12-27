import { expect, it } from "vitest";
import { fact, preview } from "./combatPreviewFixture";

it("spends Verdant before Moonridge and converts only three Dew", () => {
  const p = preview("lauma", "hold", 0, {
    dew: 2,
    moon: 3,
    em: 800,
    burstAge: 1,
  });
  expect(fact(p, "Verdant Dew remaining")).toBe(0);
  expect(fact(p, "Moonridge Dew remaining")).toBe(2);
  expect(fact(p, "Pale Hymn gained")).toBe(18);
  const solo = preview("lauma", "hold", 0, { moon: 2, em: 800 });
  expect(fact(solo, "Moon Song remaining")).toBe(2);
  expect(solo.packets[1].normal).toBeCloseTo(
    1.52 * 800 * 2 * 1.14 * (1 + 4800 / 2800) * 0.925,
  );
  expect(
    fact(preview("lauma", "skill", 0, { moon: 2 }), "Moonridge Dew remaining"),
  ).toBe(2);
  expect(() => preview("lauma", "hold", 0, { targets: 0 })).toThrow();
});

it("reports Illuga's observed Skill roll only for Skill hits", () => {
  for (const action of ["tap", "hold"])
    for (const particles of [4, 5])
      expect(
        fact(preview("illuga", action, 2, { particles }), "Geo particles"),
      ).toBe(particles);
  expect(fact(preview("illuga", "burst", 2), "Geo particles")).toBe(0);
  expect(() => preview("illuga", "tap", 2, { particles: 3 })).toThrow();
});

it("gates Ripple hits and separates the unused part of a Gravity window", () => {
  const tick = (lastTick: number) =>
    preview("columbina", "tick", 0, { ripple: 6, lastTick });
  expect(tick(1.999).packets).toHaveLength(0);
  expect(tick(2).packets).toHaveLength(1);
  const p = preview("columbina", "gravity", 2, { ripple: 6, points: 46.6 });
  expect(
    fact(p, "Qualifying time after Interference (enter separately)"),
  ).toBeCloseTo(1);
  expect(fact(p, "Gravity remaining")).toBe(0);
});

it("keeps the Domain grant quota independent of Dew consumption", () => {
  for (const grants of [2, 3]) {
    const p = preview("columbina", "reaction", 0, {
      domain: 1,
      type: 2,
      grants,
    });
    expect(fact(p, "Moonridge grants this window")).toBe(3);
    expect(fact(p, "Moonridge Dew remaining")).toBe(3 - grants);
  }
});

it("retains prior shield ATK until a new shield and separates EM sharing", () => {
  const s = { atk: 2000, barrierAtk: 1000, skillAge: 1, permutationAtk: 1500 };
  const p = preview("ineffa", "burst", 0, s);
  expect(fact(p, "Shield before damage")).toBeCloseTo(3598.5159);
  expect(fact(p, "Ineffa and active character EM")).toBe(90);
  expect(p.packets[0].base).toBeCloseTo(2000 * 6.768);
  const fresh = preview("ineffa", "burst", 2, s);
  expect(fact(fresh, "Shield before damage")).toEqual(
    fact(preview("ineffa", "skill", 2, { atk: 2000 }), "Shield before damage"),
  );
});

it("excludes only the supplied ATK from Flins's EM conversion", () => {
  const s = { atk: 1500, baseAtk: 500, excludedAtk: 500 };
  const p = preview("flins", "burst", 4, s);
  expect(fact(p, "EM added")).toBe(110);
  expect(fact(p, "ATK")).toBe(1600);
  expect(fact(p, "Party Lunar-Charged base increase")).toBeCloseTo(11.2);
  expect(fact(preview("flins", "burst", 0, s), "EM added")).toBe(80);
  expect(() =>
    preview("flins", "burst", 4, { ...s, excludedAtk: 1501 }),
  ).toThrow();
});
