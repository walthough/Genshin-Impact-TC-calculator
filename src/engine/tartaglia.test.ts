import { it, expect } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { preview, fact } from "./combatPreviewFixture";
const p = (a: string, c = 6, s = {}, asc = 6) =>
  preview("tartaglia", a, c, { atk: 1000, ...s }, asc);
it("applies Master of Weaponry before ascension and flashes only on a prior mark", () => {
  expect(p("n1", 0, {}, 0).packets[0].base).toBeCloseTo(446.4);
  const first = p("charged", 0, {}, 0);
  expect(first.packets).toHaveLength(1);
  expect(fact(first, "Primary Riptide remaining")).toBe(10);
  const v = p("charged", 0, { mark: 17.99, flash: 0.7 });
  expect(v.packets.map((x) => x.base)).toEqual([1333, 133.3, 133.3, 133.3]);
  expect(p("charged", 0, { mark: 18 }).packets).toHaveLength(1);
  expect(p("charged", 0, { mark: 1, flash: 0.69 }).packets).toHaveLength(1);
});
it("applies A4 before Slash on a melee crit and restricts bow actions", () => {
  const s = { stance: 1, crit: 1, slash: 1.5 };
  const v = p("n6", 3, s);
  expect(v.packets.map((x) => x.kind)).toEqual(["normal", "normal", "skill"]);
  expect(v.packets[0].base).toBeCloseTo(453.2);
  expect(v.packets[1].base).toBeCloseTo(481.8);
  expect(v.packets[2].base).toBeCloseTo(770);
  expect(p("n6", 3, s, 3).packets).toHaveLength(2);
  expect(p("charged", 3, { ...s, slash: 1.49 }).packets).toHaveLength(2);
  expect(() => p("high", 3, s)).toThrow();
  expect(() => p("aim", 3, s)).toThrow();
  expect(p("enter", 0).packets[0].base).toBe(720);
});
it("shares particles but lets C4 bypass ordinary intervals as Normal damage", () => {
  const s = { mark: 5, cycle: 4, slash: 0, flash: 0, particle: 2.99 };
  expect(p("tick", 3, s).packets).toHaveLength(0);
  expect(p("tick", 4, { ...s, cycle: 3.99 }).packets).toHaveLength(0);
  expect(p("tick", 4, s).packets).toHaveLength(3);
  const v = p("tick", 4, { ...s, stance: 1 });
  expect(v.packets[0].kind).toBe("normal");
  expect(fact(v, "Hydro particles")).toBe(0);
  expect(
    fact(p("n1", 4, { stance: 1, mark: 1, particle: 3 }), "Hydro particles"),
  ).toBe(1);
});
it("spreads a defeated target mark and restores C2 Energy only on marked deaths", () => {
  const v = p("defeat", 2, { mark: 1 });
  expect(v.packets[0].base).toBeCloseTo(666.5);
  expect(fact(v, "Riptide on nearby targets hit")).toBe(18);
  expect(fact(v, "Energy restored")).toBe(4);
  expect(fact(p("defeat", 1, { mark: 1 }), "Energy restored")).toBe(0);
  expect(fact(p("defeat", 2), "Energy restored")).toBe(0);
});
it("separates Burst forms, consumes marks and delays C6 reset", () => {
  const ranged = p("burst");
  expect(ranged.packets[0].base).toBe(4730);
  expect(fact(ranged, "Energy restored")).toBe(20);
  const v = p("burst", 6, { stance: 1, mark: 0 });
  expect(v.packets.map((x) => x.base)).toEqual([5800, 1500]);
  expect(fact(v, "Primary Riptide remaining")).toBe(0);
  expect(fact(v, "Reset pending on exit")).toBe("Yes");
  expect(fact(v, "Energy restored")).toBe(0);
});
it("floors before C1 and distinguishes forced exit", () => {
  const cd = (stance: number, c = 6, reset = 0) =>
    fact(p("exit", c, { stance, reset }), "Skill cooldown");
  expect(cd(8.99, 0)).toBe(14);
  expect(cd(8.99, 1)).toBeCloseTo(11.2);
  expect(cd(29.99, 5, 1)).toBe(28);
  expect(cd(30)).toBe(36);
  expect(cd(8, 6, 1)).toBe(0);
});
it("evaluates every Tartaglia action", () => {
  for (const a of Object.keys(characterCombatAdapter("tartaglia")!.actions))
    p(a, 6, { stance: a === "exit" ? 1 : -1 });
});
