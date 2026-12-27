import { countField, within, type Fact, type Inputs } from "./characterCombatDefinition";

export const mavuikaParty = countField("Mavuika in party (8s Transmission)", 0, 1);

export function transmissionReady(age: number, mavuika: number) {
  return !within(age, mavuika ? 8 : 10);
}

export const travelFields = {
  travel: { label: "Movement cost before discounts", initial: 0, min: 0 },
};

export function travelCost(s: Inputs, discount: number) {
  const facts: Fact[] = [];
  if (!s.travel) return { points: s.points, facts };
  const cost = (s.travel * (100 - discount)) / 100;
  if (!s.points && s.fuel) {
    facts.push({ label: "Travel Phlogiston spent", value: cost });
    return { points: 0, facts };
  }
  if (cost > s.points + 1e-9)
    throw new RangeError("Split travel at Nightsoul depletion");
  facts.push({ label: "Travel Nightsoul spent", value: cost });
  const points = s.points - cost;
  return { points: points < 1e-9 ? 0 : points, facts };
}
