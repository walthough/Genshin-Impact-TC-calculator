import { it, expect } from "vitest";
import { evaluate, defaults } from "../data/build";
import { polearms } from "./weaponRules";
import { resolveBuffs } from "./buffs";
import { starter, changePiece, slots } from "./artifacts";
const hit = (patch: Partial<typeof defaults> & { c6Triggers?: number[] }) =>
  evaluate({ ...defaults, ...patch });
it("uses separate rows including both N5 strikes and three plunge paths", () => {
  const values = [
    0.836496, 0.860894, 1.089188, 1.171094, 0.593633, 0.628, 1.533576, 2.42565,
    1.167138, 2.333781, 2.915019,
  ];
  values.forEach((v, action) => {
    const h = hit({ action });
    expect(h.talent).toBeCloseTo(v, 6);
    expect(h.bonus).toBe(action < 7 ? 0.48 : 0);
  });
});
it("C1 removes stamina only on infused charged attacks", () => {
  const s = { action: 7, skill: 10 };
  expect(hit(s).character.stamina).toBe(25);
  expect(hit({ ...s, constellation: 1 }).character.stamina).toBe(0);
  expect(hit({ ...s, constellation: 1, skillAge: 9 }).character.stamina).toBe(
    25,
  );
  expect(hit(s).character.appliesBlossom).toBe(true);
});
it("C2 adds captured HP only to Blood Blossom while other stats are dynamic", () => {
  const s = { action: 11, blossomHp: 20000 };
  const a = hit(s),
    b = hit({ ...s, constellation: 2 });
  expect(b.element).toBe("Pyro");
  expect(b.character.kind).toBe("skill");
  expect(b.base - a.base).toBeCloseTo(2000);
  expect(hit({ ...s, hpPct: 50, constellation: 2 }).blossomFlat).toBe(2000);
  expect(hit({ action: 12, constellation: 2 }).character.appliesBlossom).toBe(
    true,
  );
  expect(hit({ action: 12, constellation: 2 }).blossomFlat).toBe(0);
});
it("uses C3 for the conversion and skill damage, C5 for Burst", () => {
  const h = hit({ skill: 10, constellation: 3, action: 11 });
  expect(h.stats.conversions[0].rate).toBe(0.07153);
  expect(h.talent).toBe(1.36);
  expect(hit({ action: 12, constellation: 4 }).talent).toBe(4.93952);
  expect(hit({ action: 12, constellation: 5 }).talent).toBe(5.64776);
});
it("uses the low HP Burst row at exactly half, before healing", () => {
  const h = hit({ action: 12, hpPercent: 50, targets: 5, aura: 1 });
  expect(h.healing).toBeCloseTo(h.stats.total.hp * 0.136 * 5);
  expect(h.talent).toBe(6.1744);
  expect(h.reaction?.name).toBe("Vaporize");
  expect(h.totalBonus).toBeCloseTo(0.33);
  expect(hit({ action: 12, hpPercent: 51, character: 0 }).talent).toBe(4.93952);
  expect(hit({ action: 12, hpPercent: 50, character: 0 }).talent).toBe(6.1744);
  expect(hit({ action: 12, aura: 3 }).packet?.name).toBe("Overloaded");
});
it("A1 and C4 stack for allies and expire independently", () => {
  const s = { skill: 1, skillAge: 9, constellation: 4, markedDefeatAge: 14 };
  const team = (actor: string, patch = {}) =>
    resolveBuffs(hit({ ...s, ...patch }).character.allyBuffs, {
      actor,
      active: actor,
      time: 0,
      kind: "normal",
      element: "Physical",
      hp: 1,
    }).sources.reduce((n, x) => n + (x.critRate ?? 0), 0);
  expect(team("hutao")).toBe(0);
  expect(team("ally")).toBe(0.24);
  expect(team("ally", { skillAge: 17 })).toBe(0.12);
  expect(team("ally", { markedDefeatAge: 15 })).toBe(0.12);
  expect(team("ally", { character: 0, constellation: 3 })).toBe(0);
});
it("C6 requires a trigger, lasts ten seconds and respects the 60s lockout", () => {
  const s = { constellation: 6, hpPercent: 10 };
  expect(hit(s).character.c6).toBe(false);
  expect(hit({ ...s, c6Age: 9 }).critRate - hit(s).critRate).toBeCloseTo(1);
  expect(hit({ ...s, c6Age: 9 }).rate).toBe(1);
  expect(hit({ ...s, c6Age: 10 }).character.c6).toBe(false);
  expect(hit({ ...s, c6Triggers: [59, 0] }).character.c6).toBe(false);
  expect(hit({ ...s, c6Triggers: [60, 0] }).character.resistanceBonus).toBe(2);
  expect(hit({ ...s, c6Age: 0, constellation: 5 }).character.c6).toBe(false);
});
it("feeds real ER into Emblem and filters The Catch by attack kind", () => {
  const polearm = polearms.findIndex((w) => w.slug === "thecatch");
  expect(hit({ polearm, action: 12 }).bonus).toBe(0.32);
  expect(hit({ polearm, action: 11 }).bonus).toBe(0);
  expect(
    hit({ polearm, action: 12 }).critRate - hit({ polearm }).critRate,
  ).toBeCloseTo(0.12);
  const artifacts = slots
    .slice(0, 4)
    .reduce(
      (b, k) => changePiece(b, k, { set: "Emblem of Severed Fate" }),
      starter,
    );
  const h = evaluate({ ...defaults, action: 12, artifacts, er: 80 });
  expect(h.effects.find((x) => x.tier === 4)?.modifiers.extraBonus).toBeCloseTo(
    h.stats.total.er * 0.25,
  );
});
it("rejects invalid hit assumptions", () => {
  for (const patch of [
    { action: 13 },
    { targets: 6 },
    { constellation: -1 },
    { burst: 11 },
    { c6Triggers: [-1] },
    { blossomHp: -1 },
  ])
    expect(() => hit(patch)).toThrow();
});
it("checks actual C6 threshold crossings, lethal hits and one HP events", () => {
  const check = (before: number, after: number) =>
    evaluate({
      ...defaults,
      constellation: 6,
      healthEvents: [{ max: 1000, age: 1, before, after }],
    }).character.c6;
  expect(check(500, 250)).toBe(false);
  expect(check(250, 249)).toBe(true);
  expect(check(200, 100)).toBe(false);
  expect(check(100, 0)).toBe(true);
  expect(check(2, 1)).toBe(true);
  expect(() => check(1200, 1000)).toThrow();
});
