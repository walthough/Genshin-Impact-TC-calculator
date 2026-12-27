import { expect, it } from "vitest";
import { fact, preview } from "./combatPreviewFixture";

const qiqi = { atk: 1000, baseAtk: 500, herald: 1, revelation: 1 };
const mizuki = { atk: 1000, age: 1, revelation: 1, pending: 1, em: 400, element: 1 };

for (const age of [-1, 7.999, 8, 11.999, 12]) {
  for (const songEntry of [0, 1]) {
    it(`resolves Swirl Radiance at ${age}s with Song entry ${songEntry}`, () => {
      const active =
        age === 7.999 || (songEntry && (age === 8 || age === 11.999));
      const state = { songEntry, swirlAge: age };
      const traveler = preview("travelercryo", "burst", 0, {
        ...state,
        atk: 3000,
      });
      expect(traveler.packets).toHaveLength(3);
      for (const hit of traveler.packets)
        expect(hit.normal).toBeCloseTo(
          1653.93 * (active ? 1.07 * (1 + 960 / 2160) * 0.9 : 0.45),
        );

      const tick = preview("yumemizukimizuki", "tick", 6, {
        ...mizuki,
        songEntry,
        radiance: age,
      });
      expect(tick.packets).toHaveLength(active ? 2 : 1);
      expect(tick.packets[0].base).toBeCloseTo(561.4 + 4400);
      if (active) {
        expect(tick.packets[1].rate).toBeCloseTo(0.15);
        expect(tick.packets[1].normal).toBeCloseTo(
          4400 * (1 + 2640 / 2440 + 0.108) * 1.05,
        );
      }

      const frost = preview("qiqi", "coord", 2, {
        ...qiqi,
        songEntry,
        swirl: age,
      });
      expect(frost.packets[0].base).toBeCloseTo(0.24 * (active ? 1250 : 1000));
      expect(fact(frost, "Energy restored")).toBe(active ? 6 : 0);
      expect(fact(frost, "Party reaction bonus")).toBe(
        active ? "Cryo Swirl and Stellar Swirl +50%" : "None",
      );

      for (const slug of ["vesna", "sandrone", "odette"]) {
        const damage = (swirlAge: number) =>
          preview(slug, slug === "odette" ? "join" : "burst", 4, {
            atk: 1500,
            songEntry,
            swirlAge,
          }).packets.map((hit) => hit.normal);
        expect(damage(0)).not.toEqual(damage(-1));
        expect(damage(age)).toEqual(damage(active ? 0 : -1));
      }
    });
  }
}

it("keeps Field priority over an extended Swirl window", () => {
  const state = { songEntry: 1, field: 1 };
  const burst = preview("travelercryo", "burst", 0, {
    ...state,
    atk: 1000,
    swirlAge: 9,
    applications: 2,
  });
  expect(burst.packets[0].normal).toBeCloseTo(
    367.54 * 1.5 * 1.035 * (1 + 480 / 2080) * 0.9,
  );
  const frost = preview("qiqi", "coord", 2, { ...qiqi, ...state, swirl: 9 });
  expect(fact(frost, "Party reaction bonus")).toBe(
    "Superconduct and Stellar-Conduct +50%",
  );
  expect(frost.packets[0].base).toBeCloseTo(300);
});

it("requires Revelation, an eligible tick and valid entry input", () => {
  const state = { songEntry: 1, revelation: 0 };
  const frost = preview("qiqi", "orbit", 2, { ...qiqi, ...state, swirl: 9 });
  expect(fact(frost, "Energy restored")).toBe(0);
  expect(fact(frost, "Party reaction bonus")).toBe("None");
  for (const overrides of [state, { pending: 0 }])
    expect(
      preview("yumemizukimizuki", "tick", 6, {
        ...mizuki,
        songEntry: 1,
        radiance: 9,
        ...overrides,
      }).packets,
    ).toHaveLength(1);
  expect(() =>
    preview("travelercryo", "burst", 0, { songEntry: 0.5 }),
  ).toThrow();
});
