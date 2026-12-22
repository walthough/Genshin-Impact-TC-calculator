import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
import { characterCombatAdapter } from "./characterCombat";
const k = (a: string, c = 0, s = {}, asc = 6) =>
  preview("kinich", a, c, { atk: 1000, skillAge: 1, ...s }, asc);
const l = (a: string, c = 0, s = {}, asc = 6) =>
  preview("lauma", a, c, { atk: 1000, em: 800, ...s }, asc);
it("splits the throw and distinguishes swing from grapple", () => {
  expect(k("charged").packets.map((p) => p.base)).toEqual([
    484.18, 484.18, 484.18,
  ]);
  expect(k("air").packets[0].base).toBeCloseTo(1677);
  expect(fact(k("swing"), "Skill cooldown")).toBeCloseTo(7.2);
  expect(
    fact(k("skill", 1, { points: 20, landing: 6 }), "Nightsoul after action"),
  ).toBe(0);
  expect(
    fact(k("air", 1, { landing: 5 }), "Landing movement speed bonus"),
  ).toBe(30);
});
it("caps point events and checks Desolation independently", () => {
  for (const [a, g] of Object.entries({
    tick: 2,
    blind: 4,
    loop: 3,
    reaction: 7,
  }))
    expect(
      fact(k(a, 0, { marked: 1, restore: 0.8 }), "Nightsoul after action"),
    ).toBe(g);
  for (const s of [
    { marked: 1, restore: 0.799 },
    { marked: 0 },
    { marked: 1, skillAge: 10 },
  ])
    expect(fact(k("reaction", 0, s), "Nightsoul after action")).toBe(0);
  expect(
    fact(k("reaction", 0, { marked: 1 }, 0), "Nightsoul after action"),
  ).toBe(0);
  expect(fact(k("loop", 0, { points: 19 }), "Nightsoul after action")).toBe(20);
});
it("applies shred between Loop Shots and checks C4 cooldown", () => {
  const p = k("loop", 4, { refund: 2.8 });
  expect(p.packets.map((x) => x.normal)).toEqual([
    716 * 0.5 * 0.9,
    716 * 0.5 * 1.1,
  ]);
  expect(fact(p, "C4 Energy")).toBe(5);
  expect(fact(k("cannon", 4, { points: 20, refund: 2.79 }), "C4 Energy")).toBe(
    0,
  );
});
it("copies first Cannon and independent Hunter bonuses to a separate bounce", () => {
  const s = {
    points: 20,
    bounce: 1,
    latest: 1,
    previous: 14.99,
    shred: 5.99,
    otherShred: 6,
  };
  const p = k("cannon", 6, s);
  expect(p.packets[0].critical).toBeCloseTo(
    (8593 + 6400) * 2 * 0.5 * 1.1 * 2.5,
  );
  expect(p.packets[1].critical).toBeCloseTo(13400 * 2 * 0.5 * 0.9 * 2.5);
  expect(fact(p, "Nightsoul after action")).toBe(0);
  expect(
    k("cannon", 6, { ...s, fired: 1, previous: 15 }).packets[1].normal,
  ).toBeCloseTo(10200 * 0.5 * 0.9);
  expect(k("cannon", 6, { ...s, points: 19 }).packets).toHaveLength(0);
  expect(k("cannon", 0, s, 3).packets[0].base).toBeCloseTo(6874.4);
});
it("extends only live Blessings and buffs both Ajaw hits", () => {
  const p = k("burst", 5, { skillAge: 9 });
  expect(fact(p, "Blessing remaining")).toBeCloseTo(2.7);
  expect(p.packets[0].normal).toBeCloseTo(1675 * 0.5 * 0.9 * 1.7);
  expect(k("breath", 5, { burstAge: 14 }).packets[0].normal).toBeCloseTo(
    1509.2 * 0.5 * 0.9 * 1.7,
  );
  expect(k("breath", 5, { burstAge: 15 }).packets).toHaveLength(0);
  expect(k("loop", 0, { skillAge: 11.7, extended: 1 }).packets).toHaveLength(0);
});
it("requires Dew and separates A4 Skill and A1 Lunar effects", () => {
  expect(l("hold").packets).toHaveLength(0);
  const p = l("hold", 0, { dew: 3, gleam: 1 });
  expect(p.packets[0].normal).toBeCloseTo(1580.8 * 0.5 * 0.9 * 1.32);
  const lunar = 1.52 * 800 * 3 * 1.14 * (1 + 4800 / 2800) * 0.925;
  expect(p.packets[1].critical).toBeCloseTo(lunar * 1.7);
  expect(p.packets[1].average).toBeCloseTo(lunar * 1.105);
  expect(l("hold", 0, { dew: 3 }).packets[1].average).toBeCloseTo(
    lunar * 1.025,
  );
  expect(l("skill", 0, {}, 0).packets[0].normal).toBeCloseTo(1216 * 0.5 * 0.9);
});
it("converts in either order only once and expires Hymn cohorts separately", () => {
  expect(
    fact(l("burst", 0, { song: 3, songAge: 14 }), "Pale Hymn gained"),
  ).toBe(36);
  expect(
    fact(l("burst", 0, { song: 3, songAge: 15 }), "Pale Hymn gained"),
  ).toBe(18);
  const p = l("hold", 0, { burstAge: 14.99, dew: 2, targets: 4 });
  expect(fact(p, "Pale Hymn remaining")).toBe(8);
  for (const s of [{ burstAge: 15 }, { burstAge: 1, used: 1 }])
    expect(fact(l("hold", 0, { ...s, dew: 2 }), "Moon Song remaining")).toBe(2);
  expect(
    fact(
      l("damage", 0, {
        burstAge: 15,
        hymn: 10,
        extraAge: 12,
        extra: 3,
        targets: 5,
      }),
      "Pale Hymn spent",
    ),
  ).toBe(3);
});
it("adds C2 and C3 Hymn after Lunar bonuses before resistance and elevation", () => {
  const p = l("hold", 6, { gleam: 1, dew: 1, burstAge: 1 });
  expect(p.packets[1].normal).toBeCloseTo(
    (1.9 * 800 * 1.14 * (1 + 4800 / 2800 + 0.4) + 6.778 * 800) * 1.25,
  );
  expect(fact(p, "Bloom family flat per buffed target")).toBeCloseTo(
    8.472 * 800,
  );
});
it("gates Sanctuary hits and refreshes only C6 stacks", () => {
  const s = {
    skillAge: 14,
    last: 2,
    refund: 5,
    procs: 7,
    sixth: 3,
    sixthAge: 2,
  };
  const p = l("pulse", 6, s);
  expect(p.packets[0].normal).toBeCloseTo(
    (1200 + 2.4 * 800) * 0.5 * 0.9 * 1.32,
  );
  expect(p.packets[1].normal).toBeCloseTo(
    1.85 * 800 * 1.14 * (1 + 4800 / 2800),
  );
  expect(fact(p, "Pale Hymn remaining")).toBe(5);
  expect(fact(p, "C4 Energy")).toBe(4);
  expect(fact(l("pulse", 6, { ...s, refund: 4.99 }), "C4 Energy")).toBe(0);
  expect(l("pulse", 6, { ...s, procs: 8 }).packets).toHaveLength(1);
  expect(l("pulse", 6, { ...s, last: 1.99 }).packets).toHaveLength(0);
  expect(l("pulse", 6, { ...s, skillAge: 15 }).packets).toHaveLength(0);
  expect(fact(l("skill", 6, s), "Pale Hymn remaining")).toBe(0);
});
it("converts one normal only with live stacks", () => {
  const p = l("n1", 6, { sixth: 1, sixthAge: 1 });
  expect(p.packets[0].scaled).toBe(1200);
  expect(fact(p, "Pale Hymn remaining")).toBe(0);
  expect(l("n1", 6).packets[0].base).toBeCloseTo(337.024);
});
it("checks Threads and caps movement reductions", () => {
  expect(
    fact(
      l("reaction", 1, { burstAge: 19, heal: 1.9, healingBonus: 20 }),
      "Active character healing",
    ),
  ).toBeCloseTo(4800);
  for (const s of [{ skillAge: 20 }, { burstAge: 1, heal: 1.89 }])
    expect(fact(l("reaction", 1, s), "Active character healing")).toBe(0);
  const p = l("form", 1, { em: 1100 });
  expect(fact(p, "Movement stamina per second")).toBe(15);
  expect(fact(p, "Form cooldown")).toBeCloseTo(3.2);
  expect(fact(p, "Maximum duration")).toBe(15);
});
it("evaluates every C6 action and rejects invalid resources", () => {
  for (const slug of ["kinich", "lauma"])
    for (const a of Object.keys(characterCombatAdapter(slug)!.actions))
      preview(slug, a, 6);
  expect(() => k("loop", 6, { points: 21 })).toThrow();
  expect(() => l("hold", 6, { dew: 1.5 })).toThrow();
});

it("grants five particles only for the first available Cannon per Blessing", () => {
  const particles = (s = {}) =>
    fact(k("cannon", 6, { points: 20, bounce: 1, ...s }), "Dendro particles");
  expect(particles()).toBe(5);
  expect(particles({ fired: 1 })).toBe(0);
  expect(particles({ points: 19 })).toBe(0);
  expect(particles({ skillAge: 10 })).toBe(0);
});
