import { lunarRecipientBonus } from "./engine/ainoC6";
import { useState } from "react";
import {
  contributorDamage,
  directDamage,
  polestar,
  type DirectEvent,
  type GroupEvent,
} from "./engine/advanced";

const names = [
  "Lunar-Charged",
  "Lunar-Bloom",
  "Lunar-Crystallize",
  "Stellar-Conduct",
  "Stellar Swirl",
] as const;
const levels = [...Array.from({ length: 90 }, (_, i) => i + 1), 95, 100];
const numberStyle =
  "mt-1 w-full min-w-0 rounded-md border border-white/15 bg-[#13141c] p-2 text-white";
function Numeric({
  title,
  value,
  set,
  max = 1000000,
}: {
  title: string;
  value: number;
  set: (v: number) => void;
  max?: number;
}) {
  return (
    <label>
      {title}
      <input
        type="number"
        step="any"
        min={0}
        max={max}
        className={numberStyle}
        value={value || ""}
        placeholder="0"
        onChange={(e) =>
          set(Math.max(0, Math.min(max, Number(e.target.value))))
        }
      />
    </label>
  );
}
const initial = [500, 250, 100, 50].map((em, i) => ({
  id: "ABCD"[i],
  level: 90,
  em,
  critRate: 50,
  critDamage: 100,
  baseBonus: 0,
  reactionBonus: 0,
  otherBonus: 0,
  flat: 0,
  elevation: 0,
}));
const bonuses = {
  baseBonus: "Base bonus %",
  reactionBonus: "Reaction bonus %",
  flat: "Flat addition",
  elevation: "Elevation %",
};
const percent = (n: number) => +(100 * n).toFixed(4) + "%";

export function AdvancedPreview() {
  const [name, setName] = useState<(typeof names)[number]>("Lunar-Charged");
  const [mode, setMode] = useState<"direct" | "group">("group");
  const [talent, setTalent] = useState(1000);
  const [res, setRes] = useState(10);
  const [applications, setApplications] = useState(0);
  const [cryo, setCryo] = useState(false);
  const [phase, setPhase] = useState<"initial" | "vortex" | "upgraded">(
    "initial",
  );
  const [count, setCount] = useState(2);
  const [rows, setRows] = useState(initial);
  const [selected, setRecipient] = useState("");
  const [age, setAge] = useState(0);
  const [gleam, setGleam] = useState(false);
  const lunar = name.startsWith("Lunar");
  const directOnly = name === "Lunar-Bloom" || name === "Stellar-Conduct";
  const grouped = mode === "group" && !directOnly;
  const visible = rows.slice(0, grouped ? count : 1);
  const recipient =
    lunar && visible.some((r) => r.id === selected) ? selected : "";
  const contributors = visible.map((r) => ({
    ...r,
    critRate: r.critRate / 100,
    critDamage: r.critDamage / 100,
    baseBonus: r.baseBonus / 100,
    reactionBonus: lunarRecipientBonus(name, r, recipient, age, gleam),
    elevation: r.elevation / 100,
  }));
  const directEvent: DirectEvent =
    name === "Stellar-Conduct"
      ? { name, applications, element: cryo ? "Cryo" : "Electro" }
      : name === "Stellar Swirl"
        ? { name, element: cryo ? "Cryo" : "Anemo" }
        : { name };
  const groupEvent: GroupEvent | null = directOnly
    ? null
    : name === "Stellar Swirl"
      ? { name, phase }
      : { name };
  const group =
    grouped && groupEvent
      ? contributorDamage({
          event: groupEvent,
          contributors,
          resistance: res / 100,
        })
      : null;
  const result =
    group ??
    directDamage({
      event: directEvent,
      stats: contributors[0],
      talent,
      resistance: res / 100,
    });
  function change(
    i: number,
    key: keyof Omit<(typeof initial)[number], "id">,
    value: number,
  ) {
    setRows(rows.map((r, j) => (i === j ? { ...r, [key]: value } : r)));
  }
  return (
    <section className="mt-5">
      <h2>Lunar and Stellar damage</h2>
      <p>
        One eligible hit or reaction instance. These example stats are
        independent of the character build above.
      </p>
      <div className="my-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        <label>
          Damage type
          <select
            value={name}
            onChange={(e) => setName(e.target.value as typeof name)}
          >
            {names.map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Damage source
          <select
            disabled={directOnly}
            value={grouped ? "group" : "direct"}
            onChange={(e) => setMode(e.target.value as typeof mode)}
          >
            <option value="direct">Direct talent</option>
            {!directOnly && <option value="group">Contributors</option>}
          </select>
        </label>
        {grouped ? (
          <label>
            Contributors
            <select value={count} onChange={(e) => setCount(+e.target.value)}>
              {[1, 2, 3, 4].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        ) : (
          <Numeric
            title="Scaled talent amount"
            value={talent}
            set={setTalent}
          />
        )}
        <label>
          Effective {result.element} RES
          <select value={res} onChange={(e) => setRes(+e.target.value)}>
            {Array.from({ length: 201 }, (_, i) => (
              <option key={i} value={i - 100}>
                {i - 100}%
              </option>
            ))}
          </select>
        </label>
        {name === "Stellar-Conduct" && (
          <label>
            Field applications
            <select
              value={applications}
              onChange={(e) => setApplications(+e.target.value)}
            >
              {Array.from({ length: 13 }, (_, i) => (
                <option key={i}>{i}</option>
              ))}
            </select>
          </label>
        )}
        {name === "Stellar Swirl" && grouped ? (
          <label>
            Vortex phase
            <select
              value={phase}
              onChange={(e) => setPhase(e.target.value as typeof phase)}
            >
              <option value="initial">Initial hit</option>
              <option value="vortex">Base explosion</option>
              <option value="upgraded">Upgraded explosion</option>
            </select>
          </label>
        ) : (
          name.startsWith("Stellar") && (
            <label>
              Hit element
              <select
                value={Number(cryo)}
                onChange={(e) => setCryo(!!+e.target.value)}
              >
                <option value="0">
                  {name === "Stellar Swirl" ? "Anemo" : "Electro"}
                </option>
                <option value="1">Cryo</option>
              </select>
            </label>
          )
        )}
      </div>
      {name === "Stellar-Conduct" && (
        <p>
          Active Polestar Field ·{" "}
          {percent(polestar(applications).ordinaryBonus)} ordinary Cryo and
          Electro bonus excluded from this hit.
        </p>
      )}
      <p>
        {grouped
          ? "Enter each eligible character once. Missing ranks contribute zero."
          : "Enter the attacker’s stat × talent coefficient before reaction modifiers."}{" "}
        Only include bonuses eligible for this packet.
      </p>
      {lunar && (
        <div className="my-3 grid gap-3 sm:grid-cols-3">
          <label>
            Aino C6 active recipient
            <select
              className={numberStyle}
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
            >
              <option value="">None / manual total</option>
              {visible.map(({ id }) => (
                <option key={id} value={id}>
                  {grouped ? "Contributor " + id : "Attacker"}
                </option>
              ))}
            </select>
          </label>
          {recipient && (
            <>
              <Numeric
                title="Seconds since Cooler cast"
                value={age}
                set={setAge}
              />
              <label>
                <input
                  type="checkbox"
                  checked={gleam}
                  onChange={(e) => setGleam(e.target.checked)}
                />{" "}
                Ascendant Gleam
              </label>
            </>
          )}
        </div>
      )}
      {visible.map((row, i) => (
        <fieldset key={row.id} className="mt-3 rounded-lg bg-[#15161d] p-3">
          <legend className="px-2 text-violet-300">
            {grouped ? "Contributor " + row.id : "Attacker"}
          </legend>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {grouped && (
              <label>
                Level
                <select
                  value={row.level}
                  onChange={(e) => change(i, "level", +e.target.value)}
                >
                  {levels.map((l) => (
                    <option key={l}>{l}</option>
                  ))}
                </select>
              </label>
            )}
            <Numeric
              title="EM"
              value={row.em}
              set={(v) => change(i, "em", v)}
            />
            <Numeric
              title="CRIT Rate %"
              value={row.critRate}
              set={(v) => change(i, "critRate", v)}
              max={100}
            />
            <Numeric
              title="CRIT DMG %"
              value={row.critDamage}
              set={(v) => change(i, "critDamage", v)}
            />
          </div>
          <details className="mt-2">
            <summary className="cursor-pointer text-violet-300">
              Eligible bonuses
            </summary>
            <div className="mt-2 grid grid-cols-2 md:grid-cols-4 gap-3">
              {(Object.keys(bonuses) as (keyof typeof bonuses)[]).map((k) => {
                const auto = k === "reactionBonus" && recipient === row.id;
                const field = auto ? "otherBonus" : k;
                return (
                  <Numeric
                    key={field}
                    title={
                      auto ? "Reaction bonus excluding Aino C6 %" : bonuses[k]
                    }
                    value={row[field]}
                    set={(v) => change(i, field, v)}
                  />
                );
              })}
            </div>
          </details>
        </fieldset>
      ))}
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        {[
          [group ? "No CRITs" : "Non-crit", result.normal],
          [group ? "All CRITs" : "Critical", result.critical],
          ["Expected damage", result.average],
        ].map(([label, n]) => (
          <div
            key={label}
            className="rounded-lg bg-[#272834] p-3 last:bg-[#382f50]"
          >
            {label}
            <b className="block text-lg">{Number(n).toFixed(2)}</b>
          </div>
        ))}
      </div>
      <p className="my-3">
        {result.element} DMG · ×{result.coefficient} reaction coefficient ·{" "}
        {res}% RES
      </p>
      <details>
        <summary className="cursor-pointer text-violet-300">
          Individual calculations
        </summary>
        {("individuals" in result ? result.individuals : [result]).map(
          (x, i) => (
            <p key={i} className="mt-2">
              {grouped ? rows[i].id : "Attacker"} · ({result.coefficient} ×{" "}
              {x.input} × (1 + {rows[i].baseBonus}%) × (1 + {percent(x.emBonus)}{" "}
              + {percent(contributors[i].reactionBonus)}) + {rows[i].flat}) ×{" "}
              {x.resMultiplier.toFixed(5)} × (1 + {rows[i].elevation}%) ={" "}
              {x.normal.toFixed(2)} before CRIT
            </p>
          ),
        )}
      </details>
      {group && (
        <details className="mt-3" open>
          <summary className="cursor-pointer text-violet-300">
            CRIT outcomes ({group.outcomes.length})
          </summary>
          <p className="my-2">
            Independent rolls. Each row ranks damage after CRIT. ★ marks a
            critical hit.{" "}
            {group.displayCritChance !== null &&
              "Displayed CRIT chance " + percent(group.displayCritChance) + "."}
          </p>
          <div className="overflow-auto">
            <table className="w-full text-right whitespace-nowrap">
              <thead>
                <tr>
                  <th className="text-left">Rank · weight</th>
                  <th>Chance</th>
                  <th>Damage</th>
                  <th>Expected share</th>
                </tr>
              </thead>
              <tbody>
                {group.outcomes.map((o, i) => (
                  <tr key={i} className="border-t border-white/10">
                    <td className="py-2 text-left">
                      {o.ranking
                        .map(
                          (r) =>
                            r.id +
                            (r.crit ? "★" : "") +
                            " × " +
                            percent(r.weight),
                        )
                        .join("　")}
                    </td>
                    <td className="pl-4">{percent(o.probability)}</td>
                    <td className="pl-4">{o.damage.toFixed(2)}</td>
                    <td className="pl-4">
                      {(o.damage * o.probability).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}
