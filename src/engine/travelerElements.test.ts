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

const electro = "travelerelectro",
  hydro = "travelerhydro",
  pyro = "travelerpyro",
  cryo = "travelercryo";
const slugs = [electro, hydro, pyro, cryo];
const s = { atk: 1000, baseAtk: 500, hp: 20000 };
it("counts amulets across blades, then checks each pickup separately", () => {
  expect(fact(preview(electro, "skill", 0), "New Amulets")).toBe(2);
  expect(
    fact(preview(electro, "skill", 1, { hits: 1, others: 3 }), "New Amulets"),
  ).toBe(3);
  const input = { amuletAge: 14, energy: 34.99, er: 180 };
  const r = preview(electro, "pickup", 5, input);
  expect(fact(r, "Energy restored")).toBe(7);
  expect(fact(r, "Collector ER bonus")).toBeCloseTo(38);
  expect(fact(r, "Skill cooldown reduction")).toBe(1.5);
  expect(
    fact(
      preview(electro, "pickup", 5, { ...input, energy: 35 }),
      "Energy restored",
    ),
  ).toBe(3.5);
  expect(
    fact(
      preview(electro, "pickup", 5, { ...input, amuletAge: 15 }),
      "Energy restored",
    ),
  ).toBe(0);
  expect(
    fact(
      preview(electro, "pickup", 5, { ...input, ally: 0 }),
      "Skill cooldown reduction",
    ),
  ).toBe(0);
});
it("checks third thunder, previous shred and interval", () => {
  const input = { ...s, burstAge: 11, last: 0.5, previous: 2, shredAge: 7 };
  const r = preview(electro, "thunder", 6, input);
  expect(r.packets[0].base).toBeCloseTo(820);
  expect(r.packets[0].effectiveResistance).toBeCloseTo(-0.05);
  expect(fact(r, "Active character Energy")).toBe(1.9);
  for (const changes of [{ last: 0.49 }, { burstAge: 12 }])
    expect(
      preview(electro, "thunder", 6, { ...input, ...changes }).packets,
    ).toHaveLength(0);
  expect(
    preview(electro, "thunder", 6, { ...input, previous: 3, shredAge: 8 })
      .packets[0].effectiveResistance,
  ).toBe(0.1);
});
it("checks Suffusion strictly above half HP and caps release bonus", () => {
  expect(preview(hydro, "dew", 0, s).packets[0].base).toBe(456);
  expect(
    preview(hydro, "dew", 0, { ...s, hpPercent: 50 }).packets[0].base,
  ).toBe(328);
  expect(fact(preview(hydro, "cost", 0, s), "Suffusion cost")).toBe(800);
  const r = preview(hydro, "release", 0, {
    ...s,
    hp: 60000,
    spent: 12000,
    lastThorn: 9,
  });
  expect(r.packets[0].base).toBeCloseTo(6892.8);
  expect(r.packets[1].base).toBe(328);
  expect(
    preview(hydro, "tap", 0, { ...s, spent: 400, lastThorn: 8 }).packets,
  ).toHaveLength(1);
});
it("keeps Aegis and Droplet intervals independent", () => {
  const r = preview(hydro, "dew", 4, { ...s, lastDrop: 1, lastRestore: 1 });
  expect(fact(r, "Droplet created")).toBe(1);
  expect(fact(r, "New Aegis")).toBeUndefined();
  const capped = preview(hydro, "dew", 4, {
    ...s,
    lastRestore: 2,
    generated: 4,
  });
  expect(fact(capped, "Droplet created")).toBe(0);
  expect(fact(capped, "Against Hydro")).toBe(5000);
  const pickup = preview(hydro, "pickup", 6, { ...s, allyHp: 10000 });
  expect(fact(pickup, "Traveler healing")).toBeCloseTo(1400);
  expect(fact(pickup, "Ally healing")).toBe(600);
  expect(fact(pickup, "Energy restored")).toBe(2);
  expect(fact(preview(hydro, "burst", 2), "Bubble duration")).toBe(7);
});
it("checks Threshold interval, points and active recipient", () => {
  const input = { ...s, skillAge: 11, points: 21, last: 3, off: 1 };
  const r = preview(pyro, "scorching", 3, input);
  expect(r.packets[0].base).toBe(1018);
  expect(r.packets[0].totalBonus).toBe(0);
  expect(fact(r, "Enlarged area after hit")).toBe("Yes");
  expect(
    fact(
      preview(pyro, "blazing", 3, { ...input, points: 20 }),
      "Enlarged area after hit",
    ),
  ).toBe("No");
  for (const changes of [{ last: 2.99 }, { points: 0 }, { skillAge: 12 }])
    expect(
      preview(pyro, "scorching", 3, { ...input, ...changes }).packets,
    ).toHaveLength(0);
});
it("caps point gains and gates A4 separately", () => {
  const input = { skillAge: 4, points: 75, lastEnergy: 12 };
  const r = preview(pyro, "reaction", 2, input);
  expect(fact(r, "Nightsoul points after event")).toBe(80);
  expect(fact(r, "Energy restored")).toBe(5);
  expect(
    fact(
      preview(pyro, "reaction", 2, { ...input, restored: 2 }),
      "Nightsoul points after event",
    ),
  ).toBe(75);
  expect(fact(preview(pyro, "night", 0), "Energy restored")).toBe(4);
  expect(
    fact(
      preview(pyro, "restore", 0, { ...input, points: 21, burstAge: 4 }),
      "Nightsoul points after event",
    ),
  ).toBe(28);
});
it("limits Pyro C6 CRIT DMG to converted attacks", () => {
  const input = { ...s, skillAge: 4, points: 1, burstAge: 8 };
  const hit = preview(pyro, "n1", 6, input).packets[0];
  expect(hit.element).toBe("Pyro");
  expect(hit.totalBonus).toBeCloseTo(0.35);
  expect(hit.critical).toBeCloseTo(hit.normal * 1.9);
  expect(preview(pyro, "hold", 6, input).packets[0].totalBonus).toBeCloseTo(
    0.35,
  );
  expect(
    preview(pyro, "n1", 6, { ...input, points: 0 }).packets[0].element,
  ).toBe("Physical");
});
it("prioritizes Conduct, consumes stacks and bypasses conventional DEF and bonus", () => {
  const r = preview(cryo, "burst", 1, {
    ...s,
    glow: 8,
    field: 1,
    applications: 2,
    swirlAge: 1,
    bonus: 100,
    energyAge: 0.5,
  });
  expect(r.packets).toHaveLength(5);
  expect(r.packets[0].normal).toBeCloseTo(
    (367.54 + 8 * 18.377) * 1.5 * 1.035 * (1 + 480 / 2080) * 0.9,
  );
  expect(fact(r, "C1 Energy restored")).toBe(5);
  expect(fact(r, "Frostglow after action")).toBe(0);
});
it("checks Swirl and Frostglow expiry and both ATK caps", () => {
  const input = { atk: 3000, glow: 8, out: 30, swirlAge: 7.99 };
  const r = preview(cryo, "burst", 0, input);
  expect(r.packets).toHaveLength(3);
  expect(r.packets[0].normal).toBeCloseTo(
    1653.93 * 1.07 * (1 + 960 / 2160) * 0.9,
  );
  expect(fact(r, "Traveler EM gain from ATK")).toBe(160);
  expect(
    preview(cryo, "burst", 0, { ...input, swirlAge: 8 }).packets[0].normal,
  ).toBeCloseTo(1653.93 * 0.45);
});
it("checks Star extension, C2 and C6 ally effects", () => {
  const input = {
    ...s,
    starAge: 14,
    field: 1,
    last: 0.2,
    glow: 7,
    consumed: 8,
    burstAge: 14,
  };
  const r = preview(cryo, "coordinated", 6, input);
  expect(fact(r, "Frostglow after action")).toBe(8);
  expect(fact(r, "Active character EM gain")).toBe(60);
  expect(fact(r, "Other party members’ Stellar DMG bonus")).toBe(40);
  for (const changes of [{ last: 0.19 }, { starAge: 15 }])
    expect(
      preview(cryo, "coordinated", 6, { ...input, ...changes }).packets,
    ).toHaveLength(0);
  expect(preview(cryo, "n1", 6, input).packets[0].base).toBeCloseTo(1244.62);
  expect(
    fact(
      preview(cryo, "n1", 6, { ...input, enhanced: 1, crystalAge: 4 }),
      "Active character EM gain",
    ),
  ).toBe(120);
});
it("uses the distinct enhanced attacks and excludes A1 on Freezing Ice", () => {
  const input = { ...s, upgrade: 1, blades: 3, resPyro: 0, resHydro: 0 };
  expect(preview(electro, "charged", 0, input).packets[2].base).toBe(2000);
  expect(
    preview(hydro, "charged", 0, { ...input, hpPercent: 50 }).packets[0].base,
  ).toBe(3059);
  expect(
    fact(preview(hydro, "charged", 0, { ...input, hpPercent: 49 }), "Healing"),
  ).toBe(5000);
  expect(
    preview(pyro, "charged", 0, { ...input, blades: 2 }).packets[0].base,
  ).toBe(2559);
  expect(
    preview(cryo, "charged", 0, { ...input, field: 1, starAge: 2 }).packets[0]
      .base,
  ).toBeCloseTo(1959 * 1.035);
});
it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
