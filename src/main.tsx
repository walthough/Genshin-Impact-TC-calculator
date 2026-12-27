import { KitLibrary } from "./KitLibrary";
import { actions } from "./engine/huTaoKit";
import { Artifacts, initialGear } from "./Artifacts";
import { AdvancedPreview } from "./AdvancedPreview";
import { ReactionPreview } from "./ReactionPreview";
import { useState } from "react";
import { resolveReaction } from "./engine/reactions";
import { createRoot } from "react-dom/client";
import { create } from "zustand";
import { polearms } from "./engine/weaponRules";
import type { Conditions } from "./engine/setEffects";
import { defaults, evaluate, c } from "./data/build";
import manifest from "./data/generated/manifest.json";
import portrait from "./assets/Hutao.png";
import "./style.css";
const training = Array.from({ length: 10 }, (_, i) => "Talent " + (i + 1));
const elapsed = (max: number) => [
  "No trigger",
  ...Array.from({ length: max + 1 }, (_, i) => i + " s ago"),
];
const useBuild = create<typeof defaults>(() => defaults);
const pct = (x: number) => +(x * 100).toFixed(4) + "%";
const levels = (list: readonly { level: number; ascension: number }[]) =>
  list.map((l) => "Lv. " + l.level + " · A" + l.ascension);
function Choice({
  name,
  title,
  options,
  offset = 0,
}: {
  name: keyof typeof defaults;
  title: string;
  options: string[];
  offset?: number;
}) {
  const value = useBuild((s) => s[name]);
  return (
    <label>
      {title}
      <select
        value={value}
        onChange={(e) => useBuild.setState({ [name]: +e.target.value })}
      >
        {options.map((x, i) => (
          <option key={i} value={i + offset}>
            {x}
          </option>
        ))}
      </select>
    </label>
  );
}
const fields = {
  flatHp: "Flat HP",
  hpPct: "HP %",
  flatAtk: "Flat ATK",
  atkPct: "ATK %",
  flatDef: "Flat DEF",
  defPct: "DEF %",
  em: "Elemental Mastery",
  er: "ER %",
  critRate: "CRIT Rate %",
  critDamage: "CRIT DMG %",
};
const modifiers = {
  baseIncrease: "Base DMG increase %",
  flatBonus: "Flat base DMG",
  extraBonus: "Extra DMG bonus %",
  elevation: "Elevation %",
  damageReduction: "Target DMG reduction %",
  resReduction: "RES reduction %",
  defReduction: "DEF reduction %",
  defIgnore: "DEF ignore %",
};
const limits: Partial<Record<keyof typeof defaults, number>> = {
  defReduction: 90,
  defIgnore: 100,
};
function ManualFields({
  title,
  entries,
  help,
}: {
  title: string;
  entries: Partial<Record<keyof typeof defaults, string>>;
  help: string;
}) {
  const s = useBuild();
  return (
    <details className="mt-4">
      <summary className="cursor-pointer text-violet-300">{title}</summary>
      <p className="my-3">{help}</p>
      <div className="grid grid-cols-2 gap-3">
        {(Object.keys(entries) as (keyof typeof defaults)[]).map((key) => (
          <label key={key}>
            {entries[key]}
            <input
              className="mt-1 block w-full rounded-md border border-white/15 bg-[#13141c] p-2 text-white"
              type="number"
              min="0"
              max={limits[key] ?? 1000000}
              step="any"
              placeholder="0"
              value={s[key] || ""}
              onChange={(e) =>
                useBuild.setState({
                  [key]: Math.min(
                    limits[key] ?? 1000000,
                    Math.max(0, +e.target.value),
                  ),
                })
              }
            />
          </label>
        ))}
      </div>
    </details>
  );
}

function BuffControls() {
  const s = useBuild();
  function slider(
    key: "skillAge" | "yelanAge" | "hpPercent",
    title: string,
    max: number,
  ) {
    return (
      <label className="block my-3">
        <span className="flex justify-between">
          {title}
          <b className="text-violet-200">
            {s[key]}
            {key === "hpPercent" ? "%" : " s"}
          </b>
        </span>
        <input
          aria-label={title}
          className="w-full accent-violet-400"
          type="range"
          min={key === "hpPercent" ? 1 : 0}
          max={max}
          value={s[key]}
          onChange={(e) => useBuild.setState({ [key]: Number(e.target.value) })}
        />
      </label>
    );
  }
  return (
    <div className="my-4 rounded-lg bg-[#15161d] p-4">
      <h2>Buffs at evaluation</h2>
      {!!s.skill && slider("skillAge", "Time since skill cast", 18)}
      {slider("hpPercent", "Current HP", 100)}
      <p className="text-xs mb-3">
        At ascension 4, Sanguine Rouge grants 33% Pyro DMG at 50% HP or lower.
      </p>
      {(
        [
          ["hydro", "Hydro Resonance"],
          ["yelan", "Yelan · Adapt With Ease"],
        ] as const
      ).map(([key, title]) => (
        <label
          key={key}
          className="flex cursor-pointer items-center gap-3 py-1"
        >
          <input
            className="size-4 accent-violet-400"
            type="checkbox"
            checked={!!s[key]}
            onChange={(e) =>
              useBuild.setState({ [key]: Number(e.target.checked) })
            }
          />
          {title}
        </label>
      ))}
      {!!s.yelan && slider("yelanAge", "Time since Yelan’s Burst", 15)}
    </div>
  );
}
function QuickenPreview({ level, em }: { level: number; em: number }) {
  const s = useBuild();
  return (
    <details className="mt-4">
      <summary className="cursor-pointer text-violet-300">
        Quicken reference
      </summary>
      <p className="my-3">
        For a separate hit at level {level} with {em} EM against a Quickened
        enemy. These additions come before DMG bonuses, CRIT, DEF and RES. They
        do not affect Hu Tao.
      </p>
      {(["Electro", "Dendro"] as const).map((trigger) => {
        const r = resolveReaction(
          {
            trigger,
            aura: "Quicken",
            em,
            bonuses: {
              Aggravate: s.aggravateBonus / 100,
              Spread: s.spreadBonus / 100,
            },
          },
          level,
        );
        return (
          <div key={trigger} className="py-2">
            <div className="flex justify-between">
              <b>
                {r.name} · {trigger}
              </b>
              <b className="text-teal-300">+{r.additiveReaction.toFixed(2)}</b>
            </div>
            <p>
              {r.coefficient} × {r.levelMultiplier} × (1 + {pct(r.emBonus)} +{" "}
              {pct(r.bonus)})
            </p>
          </div>
        );
      })}
      <ManualFields
        title="Quicken bonuses"
        entries={{ aggravateBonus: "Aggravate %", spreadBonus: "Spread %" }}
        help="Enter reaction-specific bonuses only."
      />
    </details>
  );
}
function App() {
  const [weaponInput, setWeaponInput] = useState<Conditions>({});
  const [gear, setGear] = useState(initialGear);
  const [reset, setReset] = useState(0);
  const s = useBuild(),
    h = evaluate({
      ...s,
      weaponInput,
      artifacts: gear.enabled ? gear.build : undefined,
      erTarget: gear.target,
    }),
    char = c.levels[s.character],
    weapon = h.passive.level,
    w = h.passive.weapon;
  return (
    <main className="max-w-5xl mx-auto px-5 pb-12">
      <header className="flex items-center justify-between py-6 border-b border-white/10">
        <b className="text-lg">
          <span className="text-violet-300">✧</span>　Genshin TC
        </b>
        <span>Game data {manifest.version}</span>
      </header>
      <div className="flex gap-5 items-center my-8">
        <img
          className="size-20 rounded-xl bg-[#713b42]"
          src={portrait}
          alt=""
        />
        <div>
          <h1 className="font-semibold text-2xl">
            Hu Tao · {actions[s.action]}
          </h1>
          <p>
            {h.element} DMG · C{s.constellation}
          </p>
        </div>
        <button
          className="ml-auto"
          onClick={() => {
            useBuild.setState(defaults);
            setGear(initialGear);
            setWeaponInput({});
            setReset(reset + 1);
          }}
        >
          Reset
        </button>
      </div>
      <KitLibrary key={"kits-" + reset} />
      <Artifacts
        key={reset}
        state={gear}
        effects={h.effects}
        set={setGear}
        er={h.stats.total.er}
        met={h.erMet}
        average={h.average}
      />
      <div className="grid gap-5 md:grid-cols-[.85fr_1.15fr]">
        <section>
          <h2>Build</h2>
          <div className="grid grid-cols-2 gap-4">
            <Choice name="action" title="Attack or hit" options={actions} />
            <Choice
              name="constellation"
              title="Constellation"
              options={[
                "C0",
                ...c.kit.constellations.map(
                  (x) => "C" + x.rank + " · " + x.name,
                ),
              ]}
            />
            <Choice
              name="character"
              title={c.name}
              options={levels(c.levels)}
            />
            <Choice
              name="talent"
              title="Normal Attack"
              options={training}
              offset={1}
            />
            <Choice
              name="mastery"
              title="Master of Weaponry"
              options={["No bonus", "Tartaglia (+1 Normal Attack level)"]}
            />
            <label>
              Polearm
              <select
                value={s.polearm}
                onChange={(ev) => {
                  const polearm = Number(ev.target.value),
                    next = polearms[polearm];
                  setWeaponInput({});
                  useBuild.setState({
                    polearm,
                    weapon: Math.min(s.weapon, next.levels.length - 1),
                    rank: next.ranks.length ? s.rank : 1,
                  });
                }}
              >
                {polearms.map((item, i) => (
                  <option key={item.slug} value={i}>
                    {item.name}
                  </option>
                ))}
              </select>
            </label>
            <Choice
              name="weapon"
              title="Weapon level"
              options={levels(w.levels)}
            />
            <Choice
              name="rank"
              title="Refinement"
              options={
                w.ranks.length
                  ? w.ranks.map((x) => "R" + x.rank)
                  : ["No refinement"]
              }
              offset={1}
            />
          </div>
          <hr />
          <section key={w.slug + reset} className="space-y-2 mb-4 text-sm">
            <b>{w.passive_name ?? "No passive"}</b>
            <p>{h.passive.refinement?.description}</p>
            {h.passive.fields.some((f) => f.type === "ages") && (
              <p>
                Enter prior events in seconds before impact, separated by
                commas. The current skill cast is included automatically.
              </p>
            )}
            {h.passive.fields.map((f) => {
              const values = weaponInput[f.key] ?? [];
              function commit(v: number[]) {
                setWeaponInput((old) => ({ ...old, [f.key]: v }));
              }
              return (
                <label className="block" key={f.key}>
                  {f.label}
                  {f.type === "flag" ? (
                    <input
                      type="checkbox"
                      className="ml-2"
                      checked={values[0] === 1}
                      onChange={(ev) => commit([Number(ev.target.checked)])}
                    />
                  ) : (
                    <input
                      className="mt-1 block w-full rounded-md border border-white/15 bg-[#13141c] p-2 text-white"
                      defaultValue={values.join(", ") || f.initial}
                      onKeyDown={(ev) => {
                        if (ev.key === "Enter") ev.currentTarget.blur();
                      }}
                      onBlur={(ev) => {
                        const el = ev.currentTarget,
                          parts = el.value.trim() ? el.value.split(",") : [],
                          nums = parts.map(Number);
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
                            values.join(", ") || String(f.initial ?? "");
                          el.setCustomValidity(
                            "Enter values from 0 to " + (f.max ?? 1e6),
                          );
                          el.reportValidity();
                          return;
                        }
                        el.setCustomValidity("");
                        el.value = nums.join(", ") || String(f.initial ?? "");
                        commit(nums);
                      }}
                      onInput={(ev) => ev.currentTarget.setCustomValidity("")}
                    />
                  )}
                </label>
              );
            })}
            {Object.entries({
              ...h.passive.stats,
              ...h.passive.special,
              ...h.passive.utility,
            })
              .filter(([, n]) => n)
              .map(([k, n]) => (
                <div key={k} className="flex justify-between">
                  <span>{k}</span>
                  <b>
                    {["em", "energy", "allyEnergy"].includes(k) ? n : pct(n)}
                  </b>
                </div>
              ))}
          </section>
          <h2>Talents and unlocks</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Choice
              name="skill"
              title="Guide to Afterlife"
              options={["Off", ...training]}
            />
            <Choice
              name="burst"
              title="Spirit Soother"
              options={training}
              offset={1}
            />
            {s.action === 11 && !s.skill && (
              <Choice
                name="inactiveSkill"
                title="Blood Blossom skill level"
                options={training}
                offset={1}
              />
            )}
            {s.action === 12 && (
              <Choice
                name="targets"
                title="Enemies hit for healing"
                options={["1", "2", "3", "4", "5+"]}
                offset={1}
              />
            )}
            {s.constellation >= 4 && (
              <Choice
                name="markedDefeatAge"
                title="C4 · Marked enemy defeated"
                options={elapsed(15)}
                offset={-1}
              />
            )}
            {s.constellation === 6 && (
              <Choice
                name="c6Age"
                title="C6 · Last successful trigger"
                options={elapsed(10)}
                offset={-1}
              />
            )}
          </div>
          {s.action === 11 && s.constellation >= 2 && (
            <label className="block my-3">
              Max HP when mark applied (0 uses current)
              <input
                className="block w-full rounded-md p-2 bg-[#13141c]"
                type="number"
                min="0"
                value={s.blossomHp}
                onChange={(ev) =>
                  useBuild.setState({
                    blossomHp: Math.max(0, Number(ev.target.value) || 0),
                  })
                }
              />
            </label>
          )}
          <p className="my-3 text-teal-300">
            Effective levels · Normal {h.character.kit.talent("combat1").level} / Skill{" "}
            {h.character.kit.talent("combat2").level} / Burst{" "}
            {h.character.kit.talent("combat3").level}
          </p>
          {h.character.kit.talents.some((t) => t.aboveCap) && (
            <p className="text-amber-300">
              Theoretical build · A{char.ascension} training cap is{" "}
              {h.character.kit.cap} before bonuses.
            </p>
          )}
          {h.character.active && (
            <p>
              Guide to Afterlife · {pct(h.character.skillRate)} Max HP to ATK
            </p>
          )}
          {s.constellation === 6 && (
            <p>
              Use a qualifying HP drop below 25%, lethal hit or 1 HP trigger.
              Cooldown 60 s.
            </p>
          )}
          <details className="my-2">
            <summary className="cursor-pointer">
              Passive and constellation details
            </summary>
            {h.character.kit.talents
              .filter((t) => !t.combat)
              .map((t) => (
                <div key={t.slot} className="py-2">
                  <b>
                    {t.name} · {t.unlocked ? "Unlocked" : "Locked"}
                  </b>
                  <p>{t.description}</p>
                </div>
              ))}
            {c.kit.constellations.map((x) => (
              <div key={x.rank} className="py-2">
                <b>
                  C{x.rank} · {x.name} ·{" "}
                  {h.character.kit.has(x.rank) ? "Unlocked" : "Locked"}
                </b>
                <p>{x.description}</p>
              </div>
            ))}
          </details>
          <BuffControls />
          <Choice
            name="aura"
            title="Enemy aura before hit"
            options={[
              "None",
              "Hydro · Vaporize",
              "Cryo · Melt",
              "Electro · Overloaded",
            ]}
          />
          <ManualFields
            title="Reaction bonuses"
            entries={{
              vaporizeBonus: "Vaporize %",
              meltBonus: "Melt %",
              overloadedBonus: "Overloaded %",
            }}
            help="Only the triggered reaction receives its bonus. Adjust Elemental Mastery under manual stat bonuses."
          />
          <ManualFields
            title="Manual stat bonuses"
            entries={fields}
            help="Enter additional stats only. Use 20 for a 20% bonus."
          />
          <ManualFields
            title="Damage modifiers"
            entries={modifiers}
            help="Apply to this hit only. Base DMG increase scales the talent before flat DMG. DEF reduction caps at 90% and ignore at 100%."
          />
          <hr />
          <h2>Enemy</h2>
          <div className="grid grid-cols-2 gap-4">
            <Choice
              name="enemy"
              title="Level"
              options={Array.from({ length: 120 }, (_, i) => String(i + 1))}
              offset={1}
            />
            <Choice
              name="res"
              title={h.element + " RES (base)"}
              options={Array.from({ length: 201 }, (_, i) => i - 100 + "%")}
              offset={-100}
            />
          </div>
          <hr />
          <p>
            Hu Tao is on field. Enter HP after any skill cost. Manual stats and
            resonance apply at cast and impact. For Burst, use cast time for
            buffs and HP before healing. Team effects are independent
            assumptions. The selected aura applies to this hit only.
          </p>
        </section>
        <section>
          <h2>Damage per hit</h2>
          <div className="mb-3 text-teal-300">
            {s.action === 7 && <div>Stamina cost · {h.character.stamina}</div>}
            {h.character.appliesBlossom && <div>Applies Blood Blossom</div>}
            {s.action === 11 && (
              <div>
                One existing mark · every {h.character.blossomInterval} s for{" "}
                {h.character.blossomDuration} s
                {h.blossomFlat > 0 &&
                  " · C2 +" + h.blossomFlat.toFixed(2) + " base DMG"}
              </div>
            )}
            {s.action === 12 && (
              <div>Healing before overheal · {h.healing.toFixed(2)} HP</div>
            )}
            {h.character.c6 && (
              <div>
                C6 active · +100% CRIT Rate, +200% RES and greatly increased
                interruption resistance
              </div>
            )}
            {h.character.allyBuffs.map((b) => (
              <div key={b.id}>{b.source} · +12% CRIT Rate for allies only</div>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ["Non-crit", h.normal],
                ["Critical", h.critical],
                ["Average", h.average],
              ] as const
            ).map(([label, n]) => (
              <div
                key={label}
                className="rounded-lg bg-[#272834] p-3 last:bg-[#382f50] last:text-violet-200"
              >
                {label}
                <output className="block font-semibold text-lg mt-1">
                  {n.toFixed(2)}
                </output>
              </div>
            ))}
          </div>
          <hr />
          {h.proc && (
            <div className="rounded-lg bg-[#15161d] p-3 mb-4">
              <b>{w.passive_name} · Physical</b>
              <p>
                {pct(h.passive.chance)} chance × {h.proc.average.toFixed(2)}{" "}
                average = +{h.procAverage.toFixed(2)}
              </p>
              <p>
                Average including proc and reactions ·{" "}
                {h.combinedAverage.toFixed(2)}
              </p>
            </div>
          )}
          <h2>Reaction · {h.packet?.name ?? h.reaction?.name}</h2>
          {h.packet ? (
            <div className="rounded-lg bg-[#15161d] p-3">
              <div className="flex justify-between">
                <b>Hu Tao · Pyro packet</b>
                <b className="text-teal-300">+{h.packet.normal.toFixed(2)}</b>
              </div>
              <p>
                {h.packet.coefficient} × {h.packet.levelMultiplier} × (1 +{" "}
                {pct(h.packet.emBonus)} from EM + {pct(h.packet.bonus)} bonus) ×{" "}
                {h.packet.resMultiplier.toFixed(4)} RES
              </p>
              <div className="flex justify-between mt-2">
                <span>Average hit + Overloaded</span>
                <b>{(h.average + h.packet.average).toFixed(2)}</b>
              </div>
            </div>
          ) : h.reaction && h.reaction.coefficient > 0 ? (
            <div className="rounded-lg bg-[#15161d] p-3">
              <div className="flex justify-between">
                <b>
                  {h.element} on {h.reaction.aura}
                </b>
                <b className="text-teal-300">
                  × {h.amplificationMultiplier.toFixed(4)}
                </b>
              </div>
              <p>
                {h.reaction.coefficient} × (1 + {pct(h.reaction.emBonus)} from
                EM + {pct(h.reaction.bonus)} bonus)
              </p>
            </div>
          ) : (
            <p>
              {s.aura
                ? "This reaction needs Pyro. Activate Guide to Afterlife and set elapsed time below 9 seconds."
                : "Choose Hydro, Cryo or Electro for a Pyro hit."}
            </p>
          )}
          <QuickenPreview level={h.level} em={h.stats.total.em} />
          <hr />
          <h2>Buff breakdown</h2>
          <div className="space-y-2">
            <div className="flex justify-between">
              <span>{w.name}</span>
              <b>+{pct(h.bonus)} weapon DMG bonus</b>
            </div>
            {h.buffs.active.map((x) => (
              <div key={x.id} className="flex justify-between gap-2">
                <span>{x.source}</span>
                <b className="text-teal-300">
                  {x.stats
                    ? Object.entries(x.stats)
                        .map(
                          ([k, n]) =>
                            "+" +
                            (["em", "hp", "atk", "def"].includes(k)
                              ? n
                              : pct(n)) +
                            " " +
                            ({
                              em: "EM",
                              hp: "HP",
                              atk: "ATK",
                              def: "DEF",
                              atkPct: "ATK",
                              hpPct: "Max HP",
                              defPct: "DEF",
                              er: "ER",
                              critRate: "CRIT Rate",
                            }[k] ?? k),
                        )
                        .join(" · ")
                    : x.flatAtk
                      ? pct(x.flatAtk) + " ATK as flat DMG"
                      : x.modifiers?.flatBonus
                        ? "+" + x.modifiers.flatBonus + " flat DMG"
                        : x.reactionBonuses
                          ? "+" +
                            pct(x.modifiers?.extraBonus ?? 0) +
                            " DMG · Reaction bonuses"
                          : "+" +
                            pct(x.modifiers?.extraBonus ?? 0) +
                            (x.id === "sanguine" ? " Pyro DMG" : " DMG")}
                </b>
              </div>
            ))}
            {h.buffs.inactive.map((x) => (
              <div key={x.id} className="flex justify-between gap-2">
                <span>{x.source}</span>
                <small>
                  {x.id === "yelan"
                    ? "Burst expired"
                    : x.id === "sanguine" && char.ascension < 4
                      ? "Requires ascension 4"
                      : x.id === "sanguine" && x.reason === "Condition unmet"
                        ? "HP above 50%"
                        : x.reason}
                </small>
              </div>
            ))}
            {s.skill > 0 && h.element === "Physical" && (
              <p>Guide to Afterlife expired at 9 s.</p>
            )}
          </div>
          <hr />
          <h2>Character stats</h2>
          <div className="grid grid-cols-3 gap-3">
            {Object.entries({
              "Max HP": h.stats.total.hp.toFixed(1),
              ATK: h.attack.toFixed(2),
              DEF: h.stats.total.def.toFixed(1),
              EM: h.stats.total.em.toFixed(1),
              ER: pct(h.stats.total.er),
              "Effective CR": pct(h.rate),
            }).map(([k, v]) => (
              <div key={k}>
                <span>{k}</span>
                <b className="block">{v}</b>
              </div>
            ))}
          </div>
          {h.stats.conversions.map((x) => (
            <div key={x.source} className="rounded-lg bg-[#382f50] p-3 mt-4">
              <b>
                {x.source} · +{x.applied.toFixed(2)} ATK
              </b>
              <p>
                {(x.input - (x.threshold ?? 0)).toFixed(3)}{" "}
                {x.from.toUpperCase()} ×{" "}
                {x.from === "er" ? x.rate.toFixed(3) : pct(x.rate)} ={" "}
                {x.raw.toFixed(2)} ATK
              </p>
              {x.limit !== null && (
                <p>
                  ATK cap · {x.limit?.toFixed(2)}{" "}
                  {x.applied < x.raw ? "(capped)" : ""}
                </p>
              )}
            </div>
          ))}
          <hr />
          <h2>Calculation breakdown</h2>
          {Object.entries({
            "Base ATK":
              char.base_atk.toFixed(3) + " + " + weapon.base_atk.toFixed(3),
            "ATK before conversion": h.stats.before.atk.toFixed(3),
            "Talent multiplier": pct(h.talent),
            "Base multiplier": "× " + h.contributions[0].multiplier.toFixed(4),
            "Scaled talent": h.scaled.toFixed(4),
            "Flat base DMG": "+" + h.flatBonus.toFixed(2),
            "Base damage": h.base.toFixed(4),
            [w.name + " · DMG"]: "+" + pct(h.bonus),
            "Matching goblet": pct(h.goblet),
            "Manual DMG bonus": "+" + s.extraBonus + "%",
            "Total DMG bonus": pct(h.totalBonus),
            "Target DMG reduction": "−" + s.damageReduction + "%",
            "DMG multiplier": "× " + h.bonusMultiplier.toFixed(4),
            Elevation: "× " + h.elevationMultiplier.toFixed(4),
            "DEF reduction / ignore":
              pct(h.effectiveDefReduction) + " / " + s.defIgnore + "%",
            "Reaction multiplier": "× " + h.amplificationMultiplier.toFixed(6),
            "Enemy DEF": "× " + h.defense.toFixed(6),
            "Effective RES": pct(h.effectiveResistance),
            [h.element + " RES"]: "× " + h.resMultiplier.toFixed(4),
            "CRIT Rate before cap": pct(h.critRate),
            "CRIT DMG": pct(h.critDamage),
          }).map(([k, v]) => (
            <div key={k} className="flex justify-between gap-2 py-1.5">
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
          <hr />
          <p>Average = non-crit × (1 + CRIT Rate × CRIT DMG)</p>
        </section>
      </div>
      <AdvancedPreview key={"advanced-" + reset} />
      <ReactionPreview key={"reactions-" + reset} />
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
