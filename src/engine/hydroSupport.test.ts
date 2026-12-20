import { expect, it } from "vitest";
import catalog from "../data/generated/kits.json?raw";
import {
  characterCombatAdapter,
  evaluateCharacterCombat,
} from "./characterCombat";
import type { Kit } from "./talents";

const kits: Kit[] = JSON.parse(catalog);

function preview(
  slug: string,
  action: string,
  constellation: number,
  inputs = {},
  ascension = 6,
) {
  const kit = kits.find((entry) => entry.slug === slug)!;
  return evaluateCharacterCombat(
    kit,
    { ascension, constellation, trained: {} },
    action,
    inputs,
  );
}

function fact(result: ReturnType<typeof preview>, label: string) {
  return result.facts.find((row) => row.label === label)?.value;
}

const slugs = ["aino", "dahlia"];

const a = (action: string, c: number, s = {}, asc = 6) =>
  preview("aino", action, c, { atk: 1000, em: 120, ...s }, asc);
it("applies C1 only once and adds flat EM damage to both balls", () => {
  const s = { skillAge: 1, burstAge: 4, other: 1, last: 5 };
  const v = a("ball", 6, s);
  expect(v.packets[0].base).toBeCloseTo(351.4);
  expect(fact(v, "Water ball frequency and area")).toBe("Faster, wider");
  expect(a("follow", 6, s).packets[0].base).toBeCloseTo(550);
  expect(a("follow", 6, s, 3).packets[0].base).toBeCloseTo(450);
  expect(a("follow", 6, { ...s, last: 4.99 }).packets).toHaveLength(0);
  expect(a("follow", 6, { ...s, off: 0 }).packets).toHaveLength(0);
  expect(a("ball", 6, { burstAge: 14 }).packets).toHaveLength(0);
  expect(fact(a("burst", 6, s, 0), "Water ball frequency and area")).toBe(
    "Standard",
  );
});
it("checks independent Musecatcher contacts with one refund", () => {
  const v = a("skill", 5, { refund: 10 });
  expect(v.packets.map((x) => x.base)).toEqual([820, 2360]);
  expect(fact(v, "Energy restored")).toBe(10);
  expect(fact(a("skill", 5, { refund: 9.99 }), "Energy restored")).toBe(0);
  expect(fact(a("skill", 5, { first: 0, second: 0 }), "Energy restored")).toBe(
    0,
  );
});
it("allows C6 to outlast Ducky and limits it to active recipients", () => {
  const label = "Active Electro-Charged, Bloom and Lunar reaction bonus";
  expect(fact(a("ball", 6, { burstAge: 14, other: 1 }), label)).toBe(35);
  expect(fact(a("ball", 6, { burstAge: 14 }), label)).toBe(15);
  expect(fact(a("ball", 6, { burstAge: 15 }), label)).toBe(0);
  expect(a("burst", 6).buffs[1].target).toBe("active");
});
const d = (action: string, c: number, s = {}, asc = 6) =>
  preview("dahlia", action, c, { hp: 40000, atk: 1000, age: 1, ...s }, asc);
it("caps lifetime Benison gains independently of current stock", () => {
  expect(fact(d("freeze", 1, { last: 8 }), "Energy restored")).toBe(5);
  expect(fact(d("freeze", 1, { last: 7.99 }), "Energy restored")).toBe(0);
  expect(fact(d("freeze", 1, {}, 0), "Benison after action")).toBe(0);
  const v = d("freeze", 1, { gained: 3, used: 2 });
  expect(fact(v, "Energy restored")).toBe(2.5);
  expect(fact(v, "Benison after action")).toBe(2);
  expect(fact(d("hit", 1, { hits: 3 }), "Energy restored")).toBe(2.5);
  expect(
    fact(d("hit", 1, { hits: 3, gained: 4, used: 4 }), "Energy restored"),
  ).toBe(0);
  expect(() => d("break", 1, { used: 1 })).toThrow(/exceeds/);
});
it("consumes one stack to replace a broken shield and applies strength", () => {
  const v = d("break", 3, { gained: 2 });
  expect(fact(v, "Benison after action")).toBe(1);
  expect(fact(v, "Against Hydro")).toBeCloseTo((1680 + 428.72858) * 1.25 * 2.5);
  expect(fact(d("burst", 3, { strength: 12 }), "Effective shield")).toBeCloseTo(
    2108.72858,
  );
  expect(
    fact(d("break", 3, { gained: 1, age: 12 }), "Effective shield"),
  ).toBeUndefined();
});
it("checks extended Favor, speed cap and revival cooldown", () => {
  const s = { age: 14, revive: 900, hp: 50000 };
  const v = d("fall", 6, s);
  expect(fact(v, "Revived HP")).toBe(16000);
  expect(fact(v, "Active ATK speed bonus")).toBe(30);
  expect(fact(d("fall", 6, { ...s, revive: 899 }), "Revived HP")).toBe(0);
  expect(fact(d("fall", 6, { ...s, age: 15 }), "Revived HP")).toBe(0);
  expect(d("skill", 5).packets[0].base).toBeCloseTo(2910);
  expect(d("bounce", 5).packets).toHaveLength(0);
});
it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
