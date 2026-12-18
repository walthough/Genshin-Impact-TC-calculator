import { useState } from "react";
import { coefficients, type Transformative } from "./engine/reactionData";
import { resolveEvents, type ReactionEvent } from "./engine/transformative";

const roles = {
  Burning: "Last Pyro or Dendro refresher",
  Swirl: "Anemo trigger",
  Superconduct: "Cryo or Electro trigger",
  "Electro-Charged": "Last qualifying Hydro or Electro applier",
  Bloom: "Core creator",
  Overloaded: "Pyro or Electro trigger",
  Shatter: "Blunt attack on Frozen",
  Hyperbloom: "Electro detonator",
  Burgeon: "Pyro detonator",
};
const levels = [...Array.from({ length: 90 }, (_, i) => i + 1), 95, 100];
const elements = ["Cryo", "Pyro", "Electro", "Hydro"] as const;
const inputStyle =
  "mt-1 w-full rounded-md border border-white/15 bg-[#13141c] p-2 text-white";
export function ReactionPreview() {
  const [name, setName] = useState<Transformative>("Hyperbloom");
  const [level, setLevel] = useState(90);
  const [em, setEm] = useState(500);
  const [bonus, setBonus] = useState(0);
  const [res, setRes] = useState(10);
  const [element, setElement] = useState<(typeof elements)[number]>("Cryo");
  const owner = {
    id: roles[name],
    level,
    em,
    bonuses: { [name]: bonus / 100 },
  };
  const start = { target: "Enemy", time: 0, owner };
  function sample(): ReactionEvent[] {
    switch (name) {
      case "Bloom":
      case "Hyperbloom":
      case "Burgeon": {
        const core: ReactionEvent = {
          ...start,
          type: "core",
          id: "seed",
          trigger: "Hydro",
          owner:
            name === "Bloom" ? owner : { id: "Core creator", em: 0, level: 90 },
        };
        return name === "Bloom"
          ? [
              core,
              { type: "rupture", id: "seed", target: start.target, time: 6 },
            ]
          : [
              core,
              {
                ...start,
                time: 1,
                id: "seed",
                type: "detonate",
                trigger: name === "Hyperbloom" ? "Electro" : "Pyro",
              },
            ];
      }
      case "Burning":
      case "Electro-Charged":
        return [
          {
            ...start,
            type: "refresh",
            name,
            trigger: name === "Burning" ? "Pyro" : "Hydro",
          },
          { type: "tick", time: 1, target: start.target, name },
        ];
      case "Swirl":
        return [{ ...start, type: "swirl", element }];
      default:
        return [
          {
            ...start,
            type: "direct",
            name,
            trigger: name === "Shatter" ? "Physical" : "Electro",
          },
        ];
    }
  }
  const r = res / 100;
  const [packet] = resolveEvents(sample(), {
    Hydro: r,
    Electro: r,
    Pyro: r,
    Physical: r,
    Dendro: r,
    Cryo: r,
  });
  return (
    <section className="mt-5">
      <h2>Transformative reaction calculator</h2>
      <p>
        One landed instance or tick. This example uses its own trigger stats and
        stays separate from Hu Tao’s hit.
      </p>
      <div className="grid gap-3 my-4 grid-cols-2 md:grid-cols-5">
        <label>
          Reaction type
          <select
            value={name}
            onChange={(e) => {
              setName(e.target.value as Transformative);
              setBonus(0);
            }}
          >
            {Object.keys(coefficients).map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          Owner level
          <select value={level} onChange={(e) => setLevel(+e.target.value)}>
            {levels.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
        <label>
          Owner EM
          <input
            className={inputStyle}
            type="number"
            min="0"
            step="any"
            value={em || ""}
            placeholder="0"
            onChange={(e) => setEm(Math.max(0, +e.target.value))}
          />
        </label>
        <label>
          Reaction bonus %
          <input
            className={inputStyle}
            type="number"
            min="0"
            step="any"
            value={bonus || ""}
            placeholder="0"
            onChange={(e) => setBonus(Math.max(0, +e.target.value))}
          />
        </label>
        <label>
          {packet.element} RES %
          <select value={res} onChange={(e) => setRes(+e.target.value)}>
            {Array.from({ length: 201 }, (_, i) => (
              <option key={i} value={i - 100}>
                {i - 100}%
              </option>
            ))}
          </select>
        </label>
        {name === "Swirl" && (
          <label>
            Swirled element
            <select
              value={element}
              onChange={(e) => setElement(e.target.value as typeof element)}
            >
              {elements.map((e) => (
                <option key={e}>{e}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="flex flex-wrap gap-3 justify-between rounded-lg bg-[#15161d] p-4">
        <div>
          <b>{packet.owner}</b>
          <p>
            {packet.coefficient} × {packet.levelMultiplier} × (1 +{" "}
            {(packet.emBonus * 100).toFixed(2)}% from EM + {bonus}%) ×{" "}
            {packet.resMultiplier.toFixed(4)} RES
          </p>
        </div>
        <b className="text-teal-300 text-lg">
          {packet.average.toFixed(2)} {packet.element} DMG
        </b>
      </div>
    </section>
  );
}
