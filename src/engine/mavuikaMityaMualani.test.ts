import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
import { characterCombatAdapter } from "./characterCombat";
const m = (a: string, c = 0, s = {}, asc = 6) =>
  preview("mavuika", a, c, { atk: 1000, baseAtk: 500, ...s }, asc);
it("distinguishes split physical attacks from Flamestrider", () => {
  expect(m("n3").packets).toHaveLength(3);
  expect(m("n5").packets).toHaveLength(0);
  expect(m("n5", 0, { form: 2 }).packets[0].base).toBeCloseTo(910.035);
  expect(fact(m("switch", 0, { form: 1 }), "Form")).toBe("Flamestrider");
  expect(fact(m("hold", 1), "Nightsoul")).toBe(120);
  expect(fact(m("transfer", 1, { transferAge: 8 }), "Nightsoul")).toBe(60);
});
it("checks Spirit costs, consumption, and normal ICD", () => {
  expect(m("burst", 6, { spirit: 99.9 }).packets).toHaveLength(0);
  expect(m("burst").packets[0].normal).toBeCloseTo(6048 * 1.2 * 0.45);
  expect(fact(m("normal", 1, { last: 0.1 }), "Fighting Spirit")).toBe(101.875);
  expect(fact(m("normal", 1, { last: 0.099 }), "Fighting Spirit")).toBe(100);
  expect(fact(m("spend", 1, { spent: 100 }), "Fighting Spirit")).toBe(200);
  expect(
    fact(
      m("spend", 0, { spent: 5, own: 1, points: 10, burstAge: 6 }),
      "Nightsoul",
    ),
  ).toBe(10);
});
it("adds base ATK before buffs and cancels Crucible after swapping", () => {
  const s = { form: 2, atkBonus: 50, night: 9, gain: 7, burstAge: 6 };
  expect(m("cycle", 2, s).packets[0].base).toBeCloseTo(
    (1000 + 300 + 700 * 0.7) * (0.989 + 0.516 + 0.9),
  );
  expect(m("cycle", 2, { ...s, swap: 1 }).packets[0].base).toBeCloseTo(
    1790 * 1.889,
  );
  expect(m("burst", 4, { spirit: 200 }).packets[0].base).toBeCloseTo(
    1200 * (5.56 + 4 + 1.2),
  );
});
it("checks Kiongozi decay and active recipient", () => {
  const s = { form: 1, burstAge: 10, used: 200 };
  expect(m("ring", 0, s).packets[0].totalBonus).toBeCloseTo(0.2);
  expect(m("ring", 4, s).packets[0].totalBonus).toBeCloseTo(0.5);
  for (const other of [{ away: 1 }, { burstAge: 20 }])
    expect(m("ring", 4, { ...s, ...other }).packets[0].totalBonus).toBe(0);
  expect(m("ring", 4, s, 3).packets[0].totalBonus).toBe(0);
});
it("separates crash and Scorching Ring intervals", () => {
  expect(
    m("ring", 6, { form: 1, ringAge: 2 }).packets.map((p) => p.base),
  ).toEqual([1920, 2400]);
  expect(m("ring", 6, { form: 1, ringAge: 1.99 }).packets).toHaveLength(0);
  expect(
    m("scorch", 6, { form: 2, scorchAge: 3 }).packets[0].normal,
  ).toBeCloseTo((6000 * 0.9) / 1.8);
  expect(m("scorch", 6, { form: 2, scorchAge: 2.99 }).packets).toHaveLength(0);
  expect(
    fact(m("restore", 6, { form: 2, points: 5, restoreAge: 15 }), "Nightsoul"),
  ).toBe(85);
});
const t = (a: string, c = 0, s = {}, asc = 6) =>
  preview(
    "mitya",
    a,
    c,
    { atk: 1000, em: 200, core: 1, created: 1, beacons: 2, ...s },
    asc,
  );
it("checks Core switching, expiry and Steady scaling", () => {
  expect(t("tap").packets[0].base).toBeCloseTo(907.2);
  expect(t("pulse", 6).packets[0].base).toBeCloseTo(1035);
  expect(t("pulse", 6, { core: 25 }).packets).toHaveLength(0);
  expect(
    fact(t("switch", 0, { core: 5, change: 1.5 }), "Core after action"),
  ).toBe("Overloaded");
  for (const s of [{ core: 6 }, { change: 1.49 }])
    expect(fact(t("switch", 0, s), "Core after action")).toBe("Steady");
});
it("uses prior EM for Burst and full capacity for overflow", () => {
  const p = t("burst");
  expect(p.packets[0].base).toBeCloseTo(3336 + 260 * 6.672);
  expect(p.packets[1].base).toBeCloseTo(0.8 * 320 * (1 + 0.00028 * 320));
  expect(fact(p, "Beacons")).toBe(4);
  expect(t("end", 0, { core: 25 }).packets[0].scaled).toBeCloseTo(260 * 1.84);
});
it("separates charged, Stellar and fifth consumption, including C6 roll", () => {
  const p = t("charged", 6, {
    over: 1,
    spent: 4,
    field: 1,
    applications: 12,
    roll: 1,
    energy: 8,
  });
  expect(p.packets[0].base).toBeCloseTo(2100);
  expect(p.packets[1].normal).toBeCloseTo(
    434 * 2.8 * 2 * (1 + 0.00028 * 434) * (1 + (6 * 434) / 2434) * 1.05 * 1.2,
  );
  expect(p.packets[2].scaled).toBeCloseTo(434 * 3);
  expect(fact(p, "Beacons")).toBe(2);
  expect(fact(p, "Energy restored")).toBe(10);
  expect(fact(p, "C4 progress")).toBe(0);
  expect(t("channel", 6, { over: 1, created: 10 }).packets).toHaveLength(0);
});
it("checks generation, Beacon refresh, and ascension gates", () => {
  expect(
    fact(
      t("tick", 1, { extended: 1, reaction: 6, last: 1.5, energy: 7.99 }),
      "Energy restored",
    ),
  ).toBe(0);
  expect(
    fact(t("tick", 1, { extended: 1, reaction: 6, last: 1.5 }), "Beacons"),
  ).toBe(3);
  expect(
    fact(t("tick", 1, { extended: 1, reaction: 6, last: 1.5 }, 0), "Beacons"),
  ).toBe(2);
  expect(fact(t("tick", 1, { reaction: 3, last: 1.49 }), "Beacons")).toBe(2);
  expect(fact(t("hold", 1, { created: 6 }, 3), "Beacons")).toBe(1);
  expect(t("n1", 1, { second: 14, third: 15 }).packets[0].rate).toBeCloseTo(
    0.15,
  );
});
it("restricts active bonuses to the intended recipient", () => {
  const p = t("pulse", 2, { away: 1 }).packets[0];
  expect(p.critical).toBeCloseTo(720 * 0.45 * 1.5);
  expect(
    fact(t("reaction", 2, { over: 1, away: 1 }), "Stellar base bonus"),
  ).toBeCloseTo(5.6);
  expect(
    fact(t("reaction", 2, { over: 1, em: 300 }), "Stellar base bonus"),
  ).toBeCloseTo(14);
});
const u = (a: string, c = 0, s = {}, asc = 6) =>
  preview("mualani", a, c, { hp: 10000, points: 10, ...s }, asc);
it("checks same-target marks and bite cooldown", () => {
  expect(fact(u("contact", 0, { contactAge: 0.7 }), "Momentum")).toBe(1);
  expect(fact(u("contact", 0, { contactAge: 0.69 }), "Momentum")).toBe(0);
  expect(u("bite", 0, { biteAge: 1.79 }).packets).toHaveLength(0);
  expect(
    u("bite", 0, { biteAge: 1.8, momentum: 2 }).packets[0].base,
  ).toBeCloseTo(1736);
  expect(u("bite", 0, { points: 0 }).packets).toHaveLength(0);
});
it("shares C1 and target falloff with at most five missiles", () => {
  const s = { others: 7, momentum: 3 };
  const p = u("bite", 1, s);
  expect(p.packets).toHaveLength(6);
  for (const hit of p.packets) expect(hit.base).toBeCloseTo(10940 * 0.72);
  expect(fact(p, "Momentum")).toBe(0);
  expect(
    u("bite", 1, { ...s, prior: 1, marked: 0 }).packets[0].base,
  ).toBeCloseTo(4340);
  expect(
    u("bite", 6, { ...s, prior: 1, others: 1 }).packets[1].base,
  ).toBeCloseTo((5425 + 6600) * 0.86);
});
it("requires generated Puffers and separates delayed points", () => {
  expect(fact(u("skill", 2, { points: 0 }), "Momentum")).toBe(2);
  const p = u("pickup", 4, { picked: 1, prior: 2, points: 50 });
  expect(fact(p, "Nightsoul")).toBe(60);
  expect(fact(p, "Extra points over 2s")).toBe(12);
  expect(fact(p, "Energy restored")).toBe(8);
  expect(fact(u("pickup", 4, { prior: 2 }, 0), "Energy restored")).toBe(0);
  expect(
    fact(u("bite", 4, { prior: 2, momentum: 3 }), "Puffer generated"),
  ).toBe(0);
});
it("expires and consumes Exploits on Burst", () => {
  const p = u("burst", 4, { one: 1, two: 19, three: 20 });
  expect(p.packets[0].normal).toBeCloseTo(8843.92 * 1.75 * 0.45);
  expect(fact(p, "Exploits")).toBe(0);
  expect(u("burst", 6, { one: 1 }, 3).packets[0].base).toBeCloseTo(7304.9);
});
it("runs every C6 action and rejects invalid resource inputs", () => {
  for (const slug of ["linnea", "lohen", "mavuika", "mitya", "mualani"])
    for (const a of Object.keys(characterCombatAdapter(slug)!.actions))
      preview(slug, a, 6);
  for (const [slug, inputs] of Object.entries({
    linnea: { catalog: 19 },
    lohen: { joy: 101 },
    mavuika: { spirit: 201 },
    mitya: { beacons: 2.5 },
    mualani: { momentum: 4 },
  }))
    expect(() => preview(slug, "burst", 6, inputs)).toThrow();
});
it("reduces both the bite and missiles by the connected target count", () => {
  for (const [others, base] of [4340, 3732.4, 3124.8, 3124.8].entries()) {
    const v = u("bite", 0, { momentum: 3, others });
    expect(v.packets).toHaveLength(others + 1);
    for (const hit of v.packets) expect(hit.base).toBeCloseTo(base);
    expect(fact(v, "Puffer generated")).toBe(1);
  }
});

it("processes only new observed C2 points and settles the balance at 2s", () => {
  const ride = {
    prior: 2,
    picked: 2,
    secondPickup: 1.99,
    credited: 3,
    released: 8,
  };
  const p = u("contact", 2, ride);
  expect(fact(p, "Nightsoul")).toBe(15);
  expect(fact(p, "C2 points pending")).toBe(4);
  expect(fact(u("contact", 2, { ...ride, credited: 8 }), "Nightsoul")).toBe(10);
  expect(fact(u("contact", 2, { ...ride, secondPickup: 2 }), "Nightsoul")).toBe(
    19,
  );
  expect(() => u("contact", 2, { ...ride, credited: 9 })).toThrow(/decrease/);
});
it("tracks the second Puffer separately from immediate recovery and discards overflow", () => {
  const ride = { prior: 2, picked: 2, secondPickup: 2, points: 59 };
  const pickup = u("pickup", 2, { prior: 2, picked: 1 });
  expect(fact(pickup, "Nightsoul")).toBe(30);
  expect(fact(pickup, "C2 points pending")).toBe(12);
  expect(fact(u("contact", 2, ride), "Nightsoul")).toBe(60);
  expect(fact(u("contact", 2, ride), "C2 points processed this step")).toBe(12);
  for (const p of [
    u("end", 2, ride),
    u("skill", 2, ride),
    u("contact", 1, ride),
    u("contact", 2, ride, 0),
    u("contact", 2, { ...ride, points: 0 }),
  ])
    expect(fact(p, "C2 points processed this step")).toBe(0);
});
