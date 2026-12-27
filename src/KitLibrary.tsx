import { useState } from "react";
import { resolveKit, type Kit } from "./engine/talents";
import { CharacterCombat } from "./CharacterCombat";
import catalogUrl from "./data/generated/kits.json?url";

export function KitLibrary() {
  const [kits, setKits] = useState<Kit[]>([]),
    [error, setError] = useState(false);
  const [slug, select] = useState("hutao"),
    [ascension, ascend] = useState(6),
    [constellation, unlock] = useState(0);
  const [trained, train] = useState<Record<string, number>>({});
  async function load() {
    if (kits.length) return;
    try {
      setError(false);
      const response = await fetch(catalogUrl);
      if (!response.ok) throw Error();
      setKits(await response.json());
    } catch {
      setError(true);
    }
  }
  const kit = kits.find((x) => x.slug === slug);
  const [mastery, setMastery] = useState(false);
  const progression = { ascension, constellation, trained, tartaglia: mastery };
  const state = kit && resolveKit(kit, progression);
  return (
    <details
      className="my-5 rounded-xl border border-white/10 bg-[#1c1d26] p-5"
      onToggle={(ev) => {
        if (ev.currentTarget.open) void load();
      }}
    >
      <summary className="cursor-pointer font-semibold">
        Character talent reference
      </summary>
      <p className="my-3">
        Inspect talent scaling, unlocks, and available combat previews independently of the Hu Tao build.
      </p>
      {error ? (
        <button onClick={load}>Retry loading kits</button>
      ) : !kit || !state ? (
        <p>Loading talents…</p>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <label>
              Reference character
              <select
                value={slug}
                onChange={(ev) => {
                  select(ev.target.value);
                  train({});
                  setMastery(false);
                  unlock(0);
                }}
              >
                {kits.map((x) => (
                  <option key={x.slug} value={x.slug}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Reference ascension
              <select
                value={ascension}
                onChange={(ev) => ascend(+ev.target.value)}
              >
                {Array.from({ length: 7 }, (_, i) => (
                  <option key={i} value={i}>
                    A{i}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Reference constellation
              <select
                value={constellation}
                onChange={(ev) => unlock(+ev.target.value)}
              >
                {Array.from(
                  {
                    length: slug === "aloy" ? 1 : kit.constellations.length + 1,
                  },
                  (_, i) => (
                    <option key={i} value={i}>
                      C{i}
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>
          {slug !== "tartaglia" && kit.talents.some(t => t.slot === "combat1") && (
            <label>
              <input type="checkbox" checked={mastery} onChange={ev => setMastery(ev.target.checked)} />
              {" "}Tartaglia in party (+1 Normal Attack level)
            </label>
          )}
          <div className="grid gap-3 my-4 md:grid-cols-3">
            {state.talents
              .filter((t) => t.combat)
              .map((t) => (
                <div key={t.slot} className="rounded-lg bg-[#15161d] p-3">
                  <label>
                    {t.name}
                    <select
                      value={t.trained}
                      onChange={(ev) =>
                        train({ ...trained, [t.slot]: +ev.target.value })
                      }
                    >
                      {Array.from({ length: 10 }, (_, i) => (
                        <option key={i} value={i + 1}>
                          Level {i + 1}
                        </option>
                      ))}
                    </select>
                  </label>
                  <p className="my-2 text-teal-300">
                    Effective Lv. {t.level}
                    {t.boost > 0 && " (+3)"}
                  </p>
                  {t.aboveCap && (
                    <p className="text-amber-300">
                      Above A{ascension} training cap of {state.cap}
                    </p>
                  )}
                  <details>
                    <summary className="cursor-pointer">Description</summary>
                    <p className="whitespace-pre-line">{t.description}</p>
                  </details>
                  {t.rows.map((r, i) => (
                    <div key={i} className="border-t border-white/10 py-2">
                      <span>{r.label}</span>
                      <div>{r.value}</div>
                    </div>
                  ))}
                </div>
              ))}
          </div>
          <CharacterCombat key={kit.slug} kit={kit} progression={progression} />
          {state.talents
            .filter((t) => !t.combat)
            .map((t) => (
              <details key={t.slot} className="py-2">
                <summary className="cursor-pointer">
                  {t.name} · {t.ascension ? "A" + t.ascension : "Innate"} ·{" "}
                  {t.unlocked ? "Unlocked" : "Locked"}
                </summary>
                <p className="whitespace-pre-line">{t.description}</p>
                {t.rows.map((r, i) => (
                  <p key={i}>
                    {r.label} · {r.value}
                  </p>
                ))}
              </details>
            ))}
          {kit.constellations.map((x) => (
            <details key={x.rank} className="py-2">
              <summary className="cursor-pointer">
                C{x.rank} · {x.name} ·{" "}
                {state.has(x.rank) ? "Unlocked" : "Locked"}
              </summary>
              <p className="whitespace-pre-line">{x.description}</p>
            </details>
          ))}
        </>
      )}
    </details>
  );
}
