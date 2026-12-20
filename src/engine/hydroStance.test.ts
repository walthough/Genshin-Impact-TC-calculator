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

const slugs = ["kamisatoayato", "sangonomiyakokomi"];

const a = (action: string, c: number, s = {}, asc = 6) =>
  preview(
    "kamisatoayato",
    action,
    c,
    { atk: 1000, hp: 20000, baseHp: 10000, ...s },
    asc,
  );
it("replaces the attack string and checks Namisen before granting a stack", () => {
  expect(fact(a("skill", 0), "Namisen after action")).toBe(2);
  expect(fact(a("skill", 0, {}, 0), "Namisen after action")).toBe(0);
  const s = { skillAge: 1, stacks: 2, enemyHp: 50 };
  const v = a("n1", 2, s);
  expect(v.packets[0].normal).toBeCloseTo((528.9 + 224.44) * 1.4 * 0.45);
  expect(fact(v, "Namisen after action")).toBe(3);
  expect(a("n1", 2, { ...s, stacks: 3 }).packets[0].base).toBeCloseTo(
    528.9 + 420.825,
  );
  expect(
    fact(a("n1", 2, { ...s, previous: 0.099 }), "Namisen after action"),
  ).toBe(2);
  expect(fact(a("illusion", 2, s), "Namisen after action")).toBe(5);
  expect(a("charged", 0, s).packets).toHaveLength(0);
  expect(a("n4", 0, { skillAge: 6 }).packets).toHaveLength(2);
});
it("excludes Namisen from C6 and separates speed and normal buff timers", () => {
  const s = { skillAge: 2, burstAge: 15, first: 1, stacks: 5 };
  const v = a("n3", 6, s);
  expect(v.packets).toHaveLength(3);
  expect(v.packets[0].normal).toBeCloseTo((830.5 + 897) * 1.14 * 0.45);
  expect(v.packets[2].base).toBe(4500);
  expect(fact(v, "Party normal attack speed")).toBe(0);
  expect(a("n1", 6, { burstAge: 18 }).packets[0].totalBonus).toBe(0);
  expect(a("n1", 6, { burstAge: 1, inside: 0 }).packets[0].totalBonus).toBe(0);
  expect(a("blade", 5).packets[0].base).toBeCloseTo(830.7);
  expect(() => a("n1", 6, { stacks: 6 })).toThrow(/Invalid/);
});
it("regenerates energy below 40 only after A4", () => {
  expect(fact(a("bench", 0, { energy: 39 }), "Energy restored")).toBe(2);
  expect(fact(a("bench", 0, { energy: 40 }), "Energy restored")).toBe(0);
  expect(fact(a("bench", 0, { energy: 39 }, 3), "Energy restored")).toBe(0);
});
const k = (action: string, c: number, s = {}, asc = 6) =>
  preview("sangonomiyakokomi", action, c, { atk: 1000, hp: 20000, ...s }, asc);
it("uses innate healing bonus and crit penalty even at ascension zero", () => {
  const v = k("n1", 0, { burstAge: 1 }, 0);
  expect(v.packets[0].rate).toBe(0);
  expect(v.packets[0].base).toBeCloseTo(683.76 + 968);
  expect(fact(v, "Healing per party member")).toBeCloseTo(
    (161.6 + 77.03738) * 1.25,
  );
  expect(k("n1", 0, { critRate: 120 }).packets[0].rate).toBeCloseTo(0.2);
});
it("refreshes only an existing jelly and keeps the HP term dynamic", () => {
  expect(fact(k("burst", 0, { jellyAge: 11 }), "Bake-Kurage remaining")).toBe(
    12,
  );
  expect(
    fact(k("burst", 0, { jellyAge: 11 }, 0), "Bake-Kurage remaining"),
  ).toBe(1);
  expect(fact(k("burst", 0, { jellyAge: 12 }), "Bake-Kurage remaining")).toBe(
    0,
  );
  const v = k("ripple", 5, { jellyAge: 0, burstAge: 9, recipient: 50 });
  expect(v.packets[0].base).toBeCloseTo(1364.88 + 1774.08);
  expect(fact(v, "Active healing")).toBeCloseTo((1100 + 900 + 561.43) * 1.25);
  expect(
    k("ripple", 5, { jellyAge: 0, burstAge: 10 }).packets[0].base,
  ).toBeCloseTo(1364.88);
  expect(
    k("ripple", 5, { jellyAge: 0, retained: 1 }).packets[0].base,
  ).toBeCloseTo(3138.96);
});
it("limits Song of Pearls to normals and charged attacks and keeps the fish separate", () => {
  const s = {
    burstAge: 1,
    recipient: 50,
    lastHeal: 4,
    lastEnergy: 0.2,
    highest: 80,
    healingBonus: 15,
  };
  const v = k("n3", 6, s);
  expect(v.packets[0].base).toBeCloseTo(943.056 + 2410);
  expect(v.packets[1]).toMatchObject({
    base: 6000,
    kind: "proc",
    totalBonus: 0,
  });
  expect(fact(v, "Healing per party member")).toBeCloseTo(
    (202 + 120 + 102.078) * 1.4,
  );
  expect(fact(v, "C6 duration after healing")).toBe(4);
  expect(fact(v, "Energy restored")).toBe(0.8);
  expect(fact(k("n1", 6, { ...s, lastEnergy: 0.19 }), "Energy restored")).toBe(
    0,
  );
  const charged = k("charged", 6, { ...s, lastHeal: 3, highest: 79 });
  expect(charged.packets[0].normal).toBeCloseTo((1483.2 + 2894) * 1.4 * 0.45);
  expect(fact(charged, "Energy restored")).toBe(0);
  expect(fact(charged, "C6 duration after healing")).toBe(0);
  expect(k("n3", 6, { burstAge: 10 }).packets).toHaveLength(1);
});
it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
