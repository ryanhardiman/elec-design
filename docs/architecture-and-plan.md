# Architecture, Data Model, Screens and Build Plan

Companion to `calculations-reference.md`. Nothing here is built yet; this is the plan for review.

---

## 1. Recommended tech stack

| Layer | Choice | Why |
|---|---|---|
| Language | **TypeScript** everywhere | One language for the engine, UI and tests. Types catch unit and data-shape mistakes (A vs kW, mm² vs mm) at compile time. |
| Calculation engine | Plain TypeScript module, **no UI or browser dependencies** | Pure functions are easy to test, can later run on a server, in a CLI or in a native app unchanged. |
| UI | **React + Vite** | Mainstream, well documented, quick builds; easy to find help or a contractor later. |
| Styling | Tailwind CSS (mobile-first) | Responsive phone/desktop layouts without a custom CSS system to maintain. |
| Offline / on-site | **PWA** (service worker via `vite-plugin-pwa`) | Installs on a phone home screen, works with no signal in a slab-stage house. |
| Storage | **IndexedDB via Dexie**, local-first; JSON export/import | No server, accounts or hosting costs to maintain. Projects and standards data live on the device; export files are the records and templates. A sync backend can be added later without changing the engine. |
| Validation | **Zod** schemas | One schema validates standards data files, imported projects and form input. |
| Reference library | The `calculations-reference.md` file, parsed at build time (`remark`) | One source: edit the markdown, the library updates. KaTeX for formulas. |
| PDF report | Print-optimised HTML page + browser "Save as PDF" (Stage 3); `pdfmake` only if exact pagination is needed later | Zero extra infrastructure; the report page is also viewable on screen. |
| Tests | **Vitest** (engine, data), Playwright for a few end-to-end checks | Fast, same config as Vite. |
| Hosting | Any static host (Netlify, Cloudflare Pages, GitHub Pages) or just run locally | Static files only. |

One repository, folder boundaries enforced by an ESLint rule (`engine/` may not import from `ui/`):

```
au-elec-design/
  docs/                      calculations-reference.md, architecture-and-plan.md
  src/
    engine/                  pure calculation functions + registry (no React)
      calcs/                 one file per calculation: md.ts, vd.ts, ccc.ts …
      pipeline.ts            runs the 13 design steps in order, passing results forward
      working.ts             "show the working" trace builder
      units.ts               unit helpers
    data/
      schema/                Zod schemas for every table type
      standards/             JSON tables per standard + edition (shipped as placeholders)
        AS3000/2018/…        e.g. TC1.json, TB1.json, T5_1.json
        AS3008_1_1/2017/…
      jurisdictions/
        VIC/                 rules.json + distributors/{citipower,powercor,ue,jemena,ausnet}.json
        _template/           copy to add NSW, QLD …
      resolve.ts             base → state → distributor → project override
    ui/                      React screens and components
    store/                   Dexie DB, export/import
  tests/
    fixtures/                <calc-id>.itv.json from the worked examples
    engine/                  one test file per calc
  README.md
```

---

## 2. Architecture

```
            ┌───────────────────────── UI (React, PWA) ──────────────────────────┐
            │ Projects · Loads · Circuits · Design steps · Report · Library ·    │
            │ Quick calcs · Standards data manager                               │
            └───────────────▲──────────────────────────────┬────────────────────┘
                            │ results + working + flags    │ inputs
            ┌───────────────┴──────────────────────────────▼────────────────────┐
            │ ENGINE (pure TS)                                                   │
            │  Calc registry ──► each Calc: (inputs, ctx) → CalcResult           │
            │  Pipeline: MD → mains → protection → CCC → VD → EFLI → PFC →       │
            │            earthing → RCD → conduit → NCC → PV → phase balance     │
            └───────────────▲───────────────────────────────────────────────────┘
                            │ ctx = resolved data + rules + editions
            ┌───────────────┴───────────────────────────────────────────────────┐
            │ DATA LAYER                                                         │
            │  Standards tables (per edition, with status) + Jurisdiction packs  │
            │  (VIC + DNSP) + user overrides      ──► resolve.ts                │
            └───────────────────────────────────────────────────────────────────┘
```

Key rules:

1. **Every calculation is a pure function** `run(inputs, ctx) → CalcResult`. No hidden state, no table values in code.
2. **Every result carries its working**: formula, substituted values, table lookups (with table ID, edition and
   verification status), result, pass/fail flags with explanation and suggested fixes, and references.
3. **A result that used placeholder data is marked "unverified data"** in the UI and report. The app never hides it.
4. **Jurisdiction packs** hold the state/DNSP rules (single-phase limit, fault level, export limit, controlled
   load, consumer mains minimums). Adding NSW = copying `_template/` and filling it in; no engine change.
5. **Projects pin editions.** Each project stores which edition of each standard and which data version it
   used, so it can be re-run later and differences shown when the data or edition changes.

### Calculation module contract

```ts
interface CalcDefinition<I, O> {
  id: string;                       // 'calc.vd' – matches the reference anchor
  title: string;
  version: string;                  // bump when formula logic changes
  inputSchema: ZodSchema<I>;        // also drives the quick-calculator form
  requiredData: DataKey[];          // e.g. ['AS3008.T40_42.vc']
  run(input: I, ctx: CalcContext): CalcResult<O>;
}

interface CalcResult<O> {
  calcId: string;
  outputs: O;
  working: WorkingLine[];           // ordered steps: text, formula, substitution, value, unit
  lookups: DataLookup[];            // table key, row, value, edition, status
  flags: Flag[];                    // severity: fail | warn | info; message; why; fixes[]
  references: ClauseRef[];          // standard, edition, clause/table, "verify" note
}
```

Adding a calculation = (1) write its section in the reference markdown, (2) add `src/engine/calcs/<id>.ts`,
(3) register it, (4) add its data keys to the schema/placeholder files, (5) add a fixture + test. The quick
calculator and library entry then appear automatically.

---

## 3. Data model

### 3.1 Standards data

```ts
type DataStatus = 'placeholder' | 'entered' | 'verified';

interface StandardEdition {
  standardId: 'AS3000' | 'AS3008_1_1' | 'AS3017' | 'AS4777_1' | 'AS5033' | 'AS5139' | 'NCC' | 'VIC_SIR' | string;
  edition: string;                  // '2018'
  amendments: string[];             // ['A1', 'A2']
  title: string;
}

interface DataTable {
  key: string;                      // 'AS3008.T40_42.vc'
  standardId: string;
  edition: string;
  source: string;                   // 'Table 42' – where it comes from
  description: string;
  schemaId: string;                 // which Zod row schema applies
  rows: Record<string, unknown>[];  // e.g. { cable:'TPS', size:2.5, cores:2, temp:75, vc_1ph: null }
  status: DataStatus;               // per table…
  rowStatus?: DataStatus[];         // …and optionally per row
  enteredBy?: string; enteredAt?: string;
  verifiedBy?: string; verifiedAt?: string;
  notes?: string;
  dependsOn: ('edition' | 'distributor')[];
}
```

### 3.2 Jurisdiction packs

```ts
interface JurisdictionPack {
  state: 'VIC' | 'NSW' | …;
  sirEdition: string;
  rules: Record<string, RuleValue>;            // e.g. 'single_phase_max_A', 'vd_limit_pct'
  distributors: DistributorPack[];
}
interface DistributorPack {
  id: 'citipower' | 'powercor' | 'united_energy' | 'jemena' | 'ausnet';
  name: string;
  overrides: Record<string, RuleValue>;       // fault level, export limit, controlled load, min mains size
  documentRefs: string[];                     // their technical standard + version
}
interface RuleValue { value: number | string | boolean | null; unit?: string; status: DataStatus; source: string; }
```

### 3.3 Projects

```ts
interface Project {
  id: string; schemaVersion: number;
  client: { name: string; contact?: string };
  site: { address: string; suburb: string; postcode: string; state: 'VIC' };
  distributorId: string;
  supply: { phases: 1 | 3; voltage: 230 | 400; service: 'overhead' | 'underground';  // default 'overhead'
            pointOfSupply: 'attachment' | 'pit' | 'pole' | 'other';  // default 'attachment'
            msbLocation: 'external_wall_meter_panel' | 'other';  // default 'external_wall_meter_panel'
            serviceFuseA?: number; faultLevelkA?: number };
  editions: Record<string, string>;            // standardId → edition used
  dataSnapshotHash: string;                    // detects later data changes
  building: { classification: '1a'; floorAreas: { interior: number; outdoor: number; class10a: number } };
  rooms: Room[];
  loads: Load[];
  boards: Board[];                             // MSB, sub-boards
  sections: CableSection[];                    // consumer mains, submains
  circuits: Circuit[];
  pv?: PvSystem; battery?: Battery;
  settings: { vdSplit: { mains: number; submains: number; final: number }; socketLoadModel: 'end' | 'distributed' };
              // defaults: vdSplit 1 / 1.5 / 2.5 %; socketLoadModel 'end' (conservative)
  overrides: Override[];                       // manual values with reason + who
  results?: PipelineResult;                    // cached; always recomputable
  notes: string;
}

interface Load {
  id: string; roomId?: string; group: LoadGroup;   // 'lighting' | 'socket10' | 'socket15' | 'oven' | 'cooktop' | 'range'
                                                    // | 'hws_storage' | 'hws_heatpump' | 'hws_instant' | 'ac' | 'heating'
                                                    // | 'pool' | 'spa' | 'ev' | 'battery_charge' | 'other_fixed'
  description: string; quantity: number; powerW?: number; currentA?: number;
  phase?: 'L1' | 'L2' | 'L3' | '3P'; circuitId?: string;
  controlledLoad?: boolean; managed?: { dlm: boolean; allowanceA?: number };
}

interface Circuit {
  id: string; boardId: string; number: string; description: string;
  designCurrentA?: number;                        // derived from loads unless overridden
  device: { type: 'MCB' | 'RCBO' | 'fuse'; curve?: 'B' | 'C' | 'D'; ratingA: number; breakingkA: number };
  rcdGroupId?: string; rcdType?: 'AC' | 'A' | 'F' | 'B';
  cable: { type: string; insulationTempC: 75 | 90 | 110; activeMm2: number; earthMm2: number; cores: number };
  route: { lengthM: number; method: string; ambientC: number; grouping: number; insulation: 'none' | 'partial' | 'full'; buried?: { depthM: number; soilKmW: number } };
  conduit?: { sizeMm: number; idMm: number; sharedWith: string[] };
  phase: 'L1' | 'L2' | 'L3' | '3P';
}
interface Board { id: string; name: string; fedBySectionId?: string; location: string }
interface CableSection { id: string; kind: 'consumer_mains' | 'submain'; fromBoardId?: string; toBoardId: string; /* cable + route as Circuit */ }
```

### 3.4 Results

`PipelineResult` = ordered list of `CalcResult` per step and per circuit, plus a summary: overall pass/fail,
count of fails/warnings, count of results that used unverified data, and the data snapshot hash.

---

## 4. Screens

| # | Screen | What it does |
|---|---|---|
| 1 | **Home / Projects** | List, search, create, duplicate, delete projects; open templates; import/export JSON. Banner showing how many standards tables are still placeholders. |
| 2 | **Project setup** | Client, address, state, distributor, supply type, point of supply, service fuse and fault level (prefilled from the DNSP pack, editable), editions of each standard, VD budget split. |
| 3 | **Loads** | Two views of the same data: *by room* (add room → add lights, GPOs, appliances) and *by load group* (totals for Table C1). Quick-add presets (oven, cooktop, heat pump HWS, ducted AC, EV charger, pool pump). |
| 4 | **Boards & mains** | Define MSB and sub-boards, consumer mains and submains: cable, route length, installation method. |
| 5 | **Circuits** | Create circuits, assign loads to circuits and phases, set device, cable and route/derating conditions. Auto-suggest a starting cable and device per circuit. |
| 6 | **Design steps (stepper)** | 13 steps in order. Each step page shows inputs used, the working line by line, results, red/amber flags with reason and suggested fix (one tap to apply, e.g. "upsize to 4 mm²"), clause references, and a link to the library entry. Changing anything re-runs downstream steps. |
| 7 | **Design summary** | All fails/warnings in one list, jumping to the step; running VD per board; "unverified data used" list. |
| 8 | **Circuit schedule** | Switchboard schedule per board (circuit no., description, device, RCD, cable, length, VD, Z_s). Printable, and a label-friendly version for the board door. |
| 9 | **Design report** | Print/PDF view: cover, disclaimer, project details, editions and data status, every input, formula, substitution, result and clause per step, schedule, flags, sign-off block. |
| 10 | **Reference library** | Searchable list of calculations; each entry shows purpose, source, formula, limits (data keys show the current value and status), worked example, gotchas, and an "Open quick calculator" button. |
| 11 | **Quick calculators** | One form per calculation for one-off site jobs; shows the working. Optional "save to a project". |
| 12 | **Quick reference sheet** | One-page summary of every formula and limit (printable). |
| 13 | **Standards data manager** | Tables grouped by standard and edition; status badges (placeholder/entered/verified); table editor with paste-from-spreadsheet; mark verified (name/date); export/import data packs; add a new edition by cloning. |
| 14 | **Data checklist** | The "what still needs checking" screen: every placeholder and unverified table, which calculations depend on it, and which projects used it. |
| 15 | **Jurisdiction & distributor rules** | View/edit VIC SIR rules and each DNSP's overrides; template for adding a state. |
| 16 | **Re-check project** | When data/edition changed since a project was calculated: re-run and show a diff of results. |
| 17 | **Settings & About** | The report author's own details (company name, logo, licence number, REC number), default editions, units display, full disclaimer (also shown on first run and on every report). |

Mobile: bottom tab bar (Projects · Design · Library · Calcs · Data); step pages are single-column cards;
schedules scroll horizontally with a sticky circuit-number column.

---

## 5. Staged build plan

Each stage ends with a usable app, passing tests and an updated README.

**Stage 1 – Minimum working version (MD, cable sizing, voltage drop)**
- Project skeleton (Vite, React, TS, Tailwind, Vitest, ESLint boundary rule, PWA shell).
- Data layer: schemas, placeholder files for Table C1, AS/NZS 3008 ratings/derating/V_c/R tables, VIC SIR single-phase limit; data manager screen (view/edit/status) and data checklist.
- Engine: `calc.md`, `calc.cooking`, `calc.ccc`, `calc.vd` (both methods, running total), `calc.ev` (MD part); working trace; flags with fixes.
- UI: projects, project setup, loads (by room and by group), boards & mains, circuits, design steps 1, 2 (capacity only), 4, 5; disclaimer.
- Reference library for these entries (from the markdown) + quick calculators for them.
- JSON export/import of projects and data packs.
- Tests: every worked example for these calcs.

**Stage 2 – Protection and earthing**
- `calc.protection`, full `calc.mains`, `calc.efli`, `calc.pfc`, `calc.earthing`, `calc.bonding`; DNSP packs for all five Victorian distributors (placeholders); steps 3, 6, 7, 8.

**Stage 3 – Outputs**
- `calc.rcd`, `calc.conduit`, `calc.ncc-lighting`; steps 9–11; circuit schedule; printable report/PDF; quick reference sheet; summary screen.

**Stage 4 – Renewables, EV and three phase**
- `calc.pv`, `calc.battery`, `calc.hot-water` (controlled load), `calc.phase-balance`; steps 12–13; three-phase project support throughout.

**Stage 5 – Verification and re-checking**
- `calc.verification` with a test-results entry sheet (measured vs calculated); re-check project screen with diffs; edition cloning.

**Stage 6 – Other states**
- Jurisdiction template, a worked example of adding a second state (e.g. NSW Service and Installation Rules), docs.

---

## 6. Testing approach

- **ITV fixture tests:** each worked example's ‡ITV values are injected as test data, so formula logic is tested without any copyrighted values in the repo.
- **Golden tests (optional, private):** once you fill the data layer, a script records your verified examples as extra fixtures kept out of any public repository.
- **Property checks:** e.g. VD increases with length; derating never increases I_z; table method = formula method where V_c = 2R.
- **Data validation tests:** every data file must parse against its schema; placeholders must be `null` with status `placeholder`, never a made-up number.

---

## 7. Decisions recorded (from review)

| # | Decision |
|---|---|
| Standards held | None yet. App ships with placeholders; an optional, clearly watermarked "training data" pack (the ‡ITV values) lets the app be tried before buying Standards. Reports made with it are stamped NOT FOR DESIGN. |
| Distributors | Powercor and CitiPower first (other Victorian DNSPs as empty templates). |
| Default supply | Overhead service, point of supply at the point of attachment, combined meter panel and main switchboard on the external wall. Underground selectable. |
| Cable types / methods | TPS (V-75/V-90), single-core double-insulated and XLPE (X-90) mains/submains as the first tables to fill. |
| VD budget split | 1 % consumer mains / 1.5 % submains / 2.5 % final subcircuits (user-editable). Exceeding a share = amber warning; exceeding 5 % total = red fail. |
| Socket-outlet VD | Conservative: full design current at the far end (distributed option available). |
| Storage | Local (on-device) storage plus JSON export/import. No cloud sync for now. |
| Report details | Each user enters their own company name, logo, electrician licence number and REC (Registered Electrical Contractor) number in Settings; these print on the report cover and sign-off block. |
| Hosting | Build local-first now (runs on a computer or any free static host for testing). Later: a proper website with logins. To make that easy, all storage goes through one `ProjectStore` / `DataStore` interface, so a hosted backend with accounts (e.g. a managed auth + database service) can be added without touching the engine or screens. |
| Standards data source | When a stage needs a table, Claude asks for it by name and edition; the user pastes it from their own licensed copy. It is stored as a built-in data pack, kept in a private data folder (never in a public repository). Every table records its source (standard, edition, amendment, table number, who entered it, date). Every result, library entry and report that uses it shows a notice: which edition the values came from, and that the user must confirm it is still the current edition before relying on it. Before the hosted version shares these values with other accounts, the owner should get a distribution licence from Standards Australia; until then the built-in pack is for the owner's own use, and other accounts can paste their own. |
| Table data entry | Paste from a spreadsheet: each table screen accepts a pasted block (tab-separated, as Excel/Google Sheets copy it), previews it against the table's expected columns, flags blanks or non-numbers, then saves with status 'entered'. A blank spreadsheet template can be downloaded for each table so the columns line up. |

---

## 8. As built – stage 1 notes

- State and distributor rules are stored as ordinary data tables (`VIC.RULES`, `VIC.DNSP.<id>`) rather than a separate `jurisdictions/` folder, so they use the same paste, edition and verification screens.
- Table definitions (`src/data/tables.ts`) are separate from table values (entered on the device, the private pack in `src/data/private/`, or the training pack).
- The reference library is generated from `docs/calculations-reference.md` at build time.
- Stage 1 had a printable circuit schedule; the PDF design report was added in stage 3.

### Stage 2 and 3 notes

- Steps 3 and 6–11 are built. RCD protection is modelled two ways: an RCBO on the circuit (its own I_Δn and RCD type), or an MCB circuit assigned to a shared RCD on the same board (Boards tab).
- Which circuit categories need RCD protection is a data table (`AS3000.RCD_REQ`), not code, so it follows the edition you enter.
- Conduit fill counts each core of single-core circuits (plus the earth) and takes flat TPS as width × height. A conduit holding several circuits is cross-checked against each circuit's grouping, with a one-tap fix.
- The NCC lighting check uses a luminaire schedule and zone areas (Lighting tab), separate from the maximum-demand lighting points.
- The PDF report is built in the browser with jsPDF. It embeds DejaVu Sans Condensed (free licence) so symbols such as Ω, ≤ and ² print correctly. The PDF code and fonts load only when a report is made, and are cached for offline use.

### Stage 4 notes

- Steps 12 (solar PV, battery and hot water) and 13 (phase balance) are built; all 13 steps now run. Hot water sits in step 12 because it shares the "special loads" screen (Solar & battery tab); its boost element and controlled-load setting are entered on the load.
- PV voltage rise follows the inverter circuit selected on the Solar & battery tab, then every section back to the point of supply. PV cable and battery DC cable ratings are entered by the designer (manufacturer / AS/NZS 5033 derated values) rather than looked up.
- New data tables: `AS5033.RULES`, `AS4777.RULES`, `CER.RULES`, `AS5139.RULES` (optional), and the `phase_imbalance_max_pct` supply rule (optional; without it the app only suggests improvements).
- Phase balance suggests single moves (a circuit with its loads, or an unassigned load) from the heaviest to the lightest phase, ranked by the imbalance they give.

### Stage 5 notes

- Completion tests live on the project (`tests`) and are checked by `calc.verification` against `AS3000.VERIFY` and the design's Z_s,max. They are not a design step, so untested circuits don't count as incomplete design checks.
- Accepting a design stores a snapshot (`lastCheck`): every check result, key numbers (MD, I_z, VD %, Z_s, fault current) and a fingerprint of each table the design uses (edition, status, hash of values). The project and the project list compare the snapshot with the current data and flag "needs re-check".
- Saving a table under a new edition keeps the previous edition in the table's `history` (last five), and clears the verified status.

---

## Stage 6 notes

- `src/data/jurisdictions.ts` is the state registry. `STANDARDS` gets a `<ID>_SIR` entry per state. `<ID>.RULES` and `<ID>.DNSP.<distributor>` tables are generated per state, and are optional while the state's `status` is `'template'`.
- `CalcContext.state` and `Project.site.state` are typed `StateId`. `Builder` replaces `{SIR}`, `{REGULATOR}` and `{CERTIFICATE}` in calculation references with the state's names.
- Setup filters distributors by state and resets the distributor when the state changes. Quick calculators have a state select. The report and disclaimers name the state's rules.
- NSW is added as a template (Ausgrid, Endeavour Energy, Essential Energy) with blank rule tables. In licensed mode its supply checks show as incomplete until the NSW SIR values are entered. The training pack gives every state the same ‡ITV rule values.
- Tests: `tests/engine/stage6.test.ts`. Guide: `docs/adding-a-state.md`.
