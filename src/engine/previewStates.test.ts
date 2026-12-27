import { expect, it } from "vitest";
import { preview, fact } from "./combatPreviewFixture";

it.each([0, 1])(
  "distinguishes Aegis redeployment from restoration (intact %i)",
  (intact) => {
    const dew = (lastRestore: number, c = 4) =>
      preview("travelerhydro", "dew", c, {
        hp: 20000,
        lastRestore,
        intact,
        lastDrop: 1,
      });
    expect(fact(dew(1.999), "New Aegis")).toBeUndefined();
    expect(fact(dew(1.999), "Droplet created")).toBe(1);
    expect(fact(dew(2), "Aegis after Dewdrop")).toBe(
      intact ? "Restored" : "Redeployed",
    );
    expect(fact(dew(2), "New Aegis")).toBe(2000);
    expect(fact(dew(2), "Against Hydro")).toBe(5000);
    expect(fact(dew(2, 3), "Aegis after Dewdrop")).toBeUndefined();
    for (const a of ["start", "tap"])
      expect(
        fact(
          preview("travelerhydro", a, 4, { hp: 20000, intact, lastRestore: 1 }),
          "New Aegis",
        ),
      ).toBe(2000);
  },
);
it("distinguishes a qualifying refresh from carryover and expiry", () => {
  const remaining = (lastHeal: number, highest = 79, c = 6) =>
    fact(
      preview("sangonomiyakokomi", "n1", c, { burstAge: 1, lastHeal, highest }),
      "C6 duration after healing",
    );
  expect(remaining(-1)).toBe(0);
  expect(remaining(3)).toBe(1);
  expect(remaining(4)).toBe(0);
  expect(remaining(4, 80)).toBe(4);
  expect(remaining(3, 80, 5)).toBe(0);
});
it.each([0, 1, 2])("uses %i contacts per piercing projectile", (targets) => {
  for (const shadow of [false, true]) {
    const shot = (c: number) =>
      preview("sethos", shadow ? "shadow" : "n2", c, {
        targets,
        burstAge: shadow ? -1 : 1,
      });
    expect(shot(4).packets).toHaveLength(!targets ? 0 : shadow ? 1 : 2);
    expect(fact(shot(4), "Party EM after action")).toBe(targets === 2 ? 80 : 0);
    expect(fact(shot(3), "Party EM after action")).toBe(0);
  }
  expect(preview("sethos", "n2", 4, { targets }).packets).toHaveLength(2);
});
it("shows only live C2 recipients once per element", () => {
  const mix = (samples: number, third = 3, c = 2) =>
    preview("xilonen", "n1", c, {
      first: 1,
      second: 2,
      third,
      samples,
    }).facts.filter((f) => f.label.startsWith("C2 "));
  expect(mix(14.999)).toEqual(
    [
      "Pyro characters · ATK",
      "Hydro characters · Max HP",
      "Cryo characters · CRIT DMG",
    ].map((name, i) => ({
      label: "C2 " + name + " bonus before action",
      value: [45, 45, 60][i],
      unit: "%",
    })),
  );
  expect(mix(15)).toEqual([]);
  expect(mix(1, 1)).toEqual(mix(1).slice(0, 2));
  expect(mix(1, 3, 1)).toEqual([]);
});
it("uses the active character for underwater rescue", () => {
  const rescue = (activePercent: number, lastRescue: number, underwater = 1) =>
    preview(
      "sigewinne",
      "rescue",
      0,
      { hp: 50000, activeMax: 24000, activePercent, lastRescue, underwater },
      0,
    );
  const r = rescue(49.99, 20);
  expect(fact(r, "Active character base healing")).toBe(12000);
  expect(fact(r, "Healing duration")).toBe(2.5);
  expect(
    fact(r, "Active character all Elemental and Physical RES change"),
  ).toBe(-10);
  expect(fact(r, "New RES penalty duration")).toBe(10);
  expect(fact(r, "Rescue cooldown remaining")).toBe(20);
  for (const miss of [
    rescue(50, 20),
    rescue(49.99, 19.999),
    rescue(49.99, 20, 0),
  ])
    expect(fact(miss, "Rescue triggered")).toBe(0);
  expect(() => rescue(101, 20)).toThrow();
});
it.each([
  [0, 2],
  [1, 5],
])("limits C%i imprisonment to large contacts", (c, last) => {
  const trapped = (index: number, weakEnemy = 1, enemy = 1) =>
    fact(
      preview("sigewinne", "bounce", c, { tier: 2, index, weakEnemy, enemy }),
      "Target imprisoned until next bounce",
    );
  expect(trapped(last)).toBe(1);
  expect(trapped(last + 1)).toBe(0);
  expect(trapped(last, 0)).toBe(0);
  expect(trapped(last, 1, 0)).toBe(0);
});
it("uses C1 seals during Yanfei release only", () => {
  for (const c of [0, 1])
    for (const seals of [0, 3]) {
      const r = preview("yanfei", "charged", c, { seals });
      expect(fact(r, "Interruption resistance seals during release")).toBe(
        c * seals,
      );
      expect(fact(r, "Seals after action")).toBe(0);
    }
});
const status = "Interruption resistance after action";
it.each([
  ["sangonomiyakokomi", "burstAge", 10, "burst"],
  ["razor", "burstAge", 15, "burst"],
  ["vesna", "mode", 15, "skill"],
  ["wriothesley", "age", 10, "skill"],
] as const)("checks %s interruption window", (slug, key, end, start) => {
  expect(fact(preview(slug, start, 0), status)).toBe(1);
  const check = (age: number) =>
    fact(preview(slug, "n1", 0, { [key]: age }), status);
  expect(check(end - 0.001)).toBe(1);
  expect(check(end)).toBe(0);
});
it("clears states on early exits", () => {
  expect(fact(preview("razor", "swap", 0, { burstAge: 1 }), status)).toBe(0);
  expect(
    fact(
      preview("vesna", "sword", 0, { mode: 1, uses: 4, quarters: 4 }),
      status,
    ),
  ).toBe(0);
  expect(
    fact(preview("wriothesley", "overflow", 0, { off: 1, age: 1 }), status),
  ).toBe(0);
});
it("separates Onrush, Follow-Up and Apex resistance", () => {
  const v = (s = {}, c = 0) => preview("varesa", "n1", c, s);
  const apex = "Apex interruption resistance before action",
    rush = "Onrush interruption resistance during movement",
    follow = "Follow-Up interruption resistance before action";
  expect(fact(v({ onrush: 1, points: 5 }), rush)).toBe(1);
  expect(fact(v(), rush)).toBe(0);
  expect(fact(v({ apex: 1 }), apex)).toBe("Increased");
  expect(fact(v({ apex: 1 }, 2), apex)).toBe("Further increased");
  expect(fact(v(), apex)).toBe("Inactive");
  expect(fact(v({ rush: 4.999 }), follow)).toBe(1);
  expect(fact(v({ rush: 5 }), follow)).toBe(0);
  expect(fact(v({ rush: 1, follow: 1 }), follow)).toBe(0);
});
