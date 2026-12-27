import { expect, it } from "vitest";
import { fact, preview } from "./combatPreviewFixture";

it("keeps regular Parfait cadence separate from C6", () => {
  const s = { mek: 3, previousShot: 0.999 };
  expect(preview("escoffier", "parfait", 6, s).packets).toHaveLength(0);
  expect(preview("escoffier", "ally", 6, s).packets).toHaveLength(1);
  expect(preview("escoffier", "parfait", 0, {
    ...s, previousShot: 1,
  }).packets).toHaveLength(1);
});

it("spends Quills per target across split contacts unless protected", () => {
  const s = { pressAge: 1, quillsUsed: 3, targets: 2, cryoInfused: 1 };
  const n = preview("shenhe", "n4", 5, s);
  const c6 = preview("shenhe", "n4", 6, s);
  const label = "Icy Quill uses remaining after selected hits";
  expect(fact(n, label)).toBe(0);
  expect(fact(c6, label)).toBe(2);
  expect(n.packets[1].base).toBeLessThan(c6.packets[1].base);
  expect(fact(preview("shenhe", "press", 6, s), label)).toBe(3);
  expect(() => preview("shenhe", "press", 0, { targets: 0 })).toThrow();
});

it("allows a side storm to connect alone or start a staggered sequence", () => {
  const ay = (s = {}, c = 4) =>
    preview("kamisatoayaka", "cut", c, { small: 1, sideFirst: 1, ...s });
  expect(ay({ main: 0 }, 1).packets).toHaveLength(0);
  expect(ay({ main: 0 }).packets).toHaveLength(1);
  expect(ay().packets[1].defense).toBe(0.5);
  const hits = ay({ sequential: 1 }).packets;
  expect(hits[0].label).toBe("Side storm 1");
  expect(hits[0].defense).toBe(0.5);
  expect(hits[1].defense).toBeCloseTo(1 / 1.7);
  expect(hits[0].base).toBeCloseTo(hits[1].base / 5);
});

it("caps multi-target Blade spending at the remaining stock", () => {
  const s = { age: 1, blades: 2, allyTargets: 3, em: 500 };
  const hit = preview("citlali", "ally", 1, s);
  expect(fact(hit, "Opponents buffed by Stellar Blades")).toBe(2);
  expect(fact(hit, "Ally flat damage added")).toBe(1000);
  expect(fact(hit, "Stellar Blades")).toBe(0);
  expect(fact(preview("citlali", "ally", 1, { ...s, age: 20 }),
    "Opponents buffed by Stellar Blades")).toBe(0);
});

it("defers C4 energy and points until a separately entered explosion", () => {
  const s = { age: 19.9, cifra: 12, delayed: 1, c4: 8 };
  const hit = preview("citlali", "storm", 6, s);
  expect(hit.packets).toHaveLength(1);
  expect(fact(hit, "C4 skull summoned")).toBe("Yes");
  expect(fact(hit, "Cifra")).toBe(12);
  expect(fact(hit, "Energy restored")).toBe(0);
  const skull = preview("citlali", "detonate", 6, { ...s, age: 20 });
  expect(skull.packets[0].totalBonus).toBe(0);
  expect(fact(skull, "Energy restored")).toBe(8);
  expect(fact(skull, "Nightsoul points")).toBe(16);
  expect(preview("citlali", "detonate", 3, s).packets).toHaveLength(0);
});

it("can apply Cifra after Burst impact without losing the point gain", () => {
  const v = preview("citlali", "burst", 6, { age: 1, cifra: 20, gainAfter: 1 });
  expect(v.packets[0].totalBonus).toBe(0.5);
  expect(fact(v, "Cifra")).toBe(40);
});

it("drains prior Opal Fire before testing Storm cadence and application", () => {
  const storm = (s = {}, c = 0) =>
    preview("citlali", "storm", c, { age: 4, fire: 1, seconds: 2, points: 17, ...s });
  expect(storm({ points: 50, fire: 0 }).packets).toHaveLength(1);
  expect(storm({ points: 16 }).packets).toHaveLength(0);
  expect(storm({ lastStorm: 0.999 }).packets).toHaveLength(0);
  const hit = storm({ lastStorm: 1, application: 1 });
  expect(fact(hit, "Nightsoul points")).toBe(1);
  expect(fact(hit, "Storm applies Cryo")).toBe("No");
  expect(fact(storm({ application: 1.5 }), "Storm applies Cryo")).toBe("Yes");
  expect(fact(storm({ c4: 1 }, 6), "Cifra")).toBe(17);
});

it("consumes only the fifth-hit side of Wriothesley's C1 windows", () => {
  const w = (action: string, s = {}) => preview("wriothesley", action, 1, {
    age: 1, revelation: 1, field: 1, luster: 2, fifth: 3, ...s,
  });
  const next = "C1 bonus remaining for next enhanced fifth hit";
  const repeat = "C1 bonus remaining for Luster hits";
  expect(fact(w("n5"), next)).toBe(0);
  expect(fact(w("n5"), repeat)).toBe(5);
  expect(fact(w("n5", { hpPercent: 50 }), next)).toBe(3);
  expect(fact(w("charged", { ready: 1 }), next)).toBe(5);
  expect(fact(w("charged", { ready: 1 }), repeat)).toBe(2);
  expect(fact(w("n1", { fifth: 5 }), repeat)).toBe(0);
});
