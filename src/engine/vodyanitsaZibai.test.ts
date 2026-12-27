import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
import { characterCombatAdapter } from "./characterCombat";
const v = (a: string, c = 0, s = {}, asc = 6) =>
  preview("vodyanitsa", a, c, { hp: 50000, baseHp: 10000, song: 2, ...s }, asc);
it("refreshes both vocal pools and consumes the active hit before new shred", () => {
  const p = v("skill", 0, { lead: 0, chorus: 1 });
  expect(p.packets[0].base).toBeCloseTo(1636 + 1400);
  expect(p.packets[0].effectiveResistance).toBeCloseTo(0.1);
  expect(fact(p, "Lead Vocal remaining")).toBe(24);
  expect(fact(p, "Chorus remaining")).toBe(10);
  expect(
    v("horn", 0, { hit: 3, away: 1, chorus: 0 }).packets[0].effectiveResistance,
  ).toBeCloseTo(-0.065);
  expect(fact(v("horn", 0, { away: 1 }), "Chorus remaining")).toBe(9);
  expect(fact(v("n1", 0, {}, 3), "Added damage")).toBe(0);
  expect(fact(v("n1", 0, { song: 30 }), "Added damage")).toBe(0);
});
it("switches both quota and Voices for Stellar hits through the explosion window", () => {
  const p = v("stellar", 6, { blast: 4.99, horn: 4, away: 1, hp: 70000 });
  expect(fact(p, "Added damage")).toBe(6500);
  expect(fact(p, "Stellar Swirl CRIT DMG")).toBe(60);
  expect(fact(p, "Party Stellar Swirl elevation")).toBe(25);
  expect(
    fact(
      v("ally", 2, { blast: 5, horn: 4, away: 1, hp: 70000 }),
      "Added damage",
    ),
  ).toBeCloseTo(3500);
  expect(
    fact(v("ally", 2, { horn: 4, away: 1 }), "Hydro and Cryo CRIT DMG"),
  ).toBe(0);
  expect(fact(v("ally", 2, { horn: 4 }), "Hydro and Cryo CRIT DMG")).toBe(50);
  expect(fact(v("ally", 2, { vortex: 1 }), "Added damage")).toBe(0);
  expect(fact(v("ally", 0, { hp: 40000 }), "Added damage")).toBe(0);
});
it("converts existing vortices and separates Anemo shred from Radiance entry", () => {
  expect(fact(v("skill", 0, { convert: 1 }), "Anemo RES reduction")).toBe(35);
  expect(fact(v("generate", 0, {}, 0), "Anemo RES reduction")).toBe(0);
  expect(fact(v("radiance", 0, { blast: 6 }), "Anemo RES reduction")).toBe(0);
  expect(fact(v("radiance", 2, { song: 24 }), "Radiance extension")).toBe(4);
  expect(v("horn", 2, { song: 25 }).packets).toHaveLength(0);
});
it("checks pre-heal HP and expires independent stacks before calculating healing", () => {
  const s = { first: 6, second: 4, third: 1 };
  const p = v("heal", 4, { ...s, recipient: 40 });
  expect(fact(p, "Active healing")).toBeCloseTo(357.27 + 1890);
  expect(fact(p, "HP stacks after")).toBe(3);
  expect(fact(p, "Party ATK")).toBe(432);
  const low = v("heal", 4, { ...s, recipient: 39.99 });
  expect(fact(low, "Active healing")).toBeCloseTo(2247.27 * 1.5);
  expect(fact(low, "HP stacks after")).toBe(2);
  expect(v("n1", 1, { atk: 1000, heal: 4 }).packets[0].base).toBeCloseTo(
    1400 * 0.433848 + 1400,
  );
  expect(v("n1", 1, { atk: 1000, heal: 5 }).packets[0].base).toBeCloseTo(
    433.848 + 1400,
  );
});
it("applies both Song bonuses only during Song", () => {
  const p = v("burst", 6, { first: 2, horn: 1 }).packets[0];
  expect(p.base).toBeCloseTo(52000 * 0.57096 + 1680);
  expect(p.totalBonus).toBeCloseTo(1.2);
  expect(p.critical).toBeCloseTo(2 * p.normal);
  expect(v("burst", 6, { song: 25 }).packets[0].totalBonus).toBe(0);
  expect(() => v("heal", 4, { recipient: 101 })).toThrow();
});
const z = (a: string, c = 0, s = {}, asc = 6) =>
  preview(
    "zibai",
    a,
    c,
    { def: 1000, baseDef: 800, atk: 1000, mode: 2, points: 70, ...s },
    asc,
  );
it("changes split attacks to DEF and keeps plunges physical", () => {
  expect(z("n3", 0, { geo: 1 }).packets.map((p) => p.base)).toEqual([
    0.345694 * 1120,
    0.345694 * 1120,
  ]);
  expect(z("charged").packets[1].base).toBeCloseTo(659.5);
  expect(z("high").packets[0].element).toBe("Physical");
  expect(z("charged", 0, { mode: 15 }).packets[0].base).toBeCloseTo(736.59);
  expect(fact(z("skill", 1, { hydro: 2 }), "Extra EM")).toBe(120);
  expect(() => z("skill", 0, { geo: 2, hydro: 2 })).toThrow();
});
it("gates gains separately and resets the reaction lockout on Stride", () => {
  expect(fact(z("skill", 1), "Radiance after")).toBe(100);
  expect(fact(z("tick", 6), "Radiance after")).toBe(85);
  expect(fact(z("n3", 6, { normal: 0.5 }), "Radiance after")).toBe(77.5);
  expect(fact(z("n1", 0, { normal: 0.49 }), "Radiance after")).toBe(70);
  expect(
    fact(z("reaction", 0, { gleam: 1, reaction: 4 }), "Radiance after"),
  ).toBe(100);
  expect(
    fact(z("reaction", 0, { gleam: 1, reaction: 3 }), "Radiance after"),
  ).toBe(70);
  expect(
    fact(
      z("stride", 0, { gleam: 1, reaction: 3 }),
      "Reaction gain cooldown after",
    ),
  ).toBe(0);
  expect(z("stride", 0, { points: 69.99 }).packets).toHaveLength(0);
});
it("adds Descent after Lunar multipliers and gates C1 and C2", () => {
  const p = z("stride", 2, { gleam: 1 });
  expect(p.packets[0].base).toBeCloseTo(1725.28);
  expect(p.packets[1].normal).toBeCloseTo(
    (1409.68 * 1.6 * 1.07 * 3.5 + 6100) * 0.9,
  );
  expect(z("stride", 2, { used: 1 }).packets[1].totalBonus).toBeCloseTo(0.3);
  expect(fact(z("stride", 2, { mode: 4 }), "Stride flat damage")).toBe(0);
  expect(
    fact(z("stride", 2, { mode: 4, harmony: 1 }), "Stride flat damage"),
  ).toBe(600);
  expect(fact(z("stride", 2, { gleam: 1 }, 0), "Stride flat damage")).toBe(0);
});
it("spends Splendor only on the extra fourth hit and extends Phase Shift", () => {
  expect(z("n4", 4).packets).toHaveLength(1);
  const p = z("n4", 4, { gleam: 1, splendor: 1, mode: 16, extended: 1 });
  expect(p.packets[1].base).toBeCloseTo(368.2 * 2.5 * 1.6 * 1.07);
  expect(fact(p, "Splendor after")).toBe(0);
  expect(fact(z("burst", 5), "Phase Shift remaining")).toBeCloseTo(14.7);
  expect(z("burst", 5).packets[1].base).toBeCloseTo(2221.8 * 1.6 * 1.07);
});
it("ends on the final Stride and replaces elevation without stacking", () => {
  const p = z("stride", 6, { points: 100, used: 4, last: 1, spent: 80 });
  expect(p.packets.map((x) => x.elevationMultiplier)).toEqual([1.48, 1.48]);
  expect(fact(p, "Phase Shift remaining")).toBe(0);
  expect(fact(z("stride", 6, { points: 90 }), "Radiance after")).toBe(0);
  expect(z("stride", 0, { used: 4 }).packets).toHaveLength(0);
  expect(
    z("burst", 6, { last: 2, spent: 90 }).packets[1].elevationMultiplier,
  ).toBe(1.32);
  expect(
    z("burst", 6, { last: 3, spent: 90 }).packets[1].elevationMultiplier,
  ).toBe(1);
});
it.each(["vodyanitsa", "zibai"])("evaluates all %s actions at C6", (slug) => {
  for (const a of Object.keys(characterCombatAdapter(slug)!.actions)) {
    const p = preview(slug, a, 6);
    for (const hit of p.packets) expect(Number.isFinite(hit.normal)).toBe(true);
    for (const f of p.facts)
      if (typeof f.value !== "string")
        expect(Number.isFinite(f.value)).toBe(true);
  }
});
it("credits only outstanding whole seconds before checking Stride", () => {
  const s = { credited: 1, points: 60 };
  expect(z("stride", 0, { ...s, mode: 1.999 }).packets).toHaveLength(0);
  expect(z("stride", 0, s).packets).toHaveLength(2);
  expect(fact(z("stride", 6, s), "Lunar elevation")).toBeCloseTo(8);
  expect(fact(z("reaction", 6, { ...s, credited: 2 }), "Radiance after")).toBe(
    60,
  );
  expect(() => z("tick", 0, s)).toThrow(/credited/);
  expect(() => z("stride", 0, { credited: 3 })).toThrow(/credited/);
});
it("continues a protected fourth normal through Stride and wraps to one", () => {
  expect(fact(z("stride", 3, { next: 4 }), "Next normal after")).toBe(1);
  expect(fact(z("stride", 4, { next: 4 }), "Next normal after")).toBe(4);
  const p = z("continue", 4, { next: 4, gleam: 1, splendor: 1 });
  expect(p.packets).toHaveLength(2);
  expect(fact(p, "Next normal after")).toBe(1);
  expect(fact(p, "Splendor after")).toBe(0);
});
