import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
const n = (a: string, c = 0, s = {}, asc = 6) =>
  preview(
    "nefer",
    a,
    c,
    { atk: 1000, em: 600, dance: 1, dew: 1, gleam: 1, ...s },
    asc,
  );
it("separates kicks, mixed Senet and Slither stamina", () => {
  expect(n("n3").packets.map((p) => p.base)).toEqual([252.4, 252.4]);
  expect(n("skill").packets[0].base).toBeCloseTo(763.84 + 916.608);
  expect(
    fact(n("charged", 0, { dew: 0, slither: 2 }), "Stamina cost"),
  ).toBeCloseTo(61.3);
  for (const s of [{ dance: 9 }, { used: 3 }])
    expect(fact(n("charged", 0, s), "Stamina cost")).toBe(50);
});
it("charges one Dew for three Lunar packets and refreshes the cap", () => {
  const p = n("charged", 0, { first: 8, second: 9, seeds: 2, used: 2 });
  expect(p.packets).toHaveLength(5);
  expect(p.packets[2].base).toBeCloseTo(0.96 * 700 * 1.24 * 1.1225);
  expect(fact(p, "Verdant Dew left")).toBe(0);
  expect(fact(p, "Performances left")).toBe(0);
  expect(fact(n("charged", 0, { full: 8, seeds: 2 }), "EM gain")).toBe(0);
  expect(fact(n("charged", 2, { seeds: 5 }, 0), "Veils left")).toBe(0);
});
it("boosts C1 addition and C2 stack lifetime and skill gain", () => {
  expect(n("charged", 1, { first: 2 }).packets[2].normal).toBeCloseTo(
    (0.96 * 600 * 1.08 * 1.105 * (1 + 3600 / 2600) + 360 * 1.08) * 0.9,
  );
  expect(fact(n("skill", 2, { first: 13, second: 14 }), "Veils left")).toBe(3);
  expect(fact(n("charged", 2, { seeds: 5 }), "EM gain")).toBe(200);
});
it("consumes Veils on both Vow hits with a separate shred linger", () => {
  const p = n("burst", 5, { dance: 9, exit: 4.49, first: 1 });
  expect(p.packets[1].normal).toBeCloseTo(
    (4212 + 8424 * 0.6) * 1.22 * 0.5 * 1.05,
  );
  expect(fact(p, "Veils left")).toBe(0);
  expect(
    fact(n("burst", 4, { dance: 9, exit: 4.5 }), "Dendro RES reduction"),
  ).toBe(0);
});
it("converts Nefer's second strike, adds C6 and limits Slither", () => {
  const p = n("charged", 6, { seeds: 5, bloom: 4, em: 900 });
  expect(p.packets).toHaveLength(6);
  expect(p.packets[1].base).toBeCloseTo(0.85 * 1100 * 1.4 * 1.14);
  expect(p.packets[5].base).toBeCloseTo(1.2 * 1100 * 1.4 * 1.14);
  expect(fact(p, "Slither Dew provision")).toBe(150);
  expect(fact(n("charged", 4, { bloom: 5 }), "Slither Dew provision")).toBe(0);
  expect(() => n("charged", 6, { dew: 4 })).toThrow();
});
const nic = (a: string, c = 0, s = {}, asc = 6) =>
  preview("nicole", a, c, { atk: 1000, skillAge: 5, ...s }, asc);
it("caps Grace from cast ATK and checks shield and expiry", () => {
  const p = nic("skill", 3, { atk: 5000 });
  expect(fact(p, "Grace ATK")).toBe(720);
  expect(fact(p, "Against Pyro")).toBeCloseTo((2.7648 * 5000 + 1837.4) * 2.5);
  expect(nic("charged", 0, { snapshot: 4000 }).packets[0].base).toBeCloseTo(
    1330 * 1.1232,
  );
  expect(fact(nic("ally", 0, { skillAge: 20 }), "Grace ATK")).toBe(0);
});
it("excludes transferred ATK from Grace on cast while retaining hit ATK", () => {
  const p = nic("skill", 0, { atk: 3000, snapshot: 2000 });
  expect(fact(p, "Grace ATK")).toBeCloseTo(165);
  expect(p.packets[0].base).toBeCloseTo(3165 * 1.384);
});
it("distinguishes observation, instant and self Guidance", () => {
  expect(fact(nic("ally", 0, { active: 3 }), "Recipient ATK bonus")).toBe(
    382.5,
  );
  expect(fact(nic("ally", 0, { active: 2.99 }), "Guidance")).toBe(0);
  expect(fact(nic("ally", 0, { hex: 1 }), "Guidance")).toBe(1);
  expect(fact(nic("ally", 0, { hex: 1 }, 0), "Guidance")).toBe(0);
  expect(fact(nic("burst", 4, { elemental: 8, skillAge: 9 }), "Guidance")).toBe(
    0,
  );
});
it("resolves ally projections and Unity separately", () => {
  const p = nic("projection", 1, {
    owner: 2,
    allyAtk: 2000,
    burstAge: 10,
    used: 3,
    last: 3,
    unity: 6,
    hex: 1,
    rite: 1,
  });
  expect(p.packets[0].element).toBe("Hydro");
  expect(p.packets[0].base).toBeCloseTo(2382.5 * 0.99 + 3247.5);
  expect(p.packets[1].base).toBeCloseTo(2382.5 * 6 + 3247.5);
  for (const s of [{ used: 4 }, { last: 2.99 }, { burstAge: 20 }])
    expect(
      nic("projection", 1, { burstAge: 10, unity: 5, ...s }).packets,
    ).toHaveLength(0);
});
it("counts Pathfinder uses by target and skips procs", () => {
  const upgrade = { active: 3, fresh: 1, spent: 8, targets: 2 };
  expect(
    fact(nic("ally", 4, { ...upgrade, blessing: 16 }), "Blessing uses left"),
  ).toBe(5);
  expect(
    fact(nic("ally", 4, { ...upgrade, blessing: 15 }), "Blessing uses left"),
  ).toBe(0);
  const s = { blessing: 16, spent: 6, targets: 3 };
  expect(fact(nic("ally", 4, s), "Blessing uses left")).toBe(0);
  expect(fact(nic("projection", 4, s), "Blessing uses left")).toBe(2);
  expect(nic("burst", 4, s).packets[0].normal).toBeCloseTo(
    1405 * (3.168 + 0.7) * 0.45,
  );
  expect(fact(nic("ally", 4, { blessing: 20 }), "Blessing flat per use")).toBe(
    0,
  );
});
it("shares C6 Guidance beyond eight seconds for C5 projections", () => {
  const p = nic("projection", 6, {
    skillAge: 12,
    elemental: 10,
    owner: 3,
    burstAge: 1,
  });
  expect(p.packets[0].normal).toBeCloseTo((1905 * 1.26 * 1.075) / 1.6);
});
const pr = (a: string, c = 0, s = {}, asc = 6) =>
  preview(
    "prune",
    a,
    c,
    { atk: 2000, baseAtk: 1000, element: 2, burstAge: 1, ...s },
    asc,
  );
it("locks kick to a conversion and six seconds", () => {
  expect(pr("kick", 0, { skillAge: 5 }).packets[0].base).toBeCloseTo(4091.2);
  for (const s of [{ skillAge: 6 }, { skillAge: 1, element: 0 }])
    expect(pr("kick", 0, s).packets).toHaveLength(0);
});
it("gates A1, Stellar conversion, C1 and bounce", () => {
  expect(pr("bell", 0, {}, 0).packets).toHaveLength(1);
  const p = pr("bell", 4, { element: 3, stellar: 1, refund: 1.8, bounce: 1 });
  expect(p.swirl).toBeFalsy();
  expect(p.packets[1].base).toBeCloseTo(2150 * 1.5);
  expect(p.packets[2].base).toBeCloseTo(2200 * 0.8);
  expect(fact(p, "Energy restored")).toBe(2);
  expect(fact(pr("bell", 1, { refund: 1.79 }), "Energy restored")).toBe(0);
});
it("caps Hunt and resets on recast", () => {
  expect(pr("bell", 3, { hits: 6 }).packets[0].base).toBeCloseTo(0.8805 * 2400);
  expect(fact(pr("burst", 3, { hits: 6 }), "Hunt stacks after hit")).toBe(0);
  expect(
    fact(pr("bell", 2, { hits: 5 }), "Other members DMG bonus"),
  ).toBeCloseTo(10);
});
it("uses prior Rally snapshot and Hexerei reaction", () => {
  const p = pr("reaction", 6, { hex: 1, rally: 4, snapshot: 4500 });
  expect(fact(p, "Other members DMG bonus")).toBe(50);
  expect(fact(p, "Trigger Rite ATK gain")).toBe(30);
  expect(fact(p, "Prune and active Rally ally ATK gain")).toBe(350);
  expect(
    fact(pr("reaction", 6, { hex: 1, rally: 5 }), "Prune Rite ATK gain"),
  ).toBe(0);
});
it("extends Hunter and expires reaction gains", () => {
  expect(pr("bell", 6, { burstAge: 16 }).packets).toHaveLength(0);
  expect(
    pr("kick", 6, { burstAge: 15, skillAge: 3, witch: 4, six: 4 }).packets[0]
      .base,
  ).toBeCloseTo(3050 * 2.557);
  expect(
    pr("kick", 6, { burstAge: 15, skillAge: 3, witch: 5, six: 5 }).packets[0]
      .base,
  ).toBeCloseTo(2100 * 2.557);
});

it("expires individual seeds independently of the conversion window", () => {
  const seeds = {
    dance: 15,
    lifetime: 4,
    seed1: 4,
    seed2: 3.99,
    seed3: 1,
    first: 2,
  };
  const p = n("charged", 0, seeds);
  expect(fact(p, "Seed conversion remaining")).toBe(0);
  expect(fact(p, "Seeds absorbed")).toBe(2);
  expect(fact(p, "Seeds left")).toBe(0);
  expect(fact(p, "EM gain")).toBe(100);
  expect(
    fact(n("charged", 0, { ...seeds, dance: 5, seed2: 4 }), "EM gain"),
  ).toBe(0);
  expect(fact(n("n1", 0, seeds), "Seeds left")).toBe(2);
  expect(fact(n("charged", 2, { ...seeds, gleam: 0 }), "Seeds absorbed")).toBe(
    0,
  );
});
it("requires a measured seed lifetime and respects the shared core limit", () => {
  expect(() => n("charged", 0, { seed1: 0 })).toThrow(/lifetime/);
  expect(() => n("charged", 0, { seeds: 5, seed1: 0, lifetime: 1 })).toThrow(
    /five/,
  );
});
