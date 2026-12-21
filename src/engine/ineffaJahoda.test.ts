import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
import { characterCombatAdapter } from "./characterCombat";
import { resolveBuffs } from "./buffs";
const i = (a: string, c = 0, s = {}, asc = 6) =>
  preview("ineffa", a, c, { atk: 1000, ...s }, asc);
const j = (a: string, c = 0, s = {}, asc = 6) =>
  preview("jahoda", a, c, { atk: 1000, ...s }, asc);
it("splits spear strikes and scales the shield with Skill rank", () => {
  expect(i("n3").packets.map((p) => p.base)).toEqual([227.556, 227.556]);
  const p = i("skill");
  expect(p.packets[0].base).toBeCloseTo(864);
  expect(fact(p, "Against Electro")).toBeCloseTo(3598.5159 * 2.5);
  expect(fact(i("burst", 1), "Shield before damage")).toBe(0);
  expect(fact(i("burst", 3), "Shield before damage")).toBeCloseTo(4602.2082);
  expect(i("burst", 5).packets[0].base).toBeCloseTo(8460);
});
it("resets Birgitta independently of C1 and separates direct Lunar damage", () => {
  const s = { skillAge: 20, burstAge: 4, last: 2, cloud: 1, particle: 1 };
  const p = i("discharge", 1, s);
  expect(p.packets[0].base).toBeCloseTo(960);
  expect(p.packets[1].normal).toBeCloseTo(
    650 * 3 * 1.07 * (1 + 360 / 2060) * 0.9,
  );
  expect(fact(p, "Electro particles")).toBe(1);
  expect(i("discharge", 1, { ...s, last: 1.99 }).packets).toHaveLength(0);
  expect(i("discharge", 1, { ...s, burstAge: 20 }).packets).toHaveLength(0);
  expect(i("discharge", 1, s, 0).packets).toHaveLength(1);
  expect(i("discharge", 1, { ...s, cloud: 0 }).packets).toHaveLength(1);
});
it("shares EM only with Ineffa and the active member, without doubling", () => {
  const p = i("burst");
  for (const actor of ["ineffa", "ally", "other"]) {
    const b = resolveBuffs(p.buffs, {
      actor,
      active: "ally",
      kind: "skill",
      element: "Electro",
      hp: 1,
      time: 0,
    });
    expect(b.sources.reduce((n, x) => n + (x.em ?? 0), 0)).toBe(
      actor === "other" ? 0 : 60,
    );
  }
  expect(fact(i("burst", 0, {}, 3), "Ineffa and active character EM")).toBe(0);
  expect(
    fact(i("n1", 0, { burstAge: 20 }), "Ineffa and active character EM"),
  ).toBe(0);
});
it("keeps Edict separate and caps both ATK conversions", () => {
  expect(i("burst", 2).packets).toHaveLength(1);
  expect(i("edict", 2).packets).toHaveLength(0);
  const p = i("edict", 2, { marked: 1, atk: 2100, burstAge: 1 }, 3);
  expect(p.packets[0].normal).toBeCloseTo(6300 * 3 * 1.14 * 1.5 * 0.9);
});
it("gates lightning on Carrier independently of the party reaction refund", () => {
  expect(fact(i("reaction", 4, { refund: 4 }), "C4 Energy")).toBe(5);
  expect(fact(i("reaction", 4, { refund: 3.99 }), "C4 Energy")).toBe(0);
  expect(
    i("lightning", 6, { skillAge: 19, strike: 3.5 }).packets[0].normal,
  ).toBeCloseTo(1350 * 3 * 1.07 * 1.25 * 0.9);
  expect(i("lightning", 6, { skillAge: 20 }).packets).toHaveLength(0);
  expect(i("lightning", 6, { skillAge: 1, strike: 3.49 }).packets).toHaveLength(
    0,
  );
});
it("splits bow normals, applies falloff and distinguishes Flask outcomes", () => {
  expect(j("n2").packets).toHaveLength(2);
  expect(j("charged", 0, { flight: 0.75 }).packets[0].base).toBeCloseTo(1116);
  expect(j("miss").packets[0].base).toBeCloseTo(1590);
  expect(j("partial").packets[0].base).toBeCloseTo(1908);
  expect(j("full").packets).toHaveLength(0);
  expect(j("full", 5, { flask: 1 }).packets[0].base).toBeCloseTo(2650);
});
it("checks Meowball lifetime, bounce and separate Energy interval", () => {
  const s = {
    gleam: 1,
    flask: 4,
    filled: 10,
    lastBall: 2,
    bounce: 1,
    refund: 3.5,
  };
  const p = j("ball", 1, s);
  expect(p.packets.map((x) => [x.element, x.base])).toEqual([
    ["Electro", 1280],
    ["Electro", 1280],
  ]);
  expect(fact(p, "Meowball Energy")).toBe(2);
  expect(fact(j("ball", 0, { ...s, refund: 3.49 }), "Meowball Energy")).toBe(0);
  expect(j("ball", 0, s).packets).toHaveLength(1);
  for (const patch of [{ gleam: 0 }, { lastBall: 1.99 }, { filled: 10.5 }])
    expect(j("ball", 1, { ...s, ...patch }).packets).toHaveLength(0);
});
it("selects by count then PHEC priority, gating the second choice", () => {
  const s = { Pyro: 1, Hydro: 1, Electro: 1, gleam: 1 };
  expect(fact(j("burst", 2, s), "Enhancements")).toBe("Pyro, Hydro");
  expect(fact(j("burst", 2, { ...s, gleam: 0 }), "Enhancements")).toBe("Pyro");
  expect(fact(j("burst", 2, s, 0), "Enhancements")).toBe("None");
  expect(
    fact(j("burst", 2, { Cryo: 2, Pyro: 1 }), "Attack interval multiplier"),
  ).toBe(0.9);
  expect(j("burst", 3).packets[0].base).toBeCloseTo(2590);
});
it("limits conversions to deployed robots and scales every target", () => {
  const s = {
    gleam: 1,
    Electro: 1,
    Pyro: 1,
    converted: 2,
    element: 2,
    burstAge: 11,
    targets: 2,
  };
  expect(fact(j("convert", 4, s), "C4 Energy")).toBe(4);
  expect(fact(j("convert", 4, { ...s, converted: 3 }), "C4 Energy")).toBe(0);
  expect(fact(j("convert", 4, { ...s, burstAge: 12 }), "C4 Energy")).toBe(0);
  const p = j("robot", 4, s);
  expect(p.packets).toHaveLength(3);
  for (const hit of p.packets) {
    expect(hit.element).toBe("Hydro");
    expect(hit.base).toBeCloseTo(215.83 * 1.3);
  }
});
it("scales both heals and checks the strict HP threshold and six-second gift", () => {
  const s = { Hydro: 1, burstAge: 11, health: 70, healingBonus: 25 };
  const p = j("heal", 0, s);
  expect(fact(p, "Active healing")).toBeCloseTo(1299.45764 * 1.5);
  expect(fact(p, "Lowest HP additional healing")).toBe(0);
  const high = j("heal", 0, { ...s, health: 70.01 });
  expect(fact(high, "Lowest HP additional healing")).toBeCloseTo(
    499.79721 * 1.5,
  );
  expect(fact(high, "Healed recipient EM")).toBe(100);
  expect(fact(j("heal", 0, { ...s, gift: 6 }), "Healed recipient EM")).toBe(0);
  expect(fact(j("heal", 0, { burstAge: 12 }), "Active healing")).toBe(0);
});
it("includes Jahoda in the Moonsign C6 window", () => {
  for (const [age, ratio] of [
    [19.99, 1.09],
    [20, 1.025],
  ]) {
    const hit = j("n1", 6, { gleam: 1, filled: age }).packets[0];
    expect(hit.average / hit.normal).toBeCloseTo(ratio);
  }
});
it("runs every action and rejects invalid inputs", () => {
  for (const slug of ["ineffa", "jahoda"])
    for (const action of Object.keys(characterCombatAdapter(slug)!.actions))
      preview(slug, action, 6);
  expect(() => i("skill", 6, { cloud: 0.5 })).toThrow();
  expect(() => j("burst", 6, { Pyro: 2, Hydro: 2 })).toThrow();
  expect(() =>
    j("robot", 6, { converted: 3, gleam: 1, burstAge: 0 }),
  ).toThrow();
});
