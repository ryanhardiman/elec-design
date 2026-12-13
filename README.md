# AU Electrical Design – Class 1a (Victoria first)

A web app for designing the electrical installation of a new single dwelling (NCC Class 1a) in Australia,
starting with Victoria. It does two jobs:

1. **Reference** – every design calculation with its formula, source clause/table, worked example and gotchas.
2. **Design** – enter a house's loads, boards and circuits and work through the design step by step, each result
   feeding the next, with failures flagged in red and one-tap fixes.

> **Disclaimer.** This is a design aid. It does not replace the electrician's own judgement, the published
> Standards, the NCC, the state's Service & Installation Rules or distributor requirements.

## Status – stages 1–6 complete

| Built | Coming |
|---|---|
| Projects (create, duplicate, export/import JSON), project setup with editions | Hosting with logins and cloud sync (later) |
| Loads by room and by load group | |
| Boards, consumer mains, submains, circuits | |
| Step 1 maximum demand (incl. cooking and EV), step 2 mains/submains, step 3 main switch, step 4 cable sizing with derating, step 5 voltage drop with running totals | |
| Step 6 earth fault loop impedance (Zs vs Zs max, maximum length), step 7 prospective fault current and device kA ratings per board, step 8 earthing (MEC, protective earths) and bonding | |
| Step 9 RCD allocation (circuits needing RCDs, circuits per RCD, I_Δn, lighting spread, EV RCD type), step 10 conduit fill (with grouping cross-check), step 11 NCC lighting power density | |
| Step 12 solar PV (cold string V_oc, hot V_mp, current factor, array/inverter ratio, DC voltage drop, AC voltage rise to the point of supply, export limit), battery (DC current, cable and device, DC fault rating, backup time, AS/NZS 5139 checklist) and hot water (boost element, controlled load); step 13 phase balance (MD per phase, imbalance, neutral current, suggested moves) | |
| Completion tests (Testing tab): R_phe measured vs calculated, loop impedance corrected to operating temperature, IR, polarity, connections, RCD trip times, MEC continuity – included in the PDF | |
| Re-check: accept a design to save its results and the data used; after a new edition or corrected values, the project and project list show “needs re-check” and the Re-check tab lists the tables, checks and values that changed. “Start a new edition” on any table copies the current values and keeps the old edition in history | |
| PDF design report: company details and logo, summary, items to resolve, circuit schedule, calculations (optional full working), Standards data used with editions, disclaimer, signature block | |
| Circuit schedule (printable) incl. kA, RCD, earth size, Zs and Zs max; reference library, quick-reference sheet, 18 quick calculators | |
| Standards data screens: paste from spreadsheet, edition, verified status, checklist | |
| Training data pack (illustrative values) and example house | |
| States: Victoria (active) and New South Wales (template, rule tables blank) – see [docs/adding-a-state.md](docs/adding-a-state.md) | NSW review against the current NSW SIR |

## Running it

Needs Node.js 20 or later.

```bash
npm install
npm run dev        # development server at http://localhost:5173
npm test           # unit tests
npm run build      # production build into dist/ (static files – any web host)
npm run preview    # serve the production build locally
```

The app is a Progressive Web App: open it on a phone and "Add to Home Screen" to use it offline on site.
Projects and entered data are stored in the browser on that device (IndexedDB). Use **Export** to keep records.

## Tech stack (and why)

- **TypeScript** throughout – one language, types catch unit and shape mistakes.
- **React + Vite** UI, **Tailwind** for mobile-first layout, **vite-plugin-pwa** for offline use.
- **Dexie** (IndexedDB) for local storage – no server to maintain. All storage goes through `src/store/`, so a
  hosted backend with logins can be added later without changing the engine or screens.
- **Vitest** for tests. **react-markdown** renders the reference library straight from `docs/`.

## Folder layout

```
docs/
  calculations-reference.md   The calculations reference – source of the library and the tests
  architecture-and-plan.md    Architecture, data model, screens, build plan, decisions
src/
  engine/        Pure calculation code. No UI, storage or browser imports (a test enforces this).
    calcs/       One file per calculation (md.ts, ccc.ts, vd.ts, ev.ts)
    pipeline.ts  Runs the design steps in order
    project.ts   Project data model
    examples/    The example house used by the tests and the demo project
  data/
    tables.ts    Table DEFINITIONS (columns and rows to fill) – no Standards values
    catalogue.ts Cable types, installation methods etc. (names only)
    training/    Training pack: illustrative values, NOT from any Standard, NOT FOR DESIGN
    private/     Your licensed table values as JSON (git-ignored, never published)
    resolve.ts   Picks the values each calculation uses
    paste.ts     Spreadsheet paste parser
  store/         Local storage, import/export
  ui/            Screens and components
tests/           Unit tests (engine, data, architecture boundary)
```

## Standards data – how it works

Australian Standards are copyrighted, so **no table values from them are in the source code**. Each table is
defined (columns and rows) in `src/data/tables.ts` and ships empty, marked *Not entered*.

Values are resolved in this order: **entered on this device → built-in private pack → not entered**.
A calculation that needs a missing value stops and says exactly which table to fill in. Every result lists the
table values it used, with the edition and status (not entered / entered / verified / training).

### Entering or updating a table

1. Open **Data** in the app. The checklist shows every table still to do and which calculations use it.
2. Open a table. Optionally download the blank template (tab-separated) to line your spreadsheet up.
3. Copy the cells from your spreadsheet and paste them into the box. Check the preview for blanks or bad values,
   then **Use these values**.
4. Enter the **edition** the values came from (e.g. `AS/NZS 3008.1.1:2017 + A2`) and save.
5. After checking against the Standard, **Save and mark verified**.

### Building your data into the app

Export from the Data screen and put the JSON file(s) in `src/data/private/`, then rebuild. These files are
git-ignored. They are covered by your own licence: before a hosted version is shared with other people, get a
licence from Standards Australia to distribute the values, or have each account enter its own.

### When a new edition is published

Enter the new edition's values on the same tables (record the new edition). Projects record the editions they
were designed to (Setup → Editions used); stage 5 adds a re-check screen that shows what changed.

### Training mode

The training pack holds the illustrative (‡ITV) values from the worked examples in `docs/`. It lets you try the
app and it is what the unit tests run against. Anything using it shows a **TRAINING DATA – NOT FOR DESIGN** banner.

## Adding a calculation

1. Write its section in `docs/calculations-reference.md` with an anchor `<a id="calc.your-id"></a>` and the six
   headings (Purpose, Source, Formula, Limits/table values, Worked example, Common mistakes). It appears in the
   library automatically.
2. If it needs table values, add a `TableDef` to `src/data/tables.ts` (and illustrative values to the training pack
   if the worked example needs them).
3. Add `src/engine/calcs/your-id.ts`: a pure function `(ctx, input) => CalcResult` using `Builder` to record
   working lines, table lookups (`b.value(...)`), flags and fixes.
4. Add the step to `STEP_DEFS` and `runDesign` in `src/engine/pipeline.ts` if it is part of the design workflow.
5. Add a quick calculator form in `src/ui/screens/QuickCalcs.tsx`.
6. Add tests in `tests/engine/` using the worked example and `trainingCtx()`.

## Adding another state

States are data. Add an entry to `JURISDICTIONS` in `src/data/jurisdictions.ts` (name, Service and Installation
Rules, regulator, certificate, distributors). The rule tables `<STATE>.RULES` and `<STATE>.DNSP.<id>` are generated
from it, and the Setup screen, quick calculators, references and report pick the state up automatically. The engine
reads rules through `Builder.rule()`, which checks the distributor table first, then the state table. New South Wales
is included as a worked template. The full steps are in [docs/adding-a-state.md](docs/adding-a-state.md).
