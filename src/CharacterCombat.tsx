import { useEffect, useState } from "react";
import { evaluateCombatAdapter } from "./engine/evaluateCombatAdapter";
import {
  combatStats,
  type CombatAdapter,
} from "./engine/characterCombatDefinition";
import type { Kit, Progression } from "./engine/talents";

const hitStats = [
  "level",
  "enemyLevel",
  "resistance",
  "bonus",
  "critRate",
  "critDamage",
] as const;
const display = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const adapters = import.meta.glob<CombatAdapter>(
  ["./engine/*Kit.ts", "!./engine/huTaoKit.ts"],
  { import: "default" },
);
type PreviewProps = { kit: Kit; progression: Progression };

export function CharacterCombat(props: PreviewProps) {
  const load = adapters["./engine/" + props.kit.slug + "Kit.ts"];
  const [adapter, setAdapter] = useState<CombatAdapter>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!load) return;
    let active = true;
    load().then(
      (module) => {
        if (active) setAdapter(module);
      },
      () => {
        if (active) setFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [load]);
  if (!load)
    return (
      <p className="text-sm text-slate-300">
        This panel has reference data for {props.kit.name}.
      </p>
    );
  if (failed)
    return <p role="alert">Combat preview failed to load. Reload the page to retry.</p>;
  if (!adapter) return <p role="status">Loading combat preview…</p>;
  return <CombatPreview {...props} adapter={adapter} />;
}

function CombatPreview({
  kit,
  progression,
  adapter,
}: PreviewProps & { adapter: CombatAdapter }) {
  const [action, selectAction] = useState("");
  const [inputs, updateInputs] = useState<Record<string, string>>({});

  const selection = action || Object.keys(adapter.actions)[0];
  const fields: typeof adapter.fields = Object.fromEntries([
    ...[...adapter.stats, ...hitStats].map(
      (stat) => [stat, combatStats[stat]] as const,
    ),
    ...Object.entries(adapter.fields),
  ]);
  let result: ReturnType<typeof evaluateCombatAdapter> | undefined;
  let error: string | undefined;
  try {
    result = evaluateCombatAdapter(
      adapter,
      kit,
      progression,
      selection,
      Object.fromEntries(
        Object.entries(inputs).map(([key, value]) => [
          key,
          value.trim() ? Number(value) : NaN,
        ]),
      ),
    );
  } catch (issue) {
    error =
      issue instanceof Error
        ? issue.message
        : "Unable to evaluate these inputs.";
  }
  return (
    <section className="my-4 rounded-lg border border-white/10 bg-[#15161d] p-4">
      <h3 className="mb-2 font-semibold">{kit.name} combat preview</h3>
      <p className="mb-3 text-sm text-slate-300">
        Enter build stats before this character’s kit effects. Each row
        represents one hit against one enemy.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <label>
          Combat action
          <select
            value={selection}
            onChange={(event) => selectAction(event.target.value)}
          >
            {Object.entries(adapter.actions).map(([key, { label }]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => {
            selectAction("");
            updateInputs({});
          }}
        >
          Reset combat inputs
        </button>
      </div>
      <details className="my-3">
        <summary className="cursor-pointer">
          Build and combat assumptions
        </summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(fields).map(([key, field]) => (
            <label key={key}>
              {field.label}
              <input
                className="mt-1 block w-full min-w-0 rounded-md border border-white/15 bg-[#13141c] px-2 py-1.5 text-white"
                type="number"
                min={field.min}
                max={field.max}
                step={field.step ?? "any"}
                value={inputs[key] ?? field.initial}
                onChange={(event) =>
                  updateInputs({ ...inputs, [key]: event.target.value })
                }
              />
            </label>
          ))}
        </div>
      </details>
      {error && (
        <p role="alert" className="text-amber-300">
          {error}
        </p>
      )}
      {!!result?.events.length && (
        <p className="my-2">
          Average damage {display.format(result.combinedAverage)}
          {result.reactionAverage > 0 && (
            <> (includes {display.format(result.reactionAverage)} from separate reactions)</>
          )}
        </p>
      )}
      {!!result?.packets.length && (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Damage per hit</caption>
            <thead>
              <tr>
                <th scope="col">Hit</th>
                <th scope="col">Element</th>
                <th scope="col">Non-crit</th>
                <th scope="col">Crit</th>
                <th scope="col">Average</th>
              </tr>
            </thead>
            <tbody>
              {result.packets.map((packet, index) => (
                <tr key={index} className="border-t border-white/10">
                  <th scope="row" className="py-2 pr-3 font-medium">
                    {packet.label}
                  </th>
                  <td className="pr-3">{packet.element}</td>
                  <td className="pr-3">{display.format(packet.normal)}</td>
                  <td className="pr-3">{display.format(packet.critical)}</td>
                  <td>{display.format(packet.average)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!!result?.facts.length && (
        <dl className="mt-3 grid gap-x-4 gap-y-2 sm:grid-cols-2">
          {result.facts.map(({ label, value, unit }) => (
            <div
              key={label}
              className="flex justify-between gap-3 border-t border-white/10 pt-2 text-sm"
            >
              <dt>{label}</dt>
              <dd>
                {typeof value === "number" ? display.format(value) : value}
                {unit === "s" ? " s" : unit}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
