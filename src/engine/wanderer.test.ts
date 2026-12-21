import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { preview, fact } from "./combatPreviewFixture";
const p = (a: string, c = 6, s = {}, asc = 6) =>
  preview("wanderer", a, c, { atk: 1000, baseAtk: 500, ...s }, asc);
it("resolves contacts before C4 and uses Pyro and Cryo only after takeoff", () => {
  const s = { Pyro: 1, Hydro: 1, Electro: 1, Cryo: 1, random: 2 };
  const cast = p("skill", 5, s);
  expect(fact(cast, "Jade-Claimed Flower")).toBe("Pyro, Hydro, Cryo");
  expect(fact(cast, "Kuugoryoku remaining")).toBe(120);
  expect(cast.packets[0].base).toBe(1190);
  const hit = p("n1", 5, { ...s, points: 120 }).packets[0];
  expect(hit.base).toBeCloseTo(1150 * 0.68714 * 1.395);
  expect(hit.rate).toBe(0.25);
  expect(fact(p("skill", 3, s), "Jade-Claimed Flower")).toBe("Pyro, Hydro");
  expect(fact(p("skill", 4, s, 0), "Jade-Claimed Flower")).toBe("None");
  expect(() => p("skill", 4, { ...s, random: 3 })).toThrow();
  expect(() => p("n1", 0, { points: 101 })).toThrow();
});
it("checks charged cost, Electro cooldown and plunge restriction", () => {
  const s = { points: 80, Electro: 1, energy: 0.2 };
  const v = p("charged", 0, s);
  expect(v.packets[0].base).toBeCloseTo(1320.8 * 1.26386);
  expect(fact(v, "Stamina cost")).toBe(0);
  expect(fact(v, "Energy restored")).toBe(0.8);
  expect(fact(p("n1", 0, { ...s, energy: 0.199 }), "Energy restored")).toBe(0);
  expect(fact(p("charged"), "Stamina cost")).toBe(50);
  expect(() => p("low", 0, s)).toThrow();
});
it("caps C2 on five hits and ends flight", () => {
  const v = p("burst", 3, { Hydro: 1, points: 70 });
  expect(v.packets).toHaveLength(5);
  expect(v.packets[0].normal).toBeCloseTo(1840 * 3 * 0.45);
  expect(fact(v, "Kuugoryoku remaining")).toBe(0);
  expect(p("burst", 2, { points: 1 }).packets[0].totalBonus).toBe(2);
  expect(p("burst", 2, { points: 75 }).packets[0].totalBonus).toBe(1);
  expect(p("burst", 2).packets[0].totalBonus).toBe(0);
});
it("increments Descent chance only on eligible rolls", () => {
  const s = { points: 50, failures: 1, roll: 27.99, last: 0.1 };
  const label = "Descent ready after action";
  expect(fact(p("n1", 0, s), label)).toBe("Yes");
  for (const t of [{ last: 0.099 }, { roll: 28 }, { failures: 0 }])
    expect(fact(p("n1", 0, { ...s, ...t }), label)).toBe("No");
  expect(fact(p("n1", 0, s, 3), label)).toBe("No");
  expect(fact(p("n1", 0, { ...s, failures: 7, roll: 99 }), label)).toBe("Yes");
});
it("distinguishes existing Descent from mid-dash procs and checks the frame limit", () => {
  const s = { points: 50, ready: 1, frames: 590, movement: 10 };
  const v = p("dash", 1, s);
  expect(v.packets.map((x) => x.base)).toEqual([600, 600, 600, 600]);
  expect(fact(v, "Kuugoryoku remaining")).toBe(50);
  expect(p("dash", 1, { ...s, frames: 591 }).packets).toHaveLength(0);
  const late = p("dash", 0, { ...s, ready: 0, during: 1 });
  expect(late.packets[0].base).toBe(350);
  expect(fact(late, "Kuugoryoku remaining")).toBe(40);
});
it("duplicates N3 hits separately and limits point restoration", () => {
  const s = { points: 39, restore: 0.2, restores: 4 };
  const v = p("n3", 6, s);
  expect(v.packets).toHaveLength(4);
  expect(v.packets[2].base).toBeCloseTo(476.44 * 1.395 * 0.4);
  const label = "Kuugoryoku remaining";
  expect(fact(v, label)).toBe(43);
  for (const t of [{ restore: 0.19 }, { restores: 5 }])
    expect(fact(p("n1", 6, { ...s, ...t }), label)).toBe(39);
  expect(fact(p("n1", 6, { points: 40 }), label)).toBe(40);
});
it("evaluates every Wanderer action", () => {
  for (const a of Object.keys(characterCombatAdapter("wanderer")!.actions))
    p(a, 6, { points: a === "dash" ? 10 : 0 });
});
