import { it, expect } from "vitest";
import raw from "../data/generated/kits.json?raw";
import { resolveKit, type Kit } from "./talents";
const kits: Kit[] = JSON.parse(raw);
const hu = kits.find((k) => k.slug === "hutao")!;
const p = {
  ascension: 6,
  constellation: 0,
  trained: { combat1: 10, combat2: 10, combat3: 10 },
};
it("resolves the full archive and every constellation talent increase", () => {
  expect(kits.length).toBe(145);
  let boosts = 0;
  for (const kit of kits) {
    const x = resolveKit(kit, {
      ...p,
      trained: {},
      constellation: kit.slug === "aloy" ? 0 : kit.constellations.length,
    });
    for (const star of x.stars)
      if (star.boost) {
        expect(x.talent(star.boost).level).toBe(4);
        boosts++;
      }
    for (const t of x.talents)
      for (const r of t.rows) expect(r.value).not.toContain("{param");
  }
  expect(boosts).toBe(256);
});
it("selects normal, skill and burst ranks separately", () => {
  const x = resolveKit(hu, { ...p, constellation: 5 });
  expect(x.talent("combat1").rows[4].value).toBe("59.4%+62.8%");
  expect(x.talent("combat2").parameters.param2).toBe(0.07153);
  expect(x.talent("combat3").parameters.param1).toBe(5.64776);
  expect(x.talent("combat2").trained).toBe(10);
});
it("gates A1 and A4 and flags theoretical levels above ascension cap", () => {
  for (const ascension of [0, 1, 3, 4, 6]) {
    const x = resolveKit(hu, { ...p, ascension });
    expect(x.talent("passive1").unlocked).toBe(ascension >= 1);
    expect(x.talent("passive2").unlocked).toBe(ascension >= 4);
    expect(x.talent("combat1").aboveCap).toBe(ascension < 6);
  }
});
it("caps extra talent levels and rejects invalid ranks", () => {
  expect(
    resolveKit(hu, { ...p, constellation: 3, extra: { combat2: 4 } }).talent(
      "combat2",
    ).level,
  ).toBe(15);
  for (const patch of [
    { ascension: 7 },
    { constellation: 1.5 },
    { constellation: 7 },
    { trained: { combat1: 0 } },
    { trained: { combat3: 11 } },
    { trained: { wrong: 2 } },
  ])
    expect(() => resolveKit(hu, { ...p, ...patch })).toThrow();
});
it("gates kit-defined buffs without discarding hit conditions", () => {
  const event = {
    actor: "hutao",
    active: "hutao",
    kind: "skill",
    element: "Pyro",
    time: 0,
    hp: 0.4,
  };
  for (const rank of [0, 1]) {
    const kit = resolveKit(hu, { ...p, constellation: rank });
    const b = kit.buff(1, {
      id: "example",
      target: "self",
      when: (c) => c.hp < 0.5,
      effect: () => ({ stats: { em: 100 } }),
    });
    expect(b.owner).toBe("hutao");
    expect(b.when!(event)).toBe(rank === 1);
    expect(b.when!({ ...event, hp: 0.6 })).toBe(false);
    expect(() => kit.buff(7, b)).toThrow();
  }
});
