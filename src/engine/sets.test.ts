import { it, expect } from "vitest";
import { catalog, equippedSets } from "./sets";
import {
  starter,
  slots,
  changePiece,
  calculateArtifacts,
  type ArtifactBuild,
} from "./artifacts";
import { evaluate, defaults } from "../data/build";
function equip(set: string, count = 4) {
  return slots
    .slice(0, count)
    .reduce((b, k) => changePiece(b, k, { set }), starter);
}
it("has 63 unique sets with four circlet-only sets", () => {
  expect(new Set(catalog.map((s) => s.name)).size).toBe(63);
  expect(catalog.filter((x) => x.circletOnly)).toHaveLength(4);
  expect(catalog.filter((x) => x.max === 3)).toHaveLength(3);
});
it("enforces slot and rarity restrictions", () => {
  expect(() => equip("Missing")).toThrow();
  expect(() => equip("Prayers for Wisdom")).toThrow();
  expect(() => equip("Lucky Dog")).toThrow();
  expect(
    changePiece(starter, "circlet", { set: "Prayers for Wisdom" }).pieces
      .circlet.rarity,
  ).toBe(4);
  expect(
    changePiece(starter, "sands", { set: "Instructor" }).pieces.sands.rarity,
  ).toBe(4);
});
it("supports legacy three-star pieces in piece mode", () => {
  const b: ArtifactBuild = { ...starter, mode: "pieces" };
  const x = changePiece(
    changePiece(b, "flower", { set: "Adventurer" }),
    "plume",
    { set: "Adventurer" },
  );
  expect(calculateArtifacts(x).main.hp).toBe(1893);
  expect(evaluate({ ...defaults, artifacts: x }).stats.total.hp).toBeCloseTo(
    15552.3066196 * 1.466 + 1893 + 1000,
  );
});
it("combines 2+2 sets once each and applies HP before skill conversion", () => {
  let artifacts = equip("Tenacity of the Millelith", 2);
  for (const k of ["sands", "goblet"] as const)
    artifacts = changePiece(artifacts, k, { set: "Wanderer's Troupe" });
  const h = evaluate({ ...defaults, artifacts, skill: 10 });
  expect(h.stats.total.em).toBeCloseTo(179.1);
  expect(h.stats.conversions[0].input).toBeCloseTo(
    15552.3066196 * 1.8644 + 4780 + 507.88,
  );
});
it("does not count two-piece bonuses twice at four or five pieces", () => {
  for (const n of [1, 2, 4, 5]) {
    const h = evaluate({
      ...defaults,
      artifacts: equip("Gladiator's Finale", n),
    });
    expect(h.totalBonus).toBeCloseTo(n >= 4 ? 0.83 : 0.48);
    expect(h.attack).toBeCloseTo(
      507.7279699 * (1.0992 + (n >= 2 ? 0.18 : 0)) + 311 + 33.08,
    );
  }
});
it("applies Crimson Witch only to eligible hits and reactions", () => {
  const s = {
    ...defaults,
    artifacts: equip("Crimson Witch of Flames"),
    skill: 10,
  };
  expect(evaluate(s).totalBonus).toBeCloseTo(0.48 + 0.466 + 0.225);
  expect(evaluate({ ...s, skill: 0 }).totalBonus).toBe(0.48);
  expect(evaluate({ ...s, aura: 1 }).reaction?.bonus).toBe(0.15);
  expect(evaluate({ ...s, aura: 3 }).packet?.bonus).toBe(0.4);
});
it.each([
  ["Emblem of Severed Fate", "er", 0.2],
  ["Instructor", "em", 80],
  ["Defender's Will", "defPct", 0.3],
  ["Berserker", "critRate", 0.12],
] as const)("uses the %s bonus once", (name, key, delta) => {
  const artifacts = equip(name, 2);
  const h = evaluate({ ...defaults, artifacts });
  expect(h.stats.sources.find((x) => x.source === name + " · 2pc")?.[key]).toBe(
    delta,
  );
});
it("checks Berserker HP strictly below 70%", () => {
  const s = { ...defaults, artifacts: equip("Berserker") };
  expect(
    evaluate({ ...s, hpPercent: 69 }).critRate -
      evaluate({ ...s, hpPercent: 70 }).critRate,
  ).toBeCloseTo(0.24);
});
it("expires Martial Artist after eight seconds", () => {
  const s = { ...defaults, artifacts: equip("Martial Artist"), skill: 1 };
  expect(
    evaluate({ ...s, skillAge: 7 }).totalBonus -
      evaluate({ ...s, skillAge: 8 }).totalBonus,
  ).toBeCloseTo(0.25);
});
it("checks every set for a legal piece and evaluates all thresholds", () => {
  for (const item of catalog) {
    const b: ArtifactBuild = { ...starter, mode: "pieces" };
    const build = item.circletOnly
      ? changePiece(b, "circlet", { set: item.name })
      : slots.reduce((x, k) => changePiece(x, k, { set: item.name }), b);
    const [effect] = equippedSets(build);
    expect(effect.count).toBe(item.circletOnly ? 1 : 5);
    expect(
      Number.isFinite(evaluate({ ...defaults, artifacts: build }).average),
    ).toBe(true);
  }
});
