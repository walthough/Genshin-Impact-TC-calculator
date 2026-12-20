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
const em = (action: string, c = 6, s = {}, asc = 6) =>
  preview("emilie", action, c, { age: 1, atk: 1000, ...s }, asc);
const two = { last: 1, levelTwo: 1, stock: 1 };
it("levels the Case before spending subsequent pairs on Cologne", () => {
  const v = em("burn", 1, { stock: 1, last: 1, burnAge: 2 });
  expect(fact(v, "Case level after event")).toBe(2);
  expect(v.packets).toHaveLength(0);
  expect(fact(em("burn", 1, { burnAge: 1.99 }), "New Scents")).toBe(0);
  const hit = em("extra", 1, { ...two, extraAge: 2.9, burning: 1, atk: 2500 });
  expect(hit.packets[0].kind).toBe("proc");
  expect(hit.packets[0].base).toBe(15000);
  expect(hit.packets[0].bonusMultiplier).toBeCloseTo(1.56);
  expect(em("extra", 1, { ...two, extraAge: 2.89 }).packets).toHaveLength(0);
  expect(em("collect", 0, two, 0).packets).toHaveLength(0);
});
it("checks Case decay, independent hits and Pneuma cooldown", () => {
  const v = em("puff", 3, { ...two, shred: 10 });
  expect(v.packets.map((x) => x.base)).toEqual([1050, 1050]);
  expect(v.packets[0].effectiveResistance).toBe(0.1);
  expect(v.packets[1].effectiveResistance).toBeCloseTo(-0.2);
  expect(em("puff", 0, { ...two, last: 8 }).packets[0].base).toBe(396);
  expect(em("puff", 0, { age: 22 }).packets).toHaveLength(0);
  expect(em("skill", 0, { thorn: 10 }).packets.map((x) => x.base)).toEqual([
    470.8, 385.2,
  ]);
  expect(em("skill", 0, { thorn: 9.99 }).packets).toHaveLength(1);
});
it("stows the Case without collecting and enforces both Dew intervals", () => {
  const s = { ...two, burstAge: 4.79, target: 0.4, drop: 0.3 };
  expect(em("dew", 6, s).packets[0].base).toBe(2715);
  for (const input of [{ target: 0.39 }, { drop: 0.29 }, { burstAge: 4.8 }])
    expect(em("dew", 6, { ...s, ...input }).packets).toHaveLength(0);
  expect(em("skill", 6, s).packets).toHaveLength(0);
  expect(fact(em("extra", 6, s), "Unspent Scents")).toBe(1);
  expect(fact(em("restore", 6, s), "Case level after event")).toBe(2);
  expect(fact(em("restore", 0, { age: -1 }), "Case level after event")).toBe(1);
});
it("limits Abiding Fragrance to four normal or charged uses", () => {
  const s = { used: 3, fragrance: 4.99 };
  const v = em("charged", 6, s);
  expect(v.packets[0].base).toBeCloseTo(3913.32);
  expect(fact(v, "C6 uses remaining")).toBe(0);
  expect(em("n1", 6, { ...s, used: 4 }).packets[0].element).toBe("Physical");
  expect(em("n1", 6, { fragrance: 5 }).packets[0].element).toBe("Physical");
  expect(fact(em("burst", 6, { fragrance: 12 }), "C6 uses remaining")).toBe(4);
  expect(fact(em("burst", 6, { fragrance: 11.99 }), "C6 uses remaining")).toBe(
    0,
  );
  expect(() => em("n1", 6, { used: 5 })).toThrow();
  for (const action of Object.keys(characterCombatAdapter("emilie")!.actions))
    em(action);
});
