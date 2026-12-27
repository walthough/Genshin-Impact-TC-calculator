import { it, expect } from "vitest";
import { preview, fact } from "./combatPreviewFixture";
import { defaults, evaluate } from "../data/build";

it("includes fractional party points in Rescue before checking its caps", () => {
  const rescue = (others: number, c = 2) =>
    fact(
      preview("ifa", "swirl", c, { points: 57, others }),
      "Rescue Essentials",
    );
  expect(rescue(3)).toBe(60);
  expect(rescue(3.5)).toBe(62.5);
  expect(rescue(31.5)).toBe(200);
  expect(rescue(93.5, 0)).toBe(150);
  expect(() => rescue(-0.1)).toThrow(RangeError);
});

it("retains unpaid C2 recovery only on a continuing ride", () => {
  for (const fuel of [0, 1])
    for (const released of [0, 1]) {
      const state = {
        points: 1,
        prior: 2,
        picked: 2,
        secondPickup: 1,
        released,
        fuel,
      };
      const first = preview("mualani", "move", 2, {
        ...state,
        travel: 1 + released,
      });
      const points = fact(first, "Nightsoul");
      expect(points).toBe(0);
      expect(fact(first, "C2 points processed this step")).toBe(released);
      expect(fact(first, "C2 points pending")).toBe(fuel ? 12 - released : 0);
      const next = preview("mualani", "move", 2, {
        ...state,
        points,
        secondPickup: 2,
        credited: released,
      });
      expect(fact(next, "C2 points processed this step")).toBe(
        fuel ? 12 - released : 0,
      );
      expect(fact(next, "C2 points pending")).toBe(0);
      expect(
        fact(preview("mualani", "end", 2, state), "C2 points pending"),
      ).toBe(0);
    }
});

it("checks pre-hit charges before applying the current Varka reduction", () => {
  const after = (spent: number, c = 0, saved = 0) =>
    fact(
      preview("varka", "n1", c, { ally1: 1, mode: 10.5, spent, saved }),
      "Charges after",
    );
  expect(() => after(1)).toThrow(/Charges spent/);
  expect(after(0)).toBe(1);
  expect(after(1, 1)).toBe(1);
  expect(after(1, 0, 0.5)).toBe(0);
});

it("distinguishes idle reserves from a maintained Twirly", () => {
  const k = (a: string, s = {}) => preview("kachina", a, 0, { fuel: 1, ...s });
  expect(fact(k("skill", { hold: 1 }), "Nightsoul points remaining")).toBe(60);
  expect(fact(k("burst"), "Twirly recalled")).toBe(0);
  expect(() => k("auto")).toThrow(/Twirly/);
  const first = k("auto", { points: 10 });
  const maintained = fact(first, "Maintained by Phlogiston after event");
  expect(maintained).toBe(1);
  expect(k("auto", { maintained }).packets).toHaveLength(1);
  expect(fact(k("burst", { maintained }), "Twirly recalled")).toBe(1);
  expect(() => k("skill", { maintained })).toThrow(/mount/);
  expect(() => k("auto", { maintained, fuel: 0 })).toThrow(/Maintained/);
});

it("carries fractional Flamestrider balances through Leave", () => {
  const spend = (spent: number, fuel = 0) =>
    preview("mavuika", "spend", 2, { form: 2, own: 1, points: 5, spent, fuel });
  const first = spend(4.5);
  const points = fact(first, "Nightsoul");
  expect(points).toBe(0.5);
  expect(fact(first, "Form")).toBe("Flamestrider");
  expect(
    fact(preview("mavuika", "leave", 2, { form: 2, points }), "Form"),
  ).toBe("Ring");
  expect(fact(spend(5), "Form")).toBe("Inactive");
  expect(fact(spend(5, 1), "Form")).toBe("Flamestrider");
});

it("tolerates subtraction noise at Hu Tao’s natural end only", () => {
  const end = (skillEndAge: number, skillAge = 9.3) =>
    evaluate({ ...defaults, skill: 10, skillAge, skillEndAge }).character;
  expect(end(0.3).allyBuffs).toHaveLength(1);
  expect(() => end(0.299)).toThrow(RangeError);
  expect(() => end(-1e-12, 8)).toThrow(RangeError);
  expect(() => end(Infinity)).toThrow(RangeError);
  expect(end(8, 17).allyBuffs).toHaveLength(0);
});

it("uses Mavuika’s party cooldown for both eligible swaps", () => {
  for (const mavuikaParty of [0, 1])
    for (const age of [7.999, 8, 9.999, 10]) {
      const ready = age >= (mavuikaParty ? 8 : 10);
      const grapple = preview("kinich", "transfer", 0, {
        transmission: age,
        mavuikaParty,
      });
      expect(fact(grapple, "Transmission")).toBe(
        ready ? "Grapple" : "On cooldown",
      );
      const surf = preview("mualani", "transfer", 0, {
        transferAge: age,
        mavuikaParty,
      });
      expect(fact(surf, "Nightsoul")).toBe(ready ? 40 : 0);
    }
});
