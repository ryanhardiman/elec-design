# Adding a state or territory

Most of the design is national: AS/NZS 3000, AS/NZS 3008.1.1, the NCC, AS/NZS 5033, AS/NZS 4777.1 and AS/NZS 5139 apply
everywhere. What changes between states is the **supply side**:

- the Service and Installation Rules (SIR)
- the distributors and their own rules
- the regulator and the certificate the electrician issues

In this app those are **data, not code**. New South Wales is set up as a worked example, with `status: 'template'`.

> Never copy figures from another state's table or from memory. Leave a value blank until you have read it in
> the current edition of that state's rules. A blank value makes the check show as *incomplete*; it never
> passes silently.

## 1. Add the state to the registry

Edit `src/data/jurisdictions.ts`:

1. Add the id to `StateId`, for example `'VIC' | 'NSW' | 'QLD'`.
2. Add an entry to `JURISDICTIONS` with these fields:

| Field | What to put | NSW example |
|---|---|---|
| `id` | Two or three letter code | `NSW` |
| `name` | Shown in Setup | New South Wales |
| `sirName` | Full name of the rules document (used in the disclaimer) | Service and Installation Rules of New South Wales |
| `sirShort` | Short form used in calculation references | NSW Service and Installation Rules |
| `regulator` | Electrical safety regulator | NSW Fair Trading |
| `certificate` | Certificate issued on completion | Certificate of Compliance – Electrical Work (CCEW) |
| `distributors` | `{ id, name }` for each distributor | ausgrid, endeavour, essential |
| `status` | `'template'` until you have checked it, then `'active'` | `template` |
| `notes` | Anything still to check | – |

That's all the code you need to change. From this entry the app generates:

- a "standard" group on the Standards data screen called `<ID>_SIR`
- the table `<ID>.RULES`, holding the state rules
- one `<ID>.DNSP.<distributor>` table for each distributor, holding overrides
- the state in the Setup and Quick calculator state lists, with the distributor list filtered to that state
- calculation references that name the state's own rules, through the `{SIR}`, `{REGULATOR}` and `{CERTIFICATE}` placeholders

The rule tables are optional while the state is a template, so they don't count as missing on the data checklist.
Once you set it to `active`, the rule tables become required.

## 2. Fill the rule tables

On **Standards data → <state> Service and Installation Rules**, open `<ID>.RULES` and enter each value from the
current SIR. Record the edition, and the clause in the `ref` column.

| Rule | Used by | What to look for in the SIR |
|---|---|---|
| `single_phase_max_A` | Max demand, mains | Largest demand allowed on a single-phase service before two or three phases are needed |
| `service_fuse_A` | Main switch, discrimination | Typical service fuse or service protective device rating |
| `cm_min_size_mm2` | Consumer mains | Minimum consumer mains size |
| `fault_level_kA` | Fault current, device kA rating | Declared prospective fault level at the point of supply |
| `export_limit_kW` | Solar PV | Inverter export limit per phase without further assessment |
| `source_x_r` | Fault current | X/R ratio, if declared (blank means treated as purely reactive, which is conservative) |
| `zext_ohm` | EFLI | External loop impedance, if declared |
| `phase_imbalance_max_pct` | Phase balance | Allowed imbalance between phases, if set |

The distributor tables (`<ID>.DNSP.<id>`) have the same rows. Enter a value there only where that distributor's
own rules differ from the state rules. The engine reads the distributor table first, then the state table
(`Builder.rule()` in `src/engine/builder.ts`).

## 3. Check the state-specific requirements

Some state rules aren't single values and need a person to read them. Check these against the current edition:

- service arrangement (overhead or underground), point of supply and consumer terminals
- meter position and metering arrangement, and whether controlled load and off-peak circuits are allowed
- main switch and service protection, including any requirement for a main switch on the meter panel
- solar, battery and EV connection requirements, and any dynamic export rules
- earthing system (MEN) specifics and any requirements for the MEN link location
- the certificate and notification process (the report shows the certificate name from the registry)

Note anything that is relevant but not modelled in the `notes` field. It is shown on the Setup screen.

## 4. Test

Copy `tests/engine/stage6.test.ts` as a starting point. It checks that:

- the state's tables exist, and are optional while the state is a template
- calculation references name the state's own rules, with no placeholder left unreplaced
- a project in the state runs in training mode
- with no state rule values entered, the supply checks are **incomplete**, not guessed

Run `npm test`. Then open the app, create a project, pick the state in Setup, and confirm that:

- the distributor list is correct
- the data checklist lists the state's tables
- the PDF report names the right rules

## 5. Make it active

When the rule tables are filled and checked:

1. Set `status: 'active'` and clear the template note.
2. Add a "Stage notes" entry in `docs/architecture-and-plan.md` with the edition you used.
3. If projects already exist for the state, open each one's **Re-check** tab. The results will have changed,
   because checks that were incomplete can now pass or fail.
