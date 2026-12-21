import { expect, it } from "vitest";
import catalog from "../data/generated/kits.json?raw";
import { resolveBuffs } from "./buffs";
import {
  characterCombatAdapter,
  evaluateCharacterCombat,
} from "./characterCombat";
import type { Kit } from "./talents";

const kits: Kit[] = JSON.parse(catalog);
const slugs = ["jean", "sayu", "shikanoinheizou", "sucrose"];

it("keeps Jean's enemy impacts independent of attack and resistance modifiers", () => {
  const impact = (percent: number, inputs = {}) =>
    preview("jean", "fall", 6, { enemyHp: 84000, impact: percent, ...inputs });
  expect(fact(impact(12.5), "Enemy fall damage")).toBe(10500);
  const wall = impact(12.5, { bonus: 120, resistance: -30, atk: 5000 });
  expect(fact(wall, "Enemy fall damage")).toBe(10500);
  expect(wall.packets).toHaveLength(0);
  expect(fact(impact(0), "Enemy fall damage")).toBe(0);
  expect(() => impact(-1)).toThrow(RangeError);
});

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

it("evaluates Jean’s held Skill with additive C1 and field-scoped Anemo C4", () => {
  const inputs = { atk: 1000, hold: 1.01, fieldAge: 2, bonus: 50 };
  const result = preview("jean", "skill", 5, inputs).packets[0];
  expect(result.base).toBe(3650);
  expect(result.bonusMultiplier).toBe(1.9);
  expect(result.effectiveResistance).toBeCloseTo(-0.3);
  expect(
    preview("jean", "skill", 5, { ...inputs, hold: 1, targetInside: 0 })
      .packets[0].bonusMultiplier,
  ).toBe(1.5);
  expect(preview("jean", "n1", 5, inputs).packets[0].effectiveResistance).toBe(
    0.1,
  );
});

it("calculates Jean’s healing and consumes C6 linger on the third attack or at ten seconds", () => {
  const cast = preview("jean", "burst", 6, { atk: 1000, healingBonus: 20 });
  expect(fact(cast, "Activation healing per party member")).toBeCloseTo(6217.2);
  expect(fact(cast, "Energy restored at cast")).toBe(16);
  const inputs = { leftAge: 9.99, hitsAfterLeaving: 2 };
  expect(
    fact(
      preview("jean", "n1", 6, inputs),
      "Recipient incoming damage reduction",
    ),
  ).toBe(35);
  expect(
    fact(
      preview("jean", "n1", 6, { ...inputs, hitsAfterLeaving: 3 }),
      "Recipient incoming damage reduction",
    ),
  ).toBe(0);
  expect(
    fact(
      preview("jean", "n1", 6, { ...inputs, leftAge: 10 }),
      "Recipient incoming damage reduction",
    ),
  ).toBe(0);
});

it("uses level, EM and swirled element resistance for Jean-owned Swirl", () => {
  const damage = 1446.853458 * 0.6 * (1 + (16 * 100) / 2100) * 0.9;
  const result = preview("jean", "swirl", 6, {
    em: 100,
    swirlElement: 1,
    fieldAge: 3,
    critRate: 100,
    bonus: 80,
    enemyLevel: 110,
  });
  expect(result.packets).toHaveLength(0);
  expect(result.swirl?.normal).toBeCloseTo(damage);
  expect(result.swirl?.critical).toBe(result.swirl?.normal);
  expect(fact(result, "Pyro Swirl damage")).toBeCloseTo(damage);
});

it("separates Sayu’s infused hit, steps the C2 bonus and interpolates the held cooldown", () => {
  const kick = preview("sayu", "holdKick", 5, {
    atk: 1000,
    rollTime: 9.99,
    absorbed: 1,
  });
  expect(kick.packets.map(({ element, base }) => [element, base])).toEqual([
    ["Anemo", 2720],
    ["Pyro", 952],
  ]);
  expect(kick.packets[0].totalBonus).toBeCloseTo(0.627);
  expect(fact(kick, "Skill cooldown")).toBeCloseTo(10.995);
  expect(
    preview("sayu", "holdKick", 5, { rollTime: 10 }).packets[0].totalBonus,
  ).toBeCloseTo(0.66);
});

it("resolves Daruma HP branching and caps C6 EM scaling", () => {
  expect(
    preview("sayu", "daruma", 0, { burstAge: 2, recipientHp: 70 }).packets,
  ).toHaveLength(0);
  const result = preview("sayu", "daruma", 6, {
    atk: 1000,
    em: 2500,
    burstAge: 2,
    recipientHp: 70,
  });
  expect(result.packets[0].base).toBeCloseTo(4650);
  expect(fact(result, "Active recipient healing per tick")).toBeCloseTo(7661.4);
  expect(
    fact(result, "A4 healing for each nearby additional character"),
  ).toBeCloseTo(1532.28);
  const stellar = preview("sayu", "swirl", 4, {
    em: 500,
    stellar: 1,
    a1Age: 2,
    c4Age: 1.99,
  });
  expect(fact(stellar, "A1 Swirl healing per party member")).toBe(900);
  expect(fact(stellar, "C4 Energy gained from reaction")).toBe(0);
});

it("resolves full Heartstopper stacks and C6 CRIT with the archived skill parameters", () => {
  const strike = preview("shikanoinheizou", "skill", 6, {
    atk: 1000,
    stacks: 4,
    stackAge: 59.99,
  }).packets[0];
  expect(strike.base).toBeCloseTo(7110);
  expect(strike.rate).toBeCloseTo(0.21);
  expect(strike.critical / strike.normal).toBeCloseTo(1.82);
  expect(
    preview("shikanoinheizou", "skill", 6, {
      atk: 1000,
      stacks: 4,
      stackAge: 60,
    }).packets[0].base,
  ).toBeCloseTo(2844);
});

it("gates Heizou Declension and caps Iris energy independently of selected target hits", () => {
  const result = preview("shikanoinheizou", "burst", 6, {
    atk: 1000,
    irisElement: 2,
    irisHits: 1,
    irisTriggers: 4,
  });
  expect(result.packets[0].base).toBeCloseTo(3933.6);
  expect(result.packets[1].base).toBeCloseTo(268.2);
  expect(fact(result, "Energy restored by Iris explosions")).toBe(13.5);
  expect(
    fact(
      preview("shikanoinheizou", "swirl", 6, {
        swirlElement: 1,
        lastSwirlAge: 0.1,
      }),
      "Declension stacks after action",
    ),
  ).toBe(1);
  expect(
    fact(
      preview("shikanoinheizou", "swirl", 6, { stellar: 1, onField: 0 }),
      "Declension stacks after action",
    ),
  ).toBe(0);
});

it("scopes Sucrose EM to allies and matches A1 by character element", () => {
  const grant = preview("sucrose", "skill", 6, {
    em: 600,
    swirlAge: 2,
    swirlElement: 1,
  });
  const actor = {
    actor: "diluc",
    active: "diluc",
    actorElement: "Pyro",
    time: 0,
    hp: 1,
    kind: "normal",
    element: "Physical",
  };
  expect(resolveBuffs(grant.buffs, actor).sources.map(({ em }) => em)).toEqual([
    50, 120,
  ]);
  expect(
    resolveBuffs(grant.buffs, { ...actor, actorElement: "Cryo" }).sources.map(
      ({ em }) => em,
    ),
  ).toEqual([120]);
  expect(
    resolveBuffs(grant.buffs, { ...actor, actor: "sucrose" }).sources,
  ).toHaveLength(0);
});

it("keeps absorbed Sucrose damage separate and limits C4 reduction to the current charge", () => {
  const result = preview("sucrose", "tick", 6, {
    atk: 1000,
    burstAge: 7.99,
    infused: 1,
    hexerei: 1,
  });
  expect(result.packets.map(({ element, base }) => [element, base])).toEqual([
    ["Anemo", 1850],
    ["Pyro", 550],
  ]);
  expect(result.packets[0].totalBonus).toBeCloseTo(0.0714285);
  expect(result.packets[1].totalBonus).toBeCloseTo(0.3571427);
  expect(
    fact(
      preview("sucrose", "n1", 6, { hits: 7, c4Roll: 6, cooldown: 2 }),
      "Current Skill charge cooldown after this hit",
    ),
  ).toBe(0);
  expect(
    fact(
      preview("sucrose", "n1", 6, { hits: 6, c4Roll: 6, cooldown: 2 }),
      "Current Skill charge cooldown after this hit",
    ),
  ).toBe(2);
});

it("stacks Sucrose spirits only for eligible recipients and damage kinds", () => {
  const s = { hexerei: 1, smallAge: 14.99, burstAge: 19.99 };
  const grant = preview("sucrose", "n1", 0, s);
  const bonus = (kind: string, hexerei: boolean) =>
    resolveBuffs(grant.buffs, {
      actor: "ally",
      active: "sucrose",
      element: "Anemo",
      kind,
      hexerei,
      time: 0,
      hp: 1,
    }).modifiers.extraBonus;
  for (const kind of ["normal", "charged", "plunge", "skill", "burst"]) {
    expect(bonus(kind, false)).toBeCloseTo(0.0571428, 7);
    expect(bonus(kind, true)).toBeCloseTo(0.1285713, 7);
  }
  expect(bonus("proc", true)).toBeUndefined();
  expect(bonus("reaction", true)).toBeUndefined();
  const hit = (action: string, patch: object) =>
    preview("sucrose", action, 0, { ...s, ...patch }).packets[0].totalBonus;
  expect(hit("skill", { smallAge: -1, burstAge: 20 })).toBeCloseTo(
    0.0571428,
    7,
  );
  expect(hit("n1", { smallAge: 15, burstAge: 20 })).toBe(0);
  expect(hit("n1", { hexerei: 0 })).toBe(0);
  expect(hit("tick", { smallAge: 1, burstAge: 2 })).toBeCloseTo(0.0714285, 7);
  expect(hit("tick", { smallAge: 16, burstAge: 2 })).toBeCloseTo(0.1285713, 7);
});

it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
