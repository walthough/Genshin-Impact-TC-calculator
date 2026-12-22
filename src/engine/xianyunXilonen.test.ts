import { it, expect } from "vitest";
import { characterCombatAdapter } from "./characterCombat";
import { preview, fact } from "./combatPreviewFixture";
import { resolveBuffs } from "./buffs";
const cloud = (a: string, c = 0, s = {}, asc = 6) =>
  preview("xianyun", a, c, { atk: 1000, baseAtk: 500, ...s }, asc);
const skate = (a: string, c = 0, s = {}, asc = 6) =>
  preview("xilonen", a, c, { atk: 1500, def: 1000, baseDef: 500, ...s }, asc);
const healing = "Party healing per member";
it("limits Skyladder per target and accounts for cancellations and free casts", () => {
  expect(cloud("skill").packets[0].base).toBe(248);
  expect(cloud("skill", 1, { struck: 1 }).packets).toHaveLength(0);
  expect(fact(cloud("cancel", 1), "Skill charges")).toBe(2);
  expect(fact(cloud("cancel"), "Skill cooldown")).toBe(9);
  for (const [burst, casts, cd] of [
    [15.99, 7, 0],
    [16, 7, 12],
    [1, 8, 12],
  ])
    expect(fact(cloud("skill", 6, { burst, casts }), "Skill cooldown")).toBe(
      cd,
    );
  expect(() => cloud("wave", 0, { steps: 0 })).toThrow();
});
it("resolves Wave before new independent Pinions and scales C4 and C6 by steps", () => {
  for (const [steps, base, heal, cd] of [
    [1, 1160, 550, 0.15],
    [2, 1480, 880, 0.35],
    [3, 3376, 1650, 0.7],
  ]) {
    expect(cloud("wave", 0, { steps }).packets[0].base).toBeCloseTo(base);
    const v = cloud("wave", 6, {
      steps,
      heal: 5,
      pin1: 19.99,
      pin2: 20,
      targets: 4,
    });
    expect(v.packets[0].rate).toBeCloseTo(0.09);
    expect(v.packets[0].critical / v.packets[0].normal).toBeCloseTo(1.5 + cd);
    expect(fact(v, healing)).toBeCloseTo(heal);
    expect(fact(v, "Storm Pinions after hit")).toBe(4);
  }
  expect(fact(cloud("wave", 4, { heal: 4.99 }), healing)).toBe(0);
});
it("uses the last stack on impact and keeps Starwicker separate from A4", () => {
  const s = { burst: 15.99, used: 7, last: 0.4 };
  const v = cloud("high", 0, s);
  expect(v.packets.map((p) => p.base)).toEqual([3419.344, 392]);
  expect(fact(v, "Assistance remaining")).toBe(0);
  expect(cloud("collision", 0, s).packets).toHaveLength(1);
  for (const override of [
    { last: 0.399 },
    { chosen: 0 },
    { burst: 16 },
    { used: 8 },
  ])
    expect(
      fact(cloud("low", 0, { ...s, ...override }), "Shockwave bonus"),
    ).toBe(0);
  expect(fact(cloud("ally", 2, { ...s, atk: 5000 }), "Shockwave bonus")).toBe(
    18000,
  );
  expect(fact(cloud("ally", 2, s, 3), "Shockwave bonus")).toBe(0);
});
it("uses current ATK for both team heals even after all jump stacks are spent", () => {
  expect(fact(cloud("burst"), healing)).toBeCloseTo(1499.3816);
  expect(
    fact(cloud("tick", 2, { burst: 2.5, used: 8, ladder: 14.99 }), healing),
  ).toBeCloseTo(1100 * 0.43008 + 269.6314);
  expect(fact(cloud("tick", 2, { burst: 5, ladder: 15 }), healing)).toBeCloseTo(
    699.7114,
  );
  expect(fact(cloud("tick", 2, { burst: 16 }), healing)).toBe(0);
});
const team = { first: 4, second: 4, age: 1, points: 55 };
it("activates duplicate Electro samples once after the qualifying hit", () => {
  const v = skate("n1", 2, { ...team, gain: 0.1, echo: 14 });
  expect(v.packets[0].base).toBeCloseTo(560.221);
  expect(fact(v, "Electro Energy restored")).toBe(25);
  expect(fact(v, "Electro Burst CD reduction")).toBe(6);
  expect(fact(v, "A4 equivalent Burst now")).toBe(1);
  expect(fact(v, "Nightsoul points after action")).toBe(0);
  expect(
    fact(skate("low", 2, { ...team, echo: 13.99 }), "A4 equivalent Burst now"),
  ).toBe(0);
  for (const s of [{ gain: 0.099 }, { points: 54 }, { age: 9, fuel: 1 }])
    expect(fact(skate("n1", 0, { ...team, ...s }), "Full activation now")).toBe(
      0,
    );
  expect(fact(skate("n1", 0, team, 0), "Full activation now")).toBe(0);
});
it("matches C2 by character and shred by damage element", () => {
  const buffs = (samples: number) =>
    skate("burst", 2, { first: 1, second: 2, third: 3, samples }).buffs;
  const hit = (actorElement: string, samples = 14.99) =>
    resolveBuffs(buffs(samples), {
      actorElement,
      actor: "ally",
      active: "ally",
      time: 0,
      hp: 1,
      kind: "burst",
      element: "Hydro",
    });
  expect(hit("Pyro").sources[0].atkPct).toBe(0.45);
  expect(hit("Hydro").sources[0].hpPct).toBe(0.45);
  expect(hit("Cryo").sources[0].critDamage).toBe(0.6);
  expect(hit("Geo").modifiers).toEqual({ resReduction: 0.09 });
  expect(hit("Hydro", 15).sources).toHaveLength(0);
  expect(skate("burst", 3).packets[0].effectiveResistance).toBeCloseTo(-0.08);
});
it("splits physical normals and spends C4 per enemy per strike", () => {
  const v = skate("n2", 4, { used: 4, targets: 2, skill: 14.99 });
  expect(v.packets[0].base).toBeCloseTo(1060.607);
  expect(v.packets[1].base).toBeCloseTo(410.607);
  expect(fact(v, "C4 remaining")).toBe(0);
  expect(skate("low", 4, { skill: 15 }).packets[0].base).toBeCloseTo(1278.377);
  expect(() => skate("charged", 0, { age: 1 })).toThrow();
  expect(() => skate("n4")).toThrow();
});
it("switches Ardent beats to healing and expires DEF independently", () => {
  expect(skate("burst").packets.map((p) => p.base)).toEqual([
    2812.8, 2812.8, 2812.8,
  ]);
  expect(skate("burst", 0, team).packets).toHaveLength(1);
  expect(
    fact(
      skate("tick", 0, { ...team, night: 14.99, burst: 12 }),
      "Active healing",
    ),
  ).toBeCloseTo(1644.73764);
  expect(
    fact(
      skate("tick", 0, { ...team, night: 15, burst: 1.5 }),
      "Active healing",
    ),
  ).toBeCloseTo(1540.73764);
  expect(
    fact(skate("tick", 0, { ...team, burst: 12.01 }), "Active healing"),
  ).toBe(0);
});
it("preserves Blade Roller at cap in C6 and gates repeat triggers", () => {
  expect(fact(skate("n4", 6, team), "Blade Roller after action")).toBe(1);
  const p = skate("n1", 6, { age: 1, imperishable: 15, skill: 1 }).packets[0];
  expect(p.base).toBeCloseTo(4210.221);
  expect(p.totalBonus).toBeCloseTo(0.8);
  expect(
    skate("n1", 6, { age: 1, imperishable: 5 }).packets[0].base,
  ).toBeCloseTo(560.221);
  expect(
    fact(skate("heal", 6, { age: 1, points: 0, imperishable: 1.5 }), healing),
  ).toBe(1200);
  expect(
    fact(
      skate("move", 6, { age: 1, imperishable: 14.99 }),
      "Imperishable Night triggered",
    ),
  ).toBe(0);
});
it("handles Transmission and C1 time limits", () => {
  expect(fact(skate("swap", 1, { swap: 10 }), "Phlogiston restored")).toBe(15);
  expect(fact(skate("swap", 1, { swap: 9.99 }), "Phlogiston restored")).toBe(0);
  expect(
    fact(
      skate("skill", 1, { age: 2, start: 1, points: 12 }),
      "Nightsoul points after action",
    ),
  ).toBe(57);
  expect(skate("n1", 1, { age: 13.05 }).packets[0].element).toBe("Physical");
});
it("evaluates every action at C6", () => {
  for (const a of Object.keys(characterCombatAdapter("xianyun")!.actions))
    cloud(a, 6);
  for (const a of Object.keys(characterCombatAdapter("xilonen")!.actions))
    skate(a, 6, { age: a === "n4" ? 1 : -1 });
});
it("halves incoming poise damage only with C1 and an active sample", () => {
  const poise = (c: number, s = {}) =>
    fact(skate("burst", c, s), "Incoming poise damage before action");
  expect(poise(0, team)).toBe(100);
  expect(poise(1, team)).toBe(50);
  expect(poise(2)).toBe(50);
  const three = { first: 1, second: 2, third: 3 };
  expect(poise(2, { ...three, samples: 14.99 })).toBe(50);
  expect(poise(2, { ...three, samples: 15 })).toBe(100);
});
