import type { Buff } from "./buffs";
export interface Kit {
  slug: string;
  name: string;
  element: string | null;
  talents: {
    slot: string;
    name: string;
    description: string;
    parameters: Record<string, number[]>;
    attributes: { label: string; template: string }[];
  }[];
  constellations: {
    rank: number;
    name: string;
    description: string;
    boost?: string;
  }[];
}
export interface Progression {
  ascension: number;
  constellation: number;
  trained: Partial<Record<string, number>>;
  tartaglia?: boolean;
  extra?: Partial<Record<string, number>>;
}
function check(n: number, lo: number, hi: number, label: string) {
  if (!Number.isInteger(n) || n < lo || n > hi) throw new RangeError(label);
  return n;
}
export function resolveKit(kit: Kit, p: Progression) {
  const asc = check(p.ascension, 0, 6, "Invalid ascension");
  const cap = [1, 1, 2, 4, 6, 8, 10][asc];
  const rank = check(
    p.constellation,
    0,
    kit.slug === "aloy" ? 0 : kit.constellations.length,
    "Invalid constellation",
  );
  const stars = kit.constellations.filter((x) => x.rank <= rank);
  const active = kit.talents.filter((t) => /^combat[123]$/.test(t.slot));
  for (const key of [...Object.keys(p.trained), ...Object.keys(p.extra ?? {})])
    if (!active.some((t) => t.slot === key))
      throw RangeError("Unknown talent " + key);
  const talents = kit.talents.map((t) => {
    const combat = active.includes(t);
    const trained = check(
      p.trained[t.slot] ?? 1,
      1,
      10,
      "Invalid trained level",
    );
    const boost = stars.filter((x) => x.boost === t.slot).length * 3;
    const extra = check(p.extra?.[t.slot] ?? 0, 0, 14, "Invalid talent bonus");
    // Master of Weaponry includes Tartaglia himself, even at ascension zero.
    const mastery = (kit.slug === "tartaglia" || p.tartaglia) && t.slot === "combat1" ? 1 : 0;
    const level = Math.min(15, trained + boost + extra + mastery);
    const ascension = t.slot === "passive1" ? 1 : t.slot === "passive2" ? 4 : 0;
    const parameters: Record<string, number> = {};
    for (const [key, values] of Object.entries(t.parameters)) {
      const n = values.length === 1 ? values[0] : values[level - 1];
      if (!Number.isFinite(n))
        throw RangeError("Missing " + t.name + " " + key);
      parameters[key] = n;
    }
    const rows = t.attributes.map((row) => ({
      label: row.label,
      value: row.template.replace(
        /\{(param\d+):(F[12]P?|I|P)\}/g,
        (_, key: string, format: string) => {
          const v = parameters[key];
          if (v === undefined) return "�";
          const percent = format.endsWith("P");
          return (
            (v * (percent ? 100 : 1)).toFixed(
              format.startsWith("F") ? Number(format[1]) : 0,
            ) + (percent ? "%" : "")
          );
        },
      ),
    }));
    return {
      ...t,
      rows,
      parameters,
      combat,
      trained,
      level,
      boost,
      extra,
      ascension,
      unlocked: asc >= ascension,
      aboveCap: trained > cap,
    };
  });
  function talent(slot: string) {
    const t = talents.find((x) => x.slot === slot);
    if (!t) throw RangeError("Missing talent " + slot);
    return t;
  }
  // Every kit adapter supplies its own conditions and effects. The shared
  // gate also applies to snapshots and to buffs targeting other actors.
  function buff(
    source: string | number,
    rule: Omit<Buff, "owner" | "source">,
  ): Buff {
    const entry =
      typeof source === "number"
        ? kit.constellations.find((x) => x.rank === source)
        : talent(source);
    if (!entry) throw RangeError("Unknown character effect " + source);
    const unlocked = "rank" in entry ? entry.rank <= rank : entry.unlocked;
    return {
      ...rule,
      source: entry.name,
      owner: kit.slug,
      when: (event) => unlocked && (rule.when?.(event) ?? true),
    };
  }
  return {
    buff,
    boostedParameters(slot: string) {
      const current = talent(slot);
      const raw = active.find((t) => t.slot === slot);
      if (!raw) throw RangeError("Unknown combat talent " + slot);
      return Object.fromEntries(
        Object.entries(raw.parameters).map(([key, values]) => {
          const value =
            values.length === 1
              ? values[0]
              : values[Math.min(14, current.level)];
          if (!Number.isFinite(value))
            throw RangeError("Missing " + current.name + " " + key);
          return [key, value];
        }),
      );
    },
    talents,
    stars,
    rank,
    cap,
    talent,
    has: (n: number) => stars.some((x) => x.rank === n),
  };
}
