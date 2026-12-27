import type { CombatAdapter, Inputs } from "./characterCombatDefinition";
import type { Kit, Progression } from "./talents";
import { evaluateCombatAdapter } from "./evaluateCombatAdapter";

const adapters = import.meta.glob<CombatAdapter>(
  ["./*Kit.ts", "!./huTaoKit.ts"],
  { import: "default", eager: true },
);

export function characterCombatAdapter(
  slug: string,
): CombatAdapter | undefined {
  const path = "./" + slug + "Kit.ts";
  return Object.hasOwn(adapters, path) ? adapters[path] : undefined;
}

export function evaluateCharacterCombat(
  data: Kit,
  progression: Progression,
  action: string,
  inputs: Inputs = {},
  context?: import("./singleAction").ActionContext,
) {
  const adapter = characterCombatAdapter(data.slug);
  if (!adapter) throw new RangeError("Unsupported character combat action");
  return evaluateCombatAdapter(adapter, data, progression, action, inputs, context);
}
