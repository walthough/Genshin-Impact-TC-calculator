import { resolveBuffs } from "./buffs";
import { expect, it } from "vitest";
import { preview, fact } from "./combatPreviewFixture";

it("Chongyun A1 grants speed only inside a live Frost Field", () => {
  const speed = (ascension: number, inField = 1, fieldAge = 1) =>
    fact(
      preview("chongyun", "n1", 0, { fieldAge, inField }, ascension),
      "Normal Attack speed for eligible weapons inside the field",
    );
  expect(speed(0)).toBe(0);
  expect(speed(1)).toBe(8);
  expect(speed(1, 0)).toBe(0);
  expect(speed(1, 1, 10)).toBe(0);
});

it("Collei C4 grants EM only to allies for twelve seconds", () => {
  function gift(c: number, burstAge: number, actor: string) {
    const result = preview("collei", "out", c, { burstAge });
    return resolveBuffs(result.buffs, {
      actor,
      active: actor,
      time: 0,
      hp: 1,
      kind: "normal",
      element: "Physical",
    }).sources.map((s) => s.em);
  }
  expect(gift(3, 1, "jean")).toEqual([]);
  expect(gift(4, 11.999, "jean")).toEqual([60]);
  expect(gift(4, 11.999, "collei")).toEqual([]);
  expect(gift(4, 12, "jean")).toEqual([]);
});

it("Diona A1 grants movement speed and stamina savings while shielded", () => {
  function mobility(ascension: number, shielded: number) {
    const r = preview("diona", "n1", 0, { shielded }, ascension);
    return [
      fact(r, "Shielded character movement speed bonus"),
      fact(r, "Shielded character stamina reduction"),
    ];
  }
  expect(mobility(0, 1)).toEqual([0, 0]);
  expect(mobility(1, 1)).toEqual([10, 10]);
  expect(mobility(1, 0)).toEqual([0, 0]);
});

it("Diona A4 reduces ATK for fifteen seconds from enemy entry", () => {
  const reduction = (ascension: number, enemyEntryAge: number) =>
    fact(
      preview("diona", "n1", 0, { enemyEntryAge }, ascension),
      "Target ATK reduction",
    );
  expect(reduction(3, 0)).toBe(0);
  expect(reduction(4, -1)).toBe(0);
  expect(reduction(4, 14.999)).toBe(10);
  expect(reduction(4, 15)).toBe(0);
});

it("Diona C4 reduces charge time only inside Signature Mix", () => {
  const reduction = (c: number, fieldAge: number, inField = 1) =>
    fact(
      preview("diona", "full", c, { fieldAge, inField }),
      "Aimed shot charge time reduction",
    );
  expect(reduction(3, 1)).toBe(0);
  expect(reduction(4, 11.999)).toBe(60);
  expect(reduction(4, 1, 0)).toBe(0);
  expect(reduction(4, 12)).toBe(0);
});

it("Eula A4 resets Skill and grants a capped Grimheart on Burst", () => {
  function cast(ascension: number, hearts: number) {
    const r = preview("eula", "burst", 0, { hearts }, ascension);
    return [fact(r, "Skill cooldown reset"), fact(r, "Grimheart after action")];
  }
  expect(cast(3, 1)).toEqual([0, 1]);
  expect(cast(4, 1)).toEqual([1, 2]);
  expect(cast(4, 2)).toEqual([1, 2]);
});

it("Fischl A1 converts a charged shot into live Oz at 152.7% of shot damage", () => {
  const shot = (ascension: number, ozAge: number) =>
    preview("fischl", "shotOz", 0, { atk: 1000, ozAge }, ascension).packets;
  expect(shot(0, 1)).toHaveLength(0);
  expect(shot(1, 1)[0].base).toBeCloseTo(1240 * 1.527);
  expect(shot(1, 10)).toHaveLength(0);
});

it("Gorou C1 subtracts two seconds per observed eligible trigger", () => {
  const remaining = (c: number, cooldownEvents: number, bannerAge = 3) =>
    fact(
      preview("gorou", "n1", c, { bannerAge, cooldownEvents }),
      "Skill cooldown remaining",
    );
  expect(remaining(0, 1)).toBe(7);
  expect(remaining(1, 0)).toBe(7);
  expect(remaining(1, 1)).toBe(5);
  expect(remaining(1, 1, 9)).toBe(0);
});

it("Jean A1 gives Normal Attacks a 50% chance to heal each party member", () => {
  const normal = (ascension: number) =>
    preview("jean", "n1", 0, { atk: 1200, healingBonus: 20 }, ascension);
  const chance = "Normal Attack healing chance",
    heal = "Healing per proc per party member";
  expect(fact(normal(0), chance)).toBeUndefined();
  expect(fact(normal(0), heal)).toBeUndefined();
  expect(fact(normal(1), chance)).toBe(50);
  expect(fact(normal(1), heal)).toBeCloseTo(216);
  expect(fact(preview("jean", "skill", 0), heal)).toBeUndefined();
});

it("Jean C2 grants party speed for fifteen seconds after pickup", () => {
  const speed = (c: number, particleAge: number) =>
    fact(
      preview("jean", "n1", c, { particleAge }),
      "Party movement and attack speed bonus",
    );
  expect(speed(1, 0)).toBe(0);
  expect(speed(2, -1)).toBe(0);
  expect(speed(2, 14.999)).toBe(15);
  expect(speed(2, 15)).toBe(0);
});
