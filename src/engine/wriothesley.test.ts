import { expect, it } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { fact, preview } from "./combatPreviewFixture";
const w = (action: string, c = 6, s = {}, asc = 6) =>
  preview(
    "wriothesley",
    action,
    c,
    { age: 1, hp: 20000, baseAtk: 500, atk: 1000, ...s },
    asc,
  );
it("checks pre-hit HP for split N4 and gains only one Edict from its cost", () => {
  const v = w("n4", 0, { hpPercent: 60 });
  expect(v.packets).toHaveLength(2);
  expect(v.packets[1].base).toBeCloseTo(379.041 * 1.431695);
  expect(fact(v, "HP cost")).toBe(900);
  expect(fact(v, "Edicts after action")).toBe(1);
  expect(fact(v, "Rebuke held after action")).toBe("Yes");
  expect(fact(w("n4", 0, { hpPercent: 50 }), "HP cost")).toBe(0);
  expect(fact(w("n4", 0, { cost: 0.099 }), "HP cost")).toBe(0);
  expect(fact(w("n4", 0, { cost: 0.1 }), "HP cost")).toBe(900);
  expect(fact(w("n4", 0, { age: 10 }), "HP cost")).toBe(0);
});
it("checks Rebuke cooldown, healing and one C1 extension", () => {
  expect(fact(w("charged", 0, { hpPercent: 60 }), "Stamina cost")).toBe(50);
  expect(fact(w("charged", 0, { hpPercent: 59, last: 4.99 }), "Healing")).toBe(
    0,
  );
  const v = w("charged", 0, { hpPercent: 59, last: 5 });
  expect(fact(v, "Healing")).toBe(6000);
  expect(v.packets[0].bonusMultiplier).toBe(1.5);
  expect(fact(w("n5", 1, { last: 2.5 }), "Rebuke held after action")).toBe(
    "Yes",
  );
  const r = w("charged", 6, { ready: 1 });
  expect(r.packets.map((x) => x.base)).toEqual([1912, 1912]);
  expect(r.packets[0].rate).toBeCloseTo(0.15);
  expect(r.packets[0].bonusMultiplier).toBe(3);
  expect(fact(r, "Penalty time remaining")).toBe(13);
  expect(
    fact(w("charged", 6, { ready: 1, extended: 1 }), "Penalty time remaining"),
  ).toBe(13);
  expect(fact(r, "Self ATK speed bonus")).toBe(20);
  expect(fact(w("overflow", 4, { off: 1 }), "Ally ATK speed bonus")).toBe(10);
});
it("scales all Wolfbite hits from prior Edicts and gates Ousia", () => {
  const v = w("burst", 5, { stacks: 5, blade: 10 });
  expect(v.packets).toHaveLength(6);
  expect(v.packets[0].base).toBeCloseTo(1590 * 1.15);
  expect(v.packets[5].base).toBeCloseTo(530 * 1.15);
  expect(v.packets[0].bonusMultiplier).toBe(3);
  expect(
    w("burst", 5, { blade: 9.99, stacks: 5 }, 3).packets[0].bonusMultiplier,
  ).toBe(1);
  expect(w("burst", 5, { blade: 9.99 }).packets).toHaveLength(5);
  expect(() => w("n1", 5, { stacks: 6 })).toThrow();
});
it("converts only designated strikes during Radiance and separates C6", () => {
  const s = { revelation: 1, field: 1, stacks: 5, luster: 4.99 };
  const v = w("n5", 6, s);
  const base = 1160.654 * 1.431695 * 1.15;
  expect(v.packets[0].element).toBe("Cryo");
  expect(v.packets[0].normal).toBeCloseTo(base * 1.2 * 1.8 * 0.9);
  expect(v.packets[1].normal).toBeCloseTo(base * 0.2 * 1.3 * 0.9);
  expect(w("n3", 6, s).packets[0].scaled).toBeCloseTo(
    859.826 * 1.431695 * 1.15 * 0.9,
  );
  expect(w("n1", 6, s).packets[0].kind).toBe("normal");
  expect(w("n5", 6, { ...s, field: 0 }).packets[0].base).toBeCloseTo(
    base * 1.25,
  );
  const charged = w("charged", 6, { ...s, ready: 1, heal: 1.99, fifth: 5 });
  expect(fact(charged, "Healing")).toBe(0);
  expect(charged.packets[0].normal).toBeCloseTo(1912 * 1.15 * 1.5 * 1.3 * 0.9);
  expect(fact(charged, "Damage reduction")).toBe(25);
});
it("evaluates every wriothesley action at C6", () => {
  for (const action of Object.keys(
    characterCombatAdapter("wriothesley")!.actions,
  ))
    preview("wriothesley", action, 6);
});
it("checks Radiance after HP loss independently of the ordinary gain timer", () => {
  const held = (t = {}) =>
    fact(
      w("n1", 0, { hpPercent: 64, last: 1, revelation: 1, field: 1, ...t }),
      "Rebuke held after action",
    );
  expect(held()).toBe("Yes");
  expect(held({ hpPercent: 64.5 })).toBe("No");
  expect(held({ field: 0 })).toBe("No");
  expect(held({ cost: 0 })).toBe("No");
});
it("does not revive an overwritten party speed bonus when personal speed expires", () => {
  const speed = (speed: number, team: number) =>
    fact(w("n1", 4, { speed, team }), "Self ATK speed bonus");
  expect(speed(3.99, 5)).toBe(20);
  expect(speed(4, 5)).toBe(0);
  expect(speed(5, 4)).toBe(10);
  expect(speed(-1, 6)).toBe(0);
});
