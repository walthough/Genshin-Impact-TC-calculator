import catalog from "../data/generated/kits.json?raw";
import { evaluateCharacterCombat } from "./characterCombat";
import type { Kit } from "./talents";

const kits: Kit[] = JSON.parse(catalog);

export function preview(
  slug: string,
  action: string,
  constellation: number,
  inputs = {},
  ascension = 6,
  context?: import("./singleAction").ActionContext,
) {
  const kit = kits.find((entry) => entry.slug === slug)!;
  return evaluateCharacterCombat(
    kit,
    { ascension, constellation, trained: {} },
    action,
    inputs,
    context,
  );
}

export function fact(result: ReturnType<typeof preview>, label: string) {
  return result.facts.find((row) => row.label === label)?.value;
}
