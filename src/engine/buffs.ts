import { reactionNames, type ReactionBonuses } from "./reactions";
import type { Modifiers } from "./damage";
import type { Conversion, StatSource } from "./stats";

export interface EventContext {
  time: number;
  actor: string;
  actorElement?: string | null;
  hexerei?: boolean;
  active: string;
  element: string;
  kind: string;
  /** Zero-based index among packets of this attack type in the selected action. */
  kindIndex?: number;
  /** Current HP divided by max HP. */
  hp: number;
}
type Additive = Omit<
  Modifiers,
  "canCrit" | "amplification" | "additiveReaction"
>;
type Inputs = EventContext & { elapsed: number; stacks: number };
interface Effect {
  flatAtk?: number;
  reactionBonuses?: ReactionBonuses;
  stats?: Omit<StatSource, "source">;
  modifiers?: Additive;
  conversion?: Omit<Conversion, "source">;
}
export interface Buff {
  id: string;
  source: string;
  owner: string;
  target: "self" | "team" | "allies" | "active";
  element?: string;
  kind?: string;
  timing?: "snapshot" | "dynamic";
  when?: (context: Readonly<EventContext>) => boolean;
  /** Omit events for permanent equipment. Equal times use written order. */
  events?: readonly { time: number; consume?: boolean }[];
  duration?: number;
  maxStacks?: number;
  independent?: boolean;
  effect: (input: Readonly<Inputs>) => Effect;
}
function stackState(b: Buff, time: number) {
  const cap = b.maxStacks ?? 1;
  if (
    !Number.isSafeInteger(cap) ||
    cap < 1 ||
    (b.duration !== undefined &&
      (!Number.isFinite(b.duration) || b.duration <= 0))
  )
    throw new RangeError("Invalid buff duration or cap");
  const duration = b.duration ?? Infinity;
  let starts: number[] = [];
  let previous = -Infinity;
  for (const event of b.events ?? [{ time: 0 }]) {
    const t = event.time;
    if (!Number.isFinite(t) || t < previous)
      throw new RangeError("Buff events must be finite and chronological");
    previous = t;
    if (t > time) continue;
    starts = starts.filter((start) => t < start + duration);
    if (event.consume) {
      starts.shift();
      continue;
    }
    if (!b.independent) starts.fill(t);
    if (starts.length === cap) starts.shift();
    starts.push(t);
  }
  starts = starts.filter((start) => time < start + duration);
  return { stacks: starts.length, elapsed: time - (starts.at(-1) ?? time) };
}
function eligible(b: Buff, c: EventContext) {
  if (b.target === "self" && b.owner !== c.actor) return "Owner only";
  if (b.target === "allies" && b.owner === c.actor) return "Other allies only";
  if (b.target === "active" && c.active !== c.actor) return "Off field";
  if (b.kind && b.kind !== c.kind) return "Different attack type";
  if (b.element && b.element !== c.element) return b.element + " only";
  if (b.when && !b.when(c)) return "Condition unmet";
}
export function resolveBuffs(
  rules: readonly Buff[],
  hit: EventContext,
  cast?: EventContext,
  manual: Modifiers = {},
) {
  for (const c of [hit, cast])
    if (
      c &&
      (!Number.isFinite(c.time) ||
        !Number.isFinite(c.hp) ||
        c.hp < 0 ||
        c.hp > 1)
    )
      throw new RangeError("Invalid event context");
  if (cast && (cast.actor !== hit.actor || cast.time > hit.time))
    throw new RangeError("Invalid snapshot");
  const sources: StatSource[] = [],
    conversions: Conversion[] = [];
  const reactionBonuses: ReactionBonuses = {};
  const modifiers = { ...manual };
  const active: Array<
    Effect & { id: string; source: string; stacks: number; elapsed: number }
  > = [];
  const inactive: Array<{ id: string; source: string; reason: string }> = [];
  const seen = new Set<string>();
  for (const b of rules) {
    if (seen.has(b.id)) throw new Error("Duplicate buff: " + b.id);
    seen.add(b.id);
    const c = b.timing === "snapshot" && cast ? cast : hit;
    const state = stackState(b, c.time);
    const reason = state.stacks ? eligible(b, c) : "No active stacks";
    if (reason) {
      inactive.push({ id: b.id, source: b.source, reason });
      continue;
    }
    const effect = b.effect({ ...c, ...state });
    for (const name of reactionNames) {
      const amount = effect.reactionBonuses?.[name];
      if (amount === undefined) continue;
      if (!Number.isFinite(amount) || amount < 0)
        throw new RangeError("Invalid reaction bonus");
      reactionBonuses[name] = (reactionBonuses[name] ?? 0) + amount;
    }
    if (effect.stats) sources.push({ ...effect.stats, source: b.source });
    if (effect.conversion)
      conversions.push({ ...effect.conversion, source: b.source });
    for (const key of Object.keys(
      effect.modifiers ?? {},
    ) as (keyof Additive)[]) {
      const value = effect.modifiers![key]!;
      if (!Number.isFinite(value)) throw new RangeError("Invalid modifier");
      modifiers[key] = (modifiers[key] ?? 0) + value;
    }
    active.push({ id: b.id, source: b.source, ...state, ...effect });
  }
  return { active, inactive, sources, conversions, modifiers, reactionBonuses };
}
