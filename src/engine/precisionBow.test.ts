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

const slugs = ["sethos", "tighnari"];

const t = (action: string, c: number, s = {}, a = 6) =>
  preview("tighnari", action, c, { atk: 1000, em: 200, ...s }, a);
it("applies charge reductions and keeps extra Clusterbloom independent", () => {
  const v = t("wreath", 6, {
    skillAge: 11,
    used: 2,
    weakPoint: 1,
    previous: 3,
    empty: 5,
  });
  expect(v.packets).toHaveLength(6);
  expect(v.packets[0].rate).toBe(1);
  expect(v.packets[1].rate).toBe(0.2);
  expect(v.packets[5].normal).toBeCloseTo(1500 * 1.35 * 0.45);
  expect(fact(v, "Charge time reduction")).toBeCloseTo(3.3);
  expect(fact(t("wreath", 0, { skillAge: 12 }), "Charge time reduction")).toBe(
    0,
  );
  expect(
    fact(t("wreath", 0, { skillAge: 4, used: 3 }), "Charge time reduction"),
  ).toBe(0);
  expect(
    t("wreath", 2, { previous: 4, empty: 6 }).packets[1].totalBonus,
  ).toBeCloseTo(0.12);
});
it("applies C4 to both waves and caps A4", () => {
  const v = t("burst", 4, { boosted: 6 });
  expect(v.packets).toHaveLength(12);
  expect(v.packets[0].normal).toBeCloseTo(695.25 * 1.156 * 0.45);
  expect(v.packets[6].normal).toBeCloseTo(849.75 * 1.192 * 0.45);
  expect(t("charge", 4, { em: 900, reaction: 7 }).packets[0].totalBonus).toBe(
    0.6,
  );
  expect(
    t("charge", 4, { em: 900, reaction: 8 }).packets[0].totalBonus,
  ).toBeCloseTo(0.54);
  expect(t("skill", 5, { occupied: 1 }).packets[0].normal).toBeCloseTo(
    1870 * 1.2 * 0.45,
  );
  expect(() => t("burst", 4, { boosted: 4, primary: 1, secondary: 1 })).toThrow(
    /exceed/,
  );
});
const s = (action: string, c: number, input = {}, a = 6) =>
  preview("sethos", action, c, { atk: 1000, em: 100, ...input }, a);
it("ends Sandshade after four hits or five seconds then restores it", () => {
  for (const [sandAge, hits, base] of [
    [4, 3, 2234.56],
    [4, 4, 1534.56],
    [5, 1, 1534.56],
    [15, 4, 2234.56],
  ]) {
    const v = s("shadow", 1, { sandAge, hits });
    expect(v.packets[0].base).toBeCloseTo(base);
    expect(v.packets[0].rate).toBe(0.2);
  }
  expect(s("shadow", 0, {}, 3).packets[0].base).toBeCloseTo(1534.56);
});
it("limits energy use and refund independently", () => {
  const v = s("shadow", 6, { energy: 60, refund: 15 });
  expect(fact(v, "Charge time")).toBeCloseTo(0.3);
  expect(fact(v, "Energy spent")).toBe(20);
  expect(fact(v, "Energy refunded")).toBe(20);
  expect(fact(s("shadow", 6, { refund: 14 }), "Energy refunded")).toBe(0);
  expect(fact(s("shadow", 6, { targets: 0 }), "Energy refunded")).toBe(0);
  expect(fact(s("charge", 0, { energy: 7 }), "Energy spent")).toBe(3.5);
  expect(fact(s("shadow", 6, {}, 0), "Charge time")).toBe(6);
});
it("converts split normal hits and checks independent C2 expiries and C4", () => {
  const input = { burstAge: 7, stack1: 10, stack2: 9, multi: 9 };
  const v = s("n2", 5, input);
  expect(v.packets.map((x) => x.kind)).toEqual(["charged", "charged"]);
  expect(v.packets[0].normal).toBeCloseTo((304.37 + 180 * 2.452) * 1.15 * 0.45);
  expect(s("n2", 5, { burstAge: 8 }).packets[0].element).toBe("Physical");
  expect(s("shadow", 5, input).packets).toHaveLength(0);
  const w = s("shadow", 5, { stack1: 9, targets: 2 });
  expect(w.packets[0].normal).toBeCloseTo((1750 + 868.2) * 1.3 * 0.45);
  expect(fact(w, "Party EM after action")).toBe(80);
  const e = s("skill", 2, { reaction: 1 });
  expect(fact(e, "Energy restored")).toBe(12);
  expect(fact(e, "C2 stacks after action")).toBe(1);
  expect(e.packets[0].totalBonus).toBe(0);
});
it.each(
  "aloy amber collei diona fischl ganyu gorou kujousara yelan yoimiya sethos tighnari".split(
    " ",
  ),
)("limits falloff to aimed arrows on %s", (slug) => {
  const action = Object.hasOwn(characterCombatAdapter(slug)!.actions, "aim")
    ? "aim"
    : "aimed";
  const arrow = (flight: number) =>
    preview(slug, action, 0, { flight, atk: 1000 }).packets[0];
  expect(arrow(0.749).base).toBeCloseTo(438.6);
  expect(arrow(0.75).base).toBeCloseTo(394.74);
  expect(arrow(2).base).toBeCloseTo(43.86);
  expect(() => arrow(-1)).toThrow(/Invalid/);
});
it("leaves blooms at full damage and checks both Amber arrows", () => {
  const g = preview("ganyu", "arrow", 0, { flight: 1, atk: 1000 });
  expect(g.packets[0].base).toBeCloseTo(512);
  expect(g.packets[1].base).toBeCloseTo(2176);
  const a = preview("amber", "full", 1, {
    flight: 1,
    atk: 1000,
    secondArrow: 1,
    secondWeakPoint: 1,
  });
  expect(a.packets[1].base).toBeCloseTo(99.2);
  expect(a.packets[1].rate).toBe(1);
});
it.each(slugs)("evaluates every catalog action for %s at C6", (slug) => {
  const adapter = characterCombatAdapter(slug)!;
  for (const action of Object.keys(adapter.actions)) preview(slug, action, 6);
});
