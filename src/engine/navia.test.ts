import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const p = (a: string, c = 6, s = {}, asc = 6) =>
  preview("navia", a, c, { atk: 1000, baseAtk: 500, ...s }, asc);
it("applies full-contact scaling separately from surplus bonus", () => {
  for (const [stacks, base] of [4737.6, 5527.2, 6580, 7896].entries())
    expect(p("skill", 0, { stacks }).packets[0].base).toBeCloseTo(base);
  const v = p("skill", 6, { stacks: 4, held: 2, blade: 7, cannon: 2.4 });
  const [gun, blade, support] = v.packets;
  expect(gun.base).toBeCloseTo(9870);
  expect(gun.bonusMultiplier).toBeCloseTo(1.45);
  expect(gun.rate).toBeCloseTo(0.41);
  expect(gun.critical).toBeCloseTo(2.85 * gun.normal);
  expect(blade.base).toBe(450);
  expect(support.base).toBeCloseTo(539.375);
  expect(support.rate).toBe(0.05);
  expect(fact(v, "Energy restored")).toBe(9);
  expect(fact(v, "Burst cooldown reduction")).toBe(3);
  expect(fact(v, "Shrapnel after event")).toBe(4);
});
it("refreshes the shared timer and gates Lunar and support gains", () => {
  expect(
    fact(p("pickup", 0, { stacks: 6, age: 299 }), "Duration remaining"),
  ).toBe(300);
  expect(
    fact(
      p("lunar", 0, { stacks: 6, age: 300, last: 1 }),
      "Shrapnel after event",
    ),
  ).toBe(1);
  expect(fact(p("lunar", 0, { last: 0.99 }), "Shrapnel after event")).toBe(0);
  expect(
    fact(p("skill", 2, { stacks: 6, cannon: 2.39 }), "Shrapnel after event"),
  ).toBe(0);
  expect(p("skill", 1, { blade: 6.99 }).packets).toHaveLength(1);
});
it("caps team ATK and infuses all three normal hits until expiry", () => {
  const v = p("n3", 0, { shot: 3.99, allies: 3 });
  expect(v.packets).toHaveLength(3);
  for (const hit of v.packets) {
    expect(hit.base).toBeCloseTo(418.6308);
    expect(hit.bonusMultiplier).toBe(1.4);
  }
  expect(p("spin", 0, { shot: 4 }).packets[0].bonusMultiplier).toBe(1);
  expect(p("finish", 0, { shot: 1, allies: 3 }, 0).packets[0].base).toBeCloseTo(
    1130.9,
  );
});
it("applies C4 after bombardment", () => {
  expect(p("burst", 5, { shred: 8 }).packets[0].effectiveResistance).toBe(0.1);
  expect(
    p("support", 4, { shred: 7.99 }).packets[0].effectiveResistance,
  ).toBeCloseTo(-0.1);
});
it("evaluates every Navia action at C6", () => {
  for (const a of Object.keys(characterCombatAdapter("navia")!.actions)) p(a);
});
it("scales one Gunbrella packet by actual contact, retaining surplus and C2", () => {
  const bases = [
    3948, 4145.4, 4342.8, 4540.2, 4737.6, 5369.28, 5527.2, 6316.8, 6580, 7501.2,
    7896,
  ];
  for (const [i, base] of bases.entries()) {
    const v = p("skill", 2, { stacks: 6, hits: i + 1 });
    expect(v.packets[0].base).toBeCloseTo(base);
    expect(v.packets[0].bonusMultiplier).toBeCloseTo(1.45);
    expect(v.packets[0].rate).toBeCloseTo(0.41);
    expect(fact(v, "Shrapnel after event")).toBe(1);
  }
  expect(() => p("skill", 0, { hits: 6 })).toThrow("Only 5");
  expect(fact(p("skill", 0, { held: 1 }), "Shardshots hit")).toBe(7);
});
