# Genshin TC Calculator — Initial Plan

I'd build this as a browser-based theorycrafting application with a standalone TypeScript calculation engine. The most important architectural decision is keeping the calculation engine independent of the UI.

I inspected your existing database, genshin-7.2-with-prerelease.sqlite. It's around 22 MB and already contains character stats, talent parameters, constellations, weapon refinements, and prerelease data. That's a solid starting point.

One thing I noticed is that I couldn't find any artifact tables in the current database schema. We'll need to investigate that later.

## 1. Recommended tech stack

| Layer | Technology | Why |
| --- | --- | --- |
| Language | TypeScript | Type safety for complex calculations and game mechanics |
| Frontend | React | Well suited to interactive character builders and calculators |
| Build tool | Vite | Fast development and simple deployment |
| Styling | Tailwind CSS | Flexible, consistent custom UI |
| UI components | shadcn/ui | Customizable components without locking us into a design |
| State management | Zustand | Lightweight management of builds, teams and configurations |
| Calculation engine | Pure TypeScript | Reusable, testable and independent of React |
| Database | SQLite → generated JSON | Leverages your existing database |
| Local saves | IndexedDB with Dexie | Persistent builds and calculations without accounts |
| Charts | Recharts | Damage distributions and build comparisons |
| Testing | Vitest | Automated verification of damage formulas |
| Hosting | Cloudflare Pages | Simple static deployment |

I'd initially skip a dedicated backend. Everything needed for theorycrafting can run locally in the user's browser.

## 2. How the architecture would work

```mermaid
flowchart TD
    A[(SQLite Database)] --> B[Data Extraction Script]
    B --> C[Versioned JSON Data]
    C --> D[Game Data Layer]
    D --> E[TypeScript Calculation Engine]
    F[Character & Team Builder] --> G[Zustand State]
    G --> E
    G <--> H[(IndexedDB)]
    E --> I[Damage Results]
    I --> J[Tables & Charts]
    I --> K[Build Comparisons]
```
This gives us several advantages.

- Instant recalculation when changing equipment or buffs.
- No server round trips for calculations.
- Minimal hosting costs.
- Potential offline support.
- Easy updates when a new Genshin patch releases.
- Users can save their calculations without registering.

We can introduce a backend later for cloud saves, public calculations, collaboration and user accounts.

## 3. The calculation engine

This is where I'd invest the most engineering effort. Genshin's mechanics can become extremely complicated as we introduce more characters and interactions.

I'd separate the engine into modules like these.

```text
src/
├── engine/
│   ├── stats/
│   ├── damage/
│   ├── reactions/
│   ├── buffs/
│   ├── characters/
│   ├── weapons/
│   ├── artifacts/
│   ├── enemies/
│   ├── teams/
│   └── rotations/
├── data/
├── components/
├── features/
├── stores/
└── types/
```

The engine should eventually support:

- Character and weapon level scaling
- Talent multipliers
- Multiple scaling stats
- Additive and multiplicative buffs
- Conditional passives
- Constellations
- Artifact set effects
- Elemental reactions
- Enemy resistance and defense
- Snapshotting and dynamic buffs
- Rotation damage and DPS
- Average, critical and non-critical damage

I'd also design it to make every calculation inspectable. A theorycrafter should be able to click on a damage number and see exactly how it was calculated, including every contributing buff and multiplier.

That could be one of the strongest features of the application.

## 4. Handling the existing database

I see three viable approaches.
| Approach | Advantages | Disadvantages |
| --- | --- | --- |
| SQLite → JSON | Fast, simple, easy to deploy | Requires a data generation step |
| SQLite via WebAssembly | Direct SQL queries in the browser | Additional runtime complexity |
| Backend API + SQLite | Centralized data management | Server costs and network dependency |

I'd choose SQLite → JSON, with individual files loaded on demand.

```text
data/
├── manifest.json
├── characters/
│   ├── aino.json
│   ├── furina.json
│   └── hutao.json
├── weapons/
├── artifacts/
└── prerelease/
```

The SQLite database remains our source of truth. Whenever you update it, we run a script to regenerate the application data.

There's also an important distinction between game data and game mechanics. Having a passive's description and numerical parameters doesn't automatically tell the calculator when to activate it, who receives the buff or how it stacks. We'll need a system to represent those mechanics explicitly.

## 5. What about performance?

TypeScript should be more than sufficient for ordinary theorycrafting.

If profiling shows that large artifact searches slow the workspace, consider the following options.

- Web Workers for background calculations.
- Rust + WebAssembly for computationally intensive optimization, if benchmarks justify it.

I wouldn't introduce Rust at the beginning.

## 6. Product direction

Build a **theorycrafting workspace with a guided character calculator built in**. A new user can start with a working calculator template. Experienced theorycrafters can start with a blank sheet and assemble their own calculations, assumptions and comparisons.

The first rotation workflow uses explicit assumptions. Users decide which hits react and which effects apply. Keep the engine extensible for a future combat simulator covering timelines, auras, internal cooldowns, energy and buff durations.

## 7. Workspace and sheets

Use the [interactive mockup](docs/mockup/workspace.html) as the desktop interaction reference. Combine a document of movable blocks with spreadsheet-style editing inside tables. Keep the compact dark theme, lavender accents and character portraits.

| Area | Responsibilities |
| --- | --- |
| Left sidebar | Switch sheets and pages, jump to blocks, and browse saved builds, templates and presets. |
| Central workspace | Arrange calculations, edit table cells, and place results beside charts or explanatory notes. |
| Right inspector | Configure the selected item, check final stats and trace a result to its inputs. |

- Add blocks with **Add block** or a slash menu. Support dragging, resizing, duplicating, collapsing and arranging blocks side by side. Include undo and redo.
- Provide character, team, enemy, stats, buffs, individual damage, rotation and comparison blocks. Include variables, formulas, custom tables, charts, text and sections.
- Separate reusable entities, calculations and their visual blocks. Multiple views can reference one build. Removing a stats view leaves its build and dependent calculations intact.
- Recalculate dependent results when inputs change. Let users inspect intermediate values, stat sources, active effects and multipliers for any damage result.
- Save sheets, builds, templates and presets locally with IndexedDB through Dexie. Record the game-data version with each calculation. Support import and export for portability. Public links and cloud collaboration can follow later.

### Builds and artifacts

Select character level, constellation, talents, weapon level and refinement, artifact sets, main stats and an Energy Recharge (ER) target. Show the resulting stats and whether the target is met. Keep enemy level, resistances and special conditions visible as sheet assumptions.

Support three artifact input methods. Users can enter aggregate stats manually, configure individual pieces, or distribute substat rolls. Show artifact contributions separately from final stats. Allow saved builds to be reused and duplicated for alternative scenarios.

### Rotations and buff presets

Each rotation row specifies a character, attack, hit count, reaction or reaction frequency, and buff preset. Derive talent multipliers, scaling and damage type from the selected build. Allow overrides for stacks, field status, enemy state, crit assumptions and custom modifiers. Support repeated attack sequences, row duplication and removal.

Show average damage per hit, row totals, rotation damage, DPS and a damage contribution chart. Divide total damage by a positive user-entered duration in seconds. Expose non-critical, critical and average results in the inspector.

**Buff presets are shared within a sheet.** Assign a preset to one or more attacks. Editing it updates every linked row. Duplicate it before changing an individual buff window. Keep an unbuffed option and support named windows such as Opening, Full and Burst. Distinguish unconditional effects, conditional toggles, stack counts and effects derived from teammates' stats. Document assumed uptime and snapshot behavior.

### Variables and custom formulas

Use named references, searchable autocomplete and clickable input tokens. Show referenced values, live results, validation errors and number, percentage or DPS formatting. Support arithmetic, parentheses and common functions such as SUM, AVG, MIN, MAX, IF and CLAMP through a restricted expression parser. Detect invalid references, division by zero and circular dependencies.

- `Rotation.Damage / Rotation.Seconds` calculates equipped rotation DPS.
- `(Homa.DPS / Bane.DPS - 1) * 100` calculates a percentage gain using the active comparison mode.

## 8. KQMS and custom assumptions

Default to the [KQM Calculation Standard](https://compendium.keqingmains.com/) (KQMS 3.0.0). Offer a clearly labeled custom mode and surface deviations. Distinguish manual allocation under the KQMS budget from a verified optimized result.

| Default | Rule |
| --- | --- |
| Character and weapon | Level 90, base talents 10/10/10 with applicable bonuses. Specify constellation and refinement. |
| Starting state | Full HP and Burst ready unless explicitly overridden. Record passive, buff and reaction assumptions. |
| Enemy | Single target, level 100, 10% universal resistance by default. |
| Five 5-star artifacts | Maximum level, average roll values, 40 total rolls. Two fixed rolls in each of ten substats plus 20 assignable rolls. |
| Assignable cap per stat | Two rolls per piece whose main stat differs from that substat. A CRIT Rate circlet leaves at most eight assignable CRIT Rate rolls, plus two fixed. |
| Mixed rarity | Apply the standard's reduced budget and weighted roll values for 4-star pieces before claiming support. The mockup covers five 5-star pieces only. |

Show fixed and assigned rolls, caps, remaining budget, total bonuses and ER status. Revalidate caps after main-stat changes and flag any rolls needing reassignment. State set stacks, ER requirements and uptime assumptions explicitly.

## 9. Comparisons and optimization

Start with weapons and refinements. Extend comparisons to constellations, artifact choices, teams, rotations, variables and patch versions. Let users choose the reference and rank by DPS or rotation damage. Show absolute results, relative bars and percentage differences.

**Same rolls** holds artifacts constant across weapons. **Optimize per weapon** searches independently for each weapon using the same rotation, enemy, buff assumptions and constraints. Maximize the chosen result subject to the ER target, exact locked roll counts, roll budget and main-stat exclusions.

| Optimization level | Search | Keep fixed |
| --- | --- | --- |
| Substats only | Legal roll distributions | Equipped set and main stats |
| Main stats + substats | Eligible sands, goblets, circlets and legal rolls | Equipped set |
| Full build | Eligible sets, main stats and legal rolls | User restrictions and locked rolls |

Show eligible choices, valid build counts, current and optimized results, gain over the current build and difference from the reference. Explain infeasible combinations and suggest which restrictions to revisit. Never label a fallback result as optimized.

Selecting a result previews its set, main stats, before-and-after rolls and achieved ER. **Equip & apply build** explicitly commits the weapon and artifacts. Until then, rotation results use the equipped build and weapon references use the selected comparison mode.

## 10. Cross-sheet optimization presets

Save named presets in a browser-local library accessible from the sidebar and comparison block. Preview the source sheet and restrictions before applying a preset.

| Save as reusable rules | Keep on the destination sheet |
| --- | --- |
| Optimization level, ER target, eligible sets and main stats, exact locked roll counts | Characters, equipped weapons and artifacts, rotations, buff presets, enemy assumptions and formulas |

**Apply copy** copies the rules into the destination sheet and reruns the search. Changes to the copy mark it as modified and leave the library entry and other sheets unchanged. Allow saving a variant under a unique name and confirming deletion. Deleting a library entry leaves existing copies intact.

A cross-sheet check should save a full-build preset on Hu Tao Vape, apply it to Hu Tao Burst, change the copy and confirm the original is unchanged. Reload to verify local persistence.

## 11. Mockup and production verification

The mockup demonstrates the interaction design with two sample sheets. It stores optimization presets in localStorage. Sheet edits last for the current session. Damage factors are illustrative, support builds are fixed and the optimizer searches a limited selection of sets, stats and weapons. Its rankings are unsuitable as game reference calculations.

For production, verify one hit against a hand calculation before scaling up. Add Vitest cases for roll budgets and caps, locked counts including zero, ER feasibility, independent weapon optimization, preview versus apply, formula updates and preset isolation. Compare optimizer results against exhaustive searches on small fixtures. Confirm the artifact data source and validate individual mechanics before presenting results as accurate.
