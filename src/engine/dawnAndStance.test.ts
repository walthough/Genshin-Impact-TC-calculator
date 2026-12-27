import catalog from "../data/generated/kits.json?raw";
import { evaluateCharacterCombat } from "./characterCombat";
import type { Kit } from "./talents";
import { expect, it } from "vitest";
import { fact, preview } from "./combatPreviewFixture";
import { resolveBuffs } from "./buffs";
import { lunarRecipientBonus } from "./ainoC6";
import { directDamage } from "./advanced";

it("checks Searing Ember at Dawn cast independently of live speed", () => {
  const hit = (lastHitAge: number, dawnStacks = -1) =>
    preview("diluc", "explosion", 2, {
      dawnAge: 1,
      hitStacks: 1,
      lastHitAge,
      dawnStacks,
    });
  expect(hit(10.999).packets[0].base).toBeCloseTo(2570.4);
  expect(fact(hit(10.5), "C2 Attack Speed bonus")).toBe(0);
  expect(hit(11).packets[0].base).toBeCloseTo(2448);
  expect(hit(0.5).packets[0].base).toBeCloseTo(2448);
  expect(fact(hit(0.5), "C2 Attack Speed bonus")).toBe(5);
  const split = preview("diluc", "explosion", 2, {
    dawnAge: 1,
    lastHitAge: 0.5,
    hitStacks: 3,
    dawnStacks: 2,
  });
  expect(split.packets[0].base).toBeCloseTo(2692.8);
  expect(fact(split, "C2 Attack Speed bonus")).toBe(15);
  expect(hit(2, 0).packets[0].base).toBeCloseTo(2448);
  expect(() => hit(2, 4)).toThrow(/Invalid input/);
});

it("requires a real refresh for prior Fatal Reckoning stacks", () => {
  const hit = (stackAge: number) =>
    preview("albedo", "burst", 2, { stacks: 4, stackAge }).packets[0];
  expect(() => hit(-1)).toThrow(/refresh/);
  expect(() => preview("albedo", "burst", 2, { stacks: 1 })).toThrow(/refresh/);
  expect(hit(0).base).toBeCloseTo(5366.4);
  expect(hit(29.999).base).toBeCloseTo(5366.4);
  expect(hit(30).base).toBeCloseTo(4406.4);
});

it("separates Gaming's cast application from sustained resistance", () => {
  const entry = preview("gaming", "burst", 0);
  const pyro = "Brief Pyro application to Gaming";
  const resistance = "Interruption resistance";
  expect(fact(entry, pyro)).toBe("Yes");
  expect(fact(entry, resistance)).toBe("Increased");
  for (const burstAge of [0, 11.999, 12, -1]) {
    const next = preview("gaming", "n1", 0, { burstAge });
    expect(fact(next, pyro)).toBe("No");
    expect(fact(next, resistance)).toBe(
      burstAge >= 0 && burstAge < 12 ? "Increased" : "Unchanged",
    );
  }
});

it("resolves all five Aino families for only the active owner through the C6 window", () => {
  const grants = (burstAge: number, active = "ally", other = 1, c = 6) => {
    const result = resolveBuffs(
      preview("aino", "ball", c, { burstAge, other }).buffs,
      {
        time: 0,
        actor: "ally",
        active,
        hp: 1,
        element: "Hydro",
        kind: "reaction",
      },
    );
    return { ...result.reactionBonuses, ...result.directBonuses };
  };
  for (const name of [
    "Electro-Charged",
    "Bloom",
    "Lunar-Charged",
    "Lunar-Bloom",
    "Lunar-Crystallize",
  ] as const) {
    expect(grants(14.999)[name]).toBe(0.35);
    expect(grants(14.999, "ally", 0)[name]).toBe(0.15);
    expect(grants(14.999, "aino")[name]).toBeUndefined();
    expect(grants(15)[name]).toBeUndefined();
    expect(grants(-1)[name]).toBeUndefined();
    expect(grants(0, "ally", 1, 5)[name]).toBeUndefined();
  }
});

it("keeps a manual total separate from other Lunar bonuses on the selected contributor", () => {
  const row = { id: "B", reactionBonus: 45, otherBonus: 10 };
  for (const [name, coefficient] of [
    ["Lunar-Charged", 3],
    ["Lunar-Bloom", 1],
    ["Lunar-Crystallize", 1.6],
  ] as const) {
    const bonus = lunarRecipientBonus(name, row, "B", 14.999, true);
    const hit = directDamage({
      event: { name },
      stats: { em: 0, critRate: 0, critDamage: 0, reactionBonus: bonus },
      talent: 100,
      resistance: 0,
    });
    expect(hit.normal).toBeCloseTo(145 * coefficient);
    expect(lunarRecipientBonus(name, row, "B", 15, true)).toBe(0.1);
    expect(lunarRecipientBonus(name, row, "B", 0, false)).toBe(0.25);
    expect(lunarRecipientBonus(name, row, "A", 0, false)).toBe(0.45);
    expect(lunarRecipientBonus(name, row, "", 0, true)).toBe(0.45);
  }
  expect(lunarRecipientBonus("Stellar Swirl", row, "B", 0, true)).toBe(0.45);
});

it("adds only C6 to Lauma's other Lunar bonus before expiry", () => {
  const lauma = (JSON.parse(catalog) as Kit[]).find((k) => k.slug === "lauma")!;
  const buffs = preview("aino", "burst", 6, { other: 1 }).buffs.filter((b) => b.id === "invention");
  const hit = (time: number, active: string) =>
    evaluateCharacterCombat(
      lauma,
      { ascension: 6, constellation: 0, trained: {} },
      "hold",
      { dew: 2, moon: 0, em: 800, lunar: 10 },
      { buffs, time, active },
    ).packets[1].normal;
  const base = 1.52 * 800 * 2 * 1.14 * 0.925;
  const manual = 1 + 4800 / 2800 + 0.1;
  expect(hit(14.999, "lauma")).toBeCloseTo(base * (manual + 0.35));
  expect(hit(14.999, "aino")).toBeCloseTo(base * manual);
  expect(hit(15, "lauma")).toBeCloseTo(base * manual);
});
