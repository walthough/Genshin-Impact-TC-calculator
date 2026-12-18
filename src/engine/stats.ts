export interface BaseStats {
  characterAtk: number;
  weaponAtk: number;
  hp: number;
  def: number;
  critRate: number;
  critDamage: number;
}
type Scalable = "atk" | "hp" | "def";
type Stat = Scalable | "critRate" | "critDamage" | "er" | "em";
type Bonus = Stat | `${Scalable}Pct`;
export type StatSource = { source: string } & Partial<Record<Bonus, number>>;
export interface Conversion {
  source: string;
  from: Stat;
  to: Stat;
  rate: number;
  threshold?: number;
  capturedValue?: number;
  cap?: number | { base: Scalable; ratio: number };
}

function finite(value: number) {
  if (!Number.isFinite(value)) throw new RangeError("Expected a finite stat");
  return value;
}
function nonnegative(value: number) {
  if (finite(value) < 0) throw new RangeError("Expected a nonnegative amount");
  return value;
}

// Rates use fractions. All conversions here grant flat points (or percentage
// points for ER/CR/CD) from the same unconverted stats, never from one another.
export function calculateStats(
  input: BaseStats,
  sources: readonly StatSource[] = [],
  rules: readonly Conversion[] = [],
) {
  Object.values(input).forEach(nonnegative);
  const base: Record<Stat, number> = {
    atk: input.characterAtk + input.weaponAtk,
    hp: input.hp,
    def: input.def,
    critRate: input.critRate,
    critDamage: input.critDamage,
    em: 0,
    er: 1,
  };
  const sum = (key: Bonus) =>
    sources.reduce((n, x) => n + finite(x[key] ?? 0), 0);
  const scaled = (key: Scalable) =>
    nonnegative(base[key] * (1 + sum(`${key}Pct`)) + sum(key));
  const before: Record<Stat, number> = {
    atk: scaled("atk"),
    hp: scaled("hp"),
    def: scaled("def"),
    em: finite(sum("em")),
    er: finite(base.er + sum("er")),
    critRate: finite(base.critRate + sum("critRate")),
    critDamage: finite(base.critDamage + sum("critDamage")),
  };
  const total = { ...before };
  const conversions = rules.map((rule) => {
    const input = finite(rule.capturedValue ?? before[rule.from]);
    const raw = finite(
      Math.max(0, input - nonnegative(rule.threshold ?? 0)) *
        nonnegative(rule.rate),
    );
    const limit =
      rule.cap === undefined
        ? null
        : typeof rule.cap === "number"
          ? nonnegative(rule.cap)
          : nonnegative(base[rule.cap.base] * nonnegative(rule.cap.ratio));
    const applied = Math.min(raw, limit ?? raw);
    total[rule.to] = finite(total[rule.to] + applied);
    return { ...rule, input, raw, limit, applied };
  });
  return {
    base,
    sources: sources.map((x) => ({ ...x })),
    before,
    conversions,
    total,
  };
}
