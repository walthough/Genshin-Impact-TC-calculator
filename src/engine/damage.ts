import { resolveReaction, type ReactionInput } from "./reactions";
// Percentages are fractions. Multipliers and amplification are full factors.
export interface Modifiers {
  flatBonus?: number;
  extraBonus?: number;
  damageReduction?: number;
  elevation?: number;
  defReduction?: number;
  defIgnore?: number;
  resReduction?: number;
  canCrit?: boolean;
  // Resolved externally. This module does not determine reaction eligibility.
  additiveReaction?: number;
  amplification?: number;
}
interface Context extends Modifiers {
  reaction?: ReactionInput;
  level: number;
  enemyLevel: number;
  resistance: number;
  bonus: number;
  critRate: number;
  critDamage: number;
}
export interface Hit extends Context {
  attack: number;
  talent: number;
  baseMultiplier?: number;
}
export interface ScalingTerm {
  stat: "atk" | "hp" | "def" | "em" | "fixed";
  value: number;
  coefficient: number;
  multiplier?: number;
}
function checked(value: number, min = -Infinity, max = Infinity) {
  if (!Number.isFinite(value) || value < min || value > max)
    throw new RangeError("Invalid damage input or result");
  return value;
}
export function resistanceMultiplier(r: number) {
  checked(r);
  return r < 0 ? 1 - r / 2 : r < 0.75 ? 1 - r : 1 / (1 + 4 * r);
}

export function calculateConventionalHit(
  h: Context & { terms: readonly ScalingTerm[] },
) {
  if (
    ![h.level, h.enemyLevel].every((n) => Number.isSafeInteger(n) && n > 0) ||
    !h.terms.length
  )
    throw new RangeError(
      "Expected positive levels and at least one damage term",
    );
  if (
    h.reaction &&
    (h.amplification !== undefined || h.additiveReaction !== undefined)
  )
    throw new RangeError("Choose either reaction inputs or resolved values");
  const reaction = h.reaction
    ? resolveReaction(h.reaction, h.level)
    : undefined;
  const contributions = h.terms.map((term) => {
    const multiplier = checked(term.multiplier ?? 1, 0);
    const amount = checked(
      checked(term.value, 0) * checked(term.coefficient, 0) * multiplier,
    );
    return { ...term, multiplier, amount };
  });
  const scaled = contributions.reduce((sum, t) => sum + t.amount, 0);
  const base = checked(
    scaled +
      checked(h.flatBonus ?? 0, 0) +
      checked(reaction?.additiveReaction ?? h.additiveReaction ?? 0, 0),
  );
  const totalBonus = checked(h.bonus, -1) + checked(h.extraBonus ?? 0);
  const bonusMultiplier = Math.max(
    0,
    1 + totalBonus - checked(h.damageReduction ?? 0, 0),
  );
  const elevationMultiplier = 1 + checked(h.elevation ?? 0, 0);
  const amplificationMultiplier = checked(
    reaction?.amplification ?? h.amplification ?? 1,
    0,
  );
  const reduction = Math.min(0.9, checked(h.defReduction ?? 0, 0));
  const ignore = checked(h.defIgnore ?? 0, 0, 1);
  const attacker = h.level + 100;
  const enemy = (h.enemyLevel + 100) * (1 - reduction) * (1 - ignore);
  const defense = attacker / (attacker + enemy);
  const effectiveResistance =
    checked(h.resistance) - checked(h.resReduction ?? 0, 0);
  const resMultiplier = resistanceMultiplier(effectiveResistance);
  const canCrit = h.canCrit ?? true;
  const rate =
    Math.max(0, Math.min(1, checked(h.critRate))) * (canCrit ? 1 : 0);
  const cd = checked(h.critDamage, 0) * (canCrit ? 1 : 0);
  const normal = checked(
    base *
      bonusMultiplier *
      elevationMultiplier *
      defense *
      resMultiplier *
      amplificationMultiplier,
  );
  return {
    reaction,
    contributions,
    scaled,
    base,
    totalBonus,
    bonusMultiplier,
    elevationMultiplier,
    amplificationMultiplier,
    effectiveDefReduction: reduction,
    defense,
    effectiveResistance,
    resMultiplier,
    rate,
    normal,
    critical: checked(normal * (1 + cd)),
    average: checked(normal * (1 + rate * cd)),
  };
}

export function calculateHit(h: Hit) {
  return calculateConventionalHit({
    ...h,
    terms: [
      {
        stat: "atk",
        value: h.attack,
        coefficient: h.talent,
        multiplier: h.baseMultiplier,
      },
    ],
  });
}
