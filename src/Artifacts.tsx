import { catalog, equippedSets, type equipmentEffects } from "./engine/sets";
import { useRef, useState } from "react";
import {
  allowed,
  slots,
  substats,
  mainValue,
  changePiece,
  calculateArtifacts,
  starter,
  type ArtifactBuild,
  type Main,
  type Substat,
  type Slot,
  type Piece,
} from "./engine/artifacts";

const labels: Record<Main | Substat, string> = {
  hp: "Flat HP",
  atk: "Flat ATK",
  def: "Flat DEF",
  hpPct: "HP%",
  atkPct: "ATK%",
  defPct: "DEF%",
  critRate: "CRIT Rate",
  critDamage: "CRIT DMG",
  em: "Elemental Mastery",
  er: "Energy Recharge",
  healing: "Healing Bonus",
  Physical: "Physical DMG",
  Pyro: "Pyro DMG",
  Hydro: "Hydro DMG",
  Cryo: "Cryo DMG",
  Electro: "Electro DMG",
  Geo: "Geo DMG",
  Anemo: "Anemo DMG",
  Dendro: "Dendro DMG",
};
const factor = (k: string) =>
  ["hp", "atk", "def", "em"].includes(k) ? 1 : 100;
const show = (k: string, n: number) =>
  +(n * factor(k)).toFixed(4) + (factor(k) === 100 ? "%" : "");
const inputStyle =
  "w-full mt-1 rounded-md border border-white/15 bg-[#13141c] p-2 text-white";
export interface ArtifactState {
  enabled: boolean;
  build: ArtifactBuild;
  target: number;
}
export const initialGear: ArtifactState = {
  enabled: false,
  build: starter,
  target: 110,
};
export function Artifacts({
  state,
  effects,
  set,
  er,
  average,
  met,
}: {
  state: ArtifactState;
  effects: ReturnType<typeof equipmentEffects>;
  set: (s: ArtifactState) => void;
  er: number;
  average: number;
  met: boolean;
}) {
  const { build, enabled, target } = state;
  const saved = useRef<Partial<Record<ArtifactBuild["mode"], ArtifactBuild>>>(
    {},
  );
  const [notice, message] = useState("");
  const x = calculateArtifacts(build);
  const manual = build.mode === "pieces";
  function update(next: ArtifactBuild, warning = "") {
    message(warning);
    set({ ...state, build: next });
  }
  function edit(slot: Slot, patch: Partial<Piece>) {
    const next = changePiece(build, slot, patch);
    const lost = x.assigned - calculateArtifacts(next).assigned;
    const removed =
      patch.main && build.pieces[slot].subs?.[patch.main as Substat];
    update(
      next,
      lost
        ? lost +
            " assigned roll(s) removed to meet new limits. Check remaining rolls."
        : removed
          ? "Removed a substat that now matches the main stat."
          : "",
    );
  }
  function mode(next: ArtifactBuild["mode"]) {
    if (next === build.mode) return;
    saved.current[build.mode] = build;
    const fallback = slots.some((k) => build.pieces[k].rarity === 3)
      ? starter
      : build;
    update(
      saved.current[next] ?? { ...fallback, mode: next, rolls: {} },
      "Each input method keeps its own configuration.",
    );
  }
  return (
    <section className="mb-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="!mb-1">Artifacts</h2>
          <p>
            {enabled
              ? "63 sets · Max-level pieces · Check effect coverage below"
              : "Off · Reference hit uses no artifact stats"}
          </p>
        </div>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            className="size-4 accent-violet-400"
            checked={enabled}
            onChange={() => set({ ...state, enabled: !enabled })}
          />
          Equip artifacts
        </label>
      </div>
      {enabled && (
        <>
          <div className="grid gap-3 sm:grid-cols-3 my-4">
            <label>
              Input method
              <select
                value={build.mode}
                onChange={(e) => mode(e.target.value as ArtifactBuild["mode"])}
              >
                <option value="kqms">KQMS · Average rolls</option>
                <option value="custom">Custom · Average rolls</option>
                <option value="pieces">Individual pieces</option>
              </select>
            </label>
            <label>
              ER target %
              <input
                className={inputStyle}
                type="number"
                min="0"
                max="1000"
                value={target || ""}
                onChange={(e) =>
                  set({
                    ...state,
                    target: Math.min(1000, Math.max(0, +e.target.value)),
                  })
                }
              />
            </label>
            <button className="self-end" onClick={() => update(starter)}>
              Restore example
            </button>
          </div>
          <div className="grid gap-2 grid-cols-2 md:grid-cols-5">
            {slots.map((slot) => {
              const p = build.pieces[slot];
              const max = catalog.find((c) => c.name === p.set)?.max;
              return (
                <div key={slot} className="rounded-lg bg-[#15161d] p-2">
                  <b className="capitalize">{slot}</b>
                  <select
                    aria-label={slot + " set"}
                    value={p.set ?? ""}
                    title={p.set}
                    onChange={(e) => edit(slot, { set: e.target.value })}
                  >
                    <option value="">Off-set</option>
                    {catalog
                      .filter((c) => !c.circletOnly || slot === "circlet")
                      .map((c) => (
                        <option
                          disabled={!manual && c.max === 3}
                          key={c.name}
                          value={c.name}
                        >
                          {c.name}{" "}
                          {c.max === 3 && !manual ? "· Individual only" : ""}
                        </option>
                      ))}
                  </select>
                  <select
                    aria-label={slot + " rarity"}
                    value={p.rarity}
                    onChange={(e) =>
                      edit(slot, { rarity: +e.target.value as 3 | 4 | 5 })
                    }
                  >
                    {(!max || max === 5) && <option value="5">5★ +20</option>}
                    {max !== 3 && <option value="4">4★ +16</option>}
                    {manual && max !== 5 && <option value="3">3★ +12</option>}
                  </select>
                  <select
                    aria-label={slot + " main stat"}
                    disabled={allowed[slot].length === 1}
                    value={p.main}
                    onChange={(e) =>
                      edit(slot, { main: e.target.value as Main })
                    }
                  >
                    {allowed[slot].map((k) => (
                      <option key={k} value={k}>
                        {labels[k]}
                      </option>
                    ))}
                  </select>
                  <div className="mt-2 text-violet-300">
                    +{show(p.main, mainValue(p.main, p.rarity))}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="my-3 text-sm">
            {equippedSets(build).map(({ entry, count }) => (
              <div key={entry.name} className="py-1">
                <b>
                  {count}× {entry.name}
                </b>{" "}
                · {entry.theme}
                {count < 2 && !entry.circletOnly && (
                  <span> · Needs 2 pieces</span>
                )}
                {entry.two && count >= 2 && (
                  <div className="text-teal-300">
                    2pc · +{show(entry.two.stat, entry.two.amount)}{" "}
                    {entry.two.stat === "normal"
                      ? "Normal DMG"
                      : labels[entry.two.stat]}{" "}
                    when eligible
                  </div>
                )}
                {effects
                  .filter((x) => x.name === entry.name)
                  .map((x) => {
                    const current = build.conditions?.[x.name] ?? {};
                    const summary = Object.entries({
                      ...x.utility,
                      ...x.special,
                      ...x.reactionBonuses,
                    })
                      .filter(([, n]) => n)
                      .map(([k, n]) => {
                        const names: Record<string, string> = {
                          chance: "Valley Rite chance",
                          shield: "Shield strength",
                          normalSpeed: "Normal attack speed",
                          healFraction: "Healing (% Max HP)",
                          foamDamage: "Foam DMG",
                          energy: "Energy",
                          skillResets: "Skill resets",
                          healingPoints: "HP restored",
                          healing: "Healing bonus",
                          incomingHealing: "Incoming healing",
                          cooldownReduction: "Skill cooldown reduction (s)",
                          staminaCost: "Stamina cost change",
                        };
                        const flat = [
                          "energy",
                          "skillResets",
                          "healingPoints",
                          "cooldownReduction",
                          "foamDamage",
                        ].includes(k);
                        return (
                          (names[k] ?? k) +
                          " " +
                          (flat
                            ? Number(n.toFixed(2))
                            : Number((100 * n).toFixed(2)) + "%")
                        );
                      });
                    const applies = [
                      ...Object.values(x.stats),
                      ...Object.values(x.modifiers),
                      x.flatAtk,
                    ].some(Boolean);
                    return (
                      <div
                        key={build.mode + x.tier}
                        className="my-2 rounded-md bg-white/5 p-2"
                      >
                        <div className="text-teal-300">
                          {x.tier}pc ·{" "}
                          {applies
                            ? "Applied to hit"
                            : Object.keys(x.reactionBonuses).length
                              ? "Reaction bonus available"
                              : "No direct hit change"}
                        </div>
                        {summary.length > 0 && (
                          <p>
                            Utility and reaction effects · {summary.join(" · ")}
                          </p>
                        )}
                        {x.fields.some((f) => f.type === "ages") && (
                          <p className="text-xs my-1">
                            Enter seconds before this hit, separated by commas.
                            Leave blank for none. Skill cast timing comes from
                            Guide to Afterlife. Enter HP changes and other
                            triggers manually.
                          </p>
                        )}
                        {x.fields.map((f) => {
                          const values = current[f.key] ?? [];
                          function commit(v: number[]) {
                            update({
                              ...build,
                              conditions: {
                                ...build.conditions,
                                [x.name]: { ...current, [f.key]: v },
                              },
                            });
                          }
                          return (
                            <label key={f.key} className="block my-2">
                              {f.label}
                              {f.type === "ages" ? " (s)" : ""}
                              {f.type === "flag" ? (
                                <input
                                  className="ml-2"
                                  type="checkbox"
                                  checked={values[0] === 1}
                                  onChange={(ev) =>
                                    commit([Number(ev.target.checked)])
                                  }
                                />
                              ) : (
                                <input
                                  className={inputStyle}
                                  defaultValue={values.join(", ") || f.initial}
                                  onKeyDown={(ev) => {
                                    if (ev.key === "Enter")
                                      ev.currentTarget.blur();
                                  }}
                                  onBlur={(ev) => {
                                    const el = ev.currentTarget;
                                    const parts = el.value.trim()
                                      ? el.value.split(",")
                                      : [];
                                    const nums = parts.map(Number);
                                    if (
                                      (f.type === "value" && nums.length > 1) ||
                                      parts.some((p) => !p.trim()) ||
                                      nums.some(
                                        (n) =>
                                          !Number.isFinite(n) ||
                                          n < 0 ||
                                          n > (f.max ?? 1e6),
                                      )
                                    ) {
                                      el.value =
                                        values.join(", ") ||
                                        String(f.initial ?? "");
                                      message(
                                        "Check " +
                                          f.label +
                                          " (0 to " +
                                          (f.max ?? 1e6) +
                                          ")",
                                      );
                                      return;
                                    }
                                    el.value =
                                      nums.join(", ") ||
                                      String(f.initial ?? "");
                                    commit(nums);
                                  }}
                                />
                              )}
                            </label>
                          );
                        })}
                      </div>
                    );
                  })}
              </div>
            ))}
            <p>
              Set effects appear in the buff breakdown. Piece totals exclude set
              bonuses.{" "}
              <a
                className="text-violet-300 underline"
                href="https://library.keqingmains.com/equipment/artifacts"
                target="_blank"
                rel="noreferrer"
              >
                KQM set reference
              </a>
            </p>
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#302b43] p-3">
            <b>
              {manual
                ? "Piece totals"
                : x.fixed * 10 +
                  " fixed · " +
                  x.assigned +
                  " / " +
                  x.budget +
                  " assigned · " +
                  x.remaining +
                  " left"}
            </b>
            <b className={met ? "text-teal-300" : "text-amber-300"}>
              {show("er", er)} ER · {met ? "Target met" : "Below target"}
            </b>
            <b>Average hit　{average.toFixed(2)}</b>
          </div>
          {notice && (
            <p role="status" className="mt-2 text-amber-300">
              {notice}
            </p>
          )}
          {manual ? (
            <>
              <p className="my-3">
                Enter up to four substats per piece. Use 10 for 10%. Clear a
                value to free a slot.
              </p>
              {slots.map((slot) => {
                const p = build.pieces[slot],
                  subs = p.subs ?? {};
                return (
                  <details key={slot} className="border-t border-white/10 py-2">
                    <summary className="cursor-pointer capitalize">
                      {slot} · {Object.keys(subs).length}/4
                    </summary>
                    <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
                      {substats
                        .filter((k) => k !== p.main)
                        .map((k) => (
                          <label key={k}>
                            {labels[k]}
                            {factor(k) === 100 && !labels[k].endsWith("%")
                              ? " %"
                              : ""}
                            <input
                              className={inputStyle + " disabled:opacity-40"}
                              type="number"
                              min="0"
                              step="any"
                              placeholder="0"
                              disabled={
                                !subs[k] && Object.keys(subs).length === 4
                              }
                              value={
                                subs[k] ? +(subs[k] * factor(k)).toFixed(8) : ""
                              }
                              onChange={(e) => {
                                const next = { ...subs },
                                  v = Math.min(1000000, +e.target.value);
                                if (v > 0) next[k] = v / factor(k);
                                else delete next[k];
                                edit(slot, { subs: next });
                              }}
                            />
                          </label>
                        ))}
                    </div>
                  </details>
                );
              })}
            </>
          ) : (
            <div className="flex flex-wrap gap-2 justify-between items-center my-3">
              <p>
                {x.fixed
                  ? "Two fixed rolls per stat. Each eligible piece allows two more."
                  : "Custom roll budget without fixed rolls."}
                　Roll value ×{x.weight}
              </p>
              <button onClick={() => update({ ...build, rolls: {} })}>
                Clear rolls
              </button>
            </div>
          )}
          <div className="overflow-auto">
            <table className="w-full text-right whitespace-nowrap">
              <thead className="text-violet-200">
                <tr>
                  <th className="text-left">Stat</th>
                  {!manual && (
                    <>
                      <th>Fixed</th>
                      <th className="text-center">Assigned / cap</th>
                    </>
                  )}
                  <th>Main</th>
                  <th>Substats</th>
                  <th>Artifact total</th>
                </tr>
              </thead>
              <tbody>
                {substats.map((k) => {
                  const n = build.rolls[k] ?? 0;
                  const adjust = (delta: number) =>
                    update({
                      ...build,
                      rolls: { ...build.rolls, [k]: n + delta },
                    });
                  return (
                    <tr className="border-t border-white/10" key={k}>
                      <td className="text-left py-2 pr-3">{labels[k]}</td>
                      {!manual && (
                        <>
                          <td>{x.fixed}</td>
                          <td>
                            <div className="flex justify-center gap-2 items-center mx-2">
                              <button
                                aria-label={"Remove " + labels[k] + " roll"}
                                className="disabled:opacity-30 !py-0"
                                disabled={!n}
                                onClick={() => adjust(-1)}
                              >
                                −
                              </button>
                              <b className="w-14">
                                {n} / {x.caps[k]}
                              </b>
                              <button
                                aria-label={"Add " + labels[k] + " roll"}
                                className="disabled:opacity-30 !py-0"
                                disabled={!x.remaining || n >= x.caps[k]}
                                onClick={() => adjust(1)}
                              >
                                +
                              </button>
                            </div>
                          </td>
                        </>
                      )}
                      <td className="px-2">
                        {k !== "def" && x.main[k] ? show(k, x.main[k]) : "—"}
                      </td>
                      <td className="px-2">{show(k, x.sub[k])}</td>
                      <td className="text-teal-300">{show(k, x.total[k])}</td>
                    </tr>
                  );
                })}
                {Object.entries(x.main)
                  .filter(([k]) => !substats.includes(k as Substat))
                  .map(([k, v]) => (
                    <tr key={k} className="border-t border-white/10">
                      <td className="text-left py-2" colSpan={manual ? 1 : 3}>
                        {labels[k as Main]}
                      </td>
                      <td className="px-2">{show(k, v)}</td>
                      <td>—</td>
                      <td className="text-teal-300">{show(k, v)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3">
            Manual allocation. The ER check includes the full build. Manual stat
            bonuses below are additional.
          </p>
        </>
      )}
    </section>
  );
}
