# Domestic Electrical Design – Calculations Reference (Class 1a, Victoria first)

> **Status:** DRAFT v0.1 for review by a licensed electrician before use.
> This file is the single source for the in-app Reference Library and for the unit tests.
> Each calculation has a stable ID (e.g. `calc.vd`) used by the app, the data layer and the tests.

---

## 0. Read this first

### 0.1 Disclaimer

This reference and the app built from it are **design aids**. They do not replace the electrician's own
judgement, the published Australian/New Zealand Standards, the National Construction Code, the Victorian
Service & Installation Rules (SIR), or the requirements of the local distribution network service provider
(DNSP). The person signing the Certificate of Electrical Safety stays responsible for compliance.

### 0.2 Copyright and table values

Australian Standards are copyrighted. **This document does not reproduce table values from them.**
Every value that comes from a Standard's table is shown as a data key, and the real value is entered into the
app's data layer from the user's own licensed copy.

Markers used throughout:

| Marker | Meaning |
|---|---|
| **⚠PH** | **Placeholder.** Value must be entered from your licensed copy of the named table/clause. The app ships these marked as *unverified*. |
| **‡ITV** | **Illustrative test value.** NOT taken from any Standard. Chosen only so the arithmetic of a worked example can be followed and unit-tested. Never use it for design. |
| **⚑ED** | Depends on the edition/amendment of the Standard. Re-check if the edition changes. |
| **⚑DNSP** | Depends on the distributor (CitiPower, Powercor, United Energy, Jemena, AusNet Services in Victoria) or on the SIR edition. |
| **ⓕ** | Derived from physics or a public constant (e.g. copper resistivity), not from a Standard's table. Safe to ship, but the Standard's table governs where it differs. |

### 0.3 Editions assumed (confirm in project setup)

Clause and table numbers below are written against these editions as best known. **Clause numbers move
between editions and amendments – always confirm against your copy.** The app records the edition chosen per
project and per data table.

| Document | Edition assumed | Notes |
|---|---|---|
| AS/NZS 3000 Wiring Rules | 2018 + amendments ⚑ED | A revised edition may be in force by the time you use this – confirm. |
| AS/NZS 3008.1.1 | 2017 + amendments ⚑ED | Table numbers quoted as "e.g." – confirm. |
| AS/NZS 3017 | 2022 ⚑ED | |
| AS/NZS 4777.1 | 2024 ⚑ED | Earlier 2016 edition still referenced by some DNSPs. |
| AS/NZS 5033 | 2021 + amendments ⚑ED | |
| AS/NZS 5139 | 2019 ⚑ED | |
| NCC Housing Provisions | NCC 2022 (or the edition adopted in Victoria at permit date) ⚑ED | NCC is free to download from the ABCB, so its values are quick to enter. |
| Victorian SIR | Current edition ⚑ED ⚑DNSP | Plus each DNSP's technical requirements (e.g. embedded generation, controlled load). |

### 0.4 Units and conventions

- Nominal voltages: single phase U₀ = 230 V (phase to neutral); three phase U = 400 V (phase to phase).
- Currents in amperes (A); lengths in metres (m) of **route length** (one way); conductor sizes in mm².
- Resistance in Ω; table resistance/impedance in Ω/km = mΩ/m.
- Voltage drop unit value **V_c** in mV/A.m (millivolts per ampere per metre of route).
- Temperatures in °C. Power in W/kW, energy in kWh.
- Percentages of nominal voltage are against 230 V (single phase) or 400 V (three phase, line-to-line).

### 0.5 Public constants used (ⓕ)

| Symbol | Value | Meaning |
|---|---|---|
| ρ₂₀ | 0.017241 Ω·mm²/m | Resistivity of annealed copper at 20 °C (IACS). |
| α₂₀ | 0.00393 /°C | Temperature coefficient of resistance of copper at 20 °C. |
| R₂₀(S) | ρ₂₀ / S Ω/m | Ideal solid-conductor resistance. Real stranded conductors are slightly higher – AS/NZS 3008.1.1 resistance tables (⚠PH) govern once entered. |
| R_T | R₂₀ × [1 + α₂₀ (T − 20)] | Resistance at conductor temperature T. |

Derived ⓕ resistances used in the worked examples (mΩ/m, one conductor):

| S (mm²) | R₂₀ | R₇₅ (×1.21615) | R₉₀ (×1.2751) |
|---|---|---|---|
| 1.5 | 11.494 | 13.978 | 14.656 |
| 2.5 | 6.896 | 8.387 | 8.793 |
| 4 | 4.310 | 5.242 | 5.496 |
| 6 | 2.874 | 3.495 | 3.665 |
| 10 | 1.724 | 2.097 | 2.198 |
| 16 | 1.078 | 1.311 | 1.374 |
| 25 | 0.690 | 0.839 | 0.879 |

---

## 1. The example house (used by every worked example)

A typical modern all-electric 4-bedroom house in a Melbourne suburb. All appliance ratings are typical
nameplate figures, not Standard values.

| Item | Detail |
|---|---|
| Building | Class 1a, single storey, 4 bed, 2 bath; conditioned floor area 240 m²; attached garage (Class 10a) 40 m²; alfresco 20 m² |
| Supply | Single phase, 230 V, **overhead service** from the DNSP pole to a point of attachment on the external wall (three-phase variant in `calc.phase-balance`; underground variant noted in `calc.mains`) |
| Main switchboard (MSB) | Combined meter panel and switchboard on the external wall, 4 m consumer mains route from the point of attachment |
| Sub-board (DB-G) | In the garage, 18 m route from the MSB |
| Lighting | 58 points (50 internal LED, 8 external) |
| Socket outlets | 72 × 10 A points; 1 × 15 A outlet in garage |
| Cooking | Separate oven 3.6 kW + induction cooktop 7.4 kW |
| Hot water | Heat pump water heater, 1.0 kW input |
| Air conditioning | Ducted reverse-cycle 5.0 kW electrical input; one split system 1.5 kW input |
| EV charger | 7.4 kW single phase (32 A) in garage, with dynamic load management (DLM) available |
| Solar | 15 × 440 W modules (6.6 kW), 5 kW hybrid inverter, 10 kWh battery |
| Pool/spa | None (separate example in `calc.md`) |

---

## 2. Calculation entries

Each entry has: **Purpose · Source · Formula · Limits/factors/table values · Worked example · Common mistakes.**

---

<a id="calc.md"></a>
### 2.1 Maximum demand – domestic (AS/NZS 3000 Appendix C method) — `calc.md`

**Purpose.** Maximum demand (MD) is the largest current the installation is expected to draw, allowing for the
fact that not everything runs at once. MD sets the size of consumer mains, submains and the main switch, and
whether single-phase supply is enough.

**Source.** AS/NZS 3000 Clause 2.2.2 (MD must be determined) and Appendix C, Table C1 (domestic column, "single
domestic installation, per phase") with its notes. ⚑ED. The Appendix also allows MD by calculation, assessment,
measurement or limitation (Clause 2.2.2) – the app supports Table C1 first, with a manual override that records
the method used. Single-phase supply limits ⚑DNSP (Victorian SIR).

**Formula.**

```
MD_phase = Σ_g  A_g( loads in group g on that phase )
```

| Symbol | Meaning | Unit |
|---|---|---|
| g | Load group from Table C1 (A lighting, B socket outlets, C ranges/cooktops/ovens, D heating & AC, E instantaneous water heaters, F storage water heaters, G spa & pool heaters, and other groups in the table) ⚑ED | – |
| A_g | The demand allowance for group g, by the rule Table C1 gives for that group | A |
| n | Number of points in a group (lighting points, socket-outlet points) | – |
| P | Connected load (nameplate) | W |
| I_FL | Full-load current = P / U₀ (single phase) or P / (√3 U) (three phase, balanced) | A |

Table C1 uses three rule shapes, each stored as a data row:

1. **Points rule** (lighting, socket outlets): `A = A_first + A_step × ceil( max(0, n − n_first) / n_step )`
2. **Percentage rule** (e.g. air conditioning, pool/spa): `A = k × Σ I_FL`
3. **Fixed or "full load" rule** (e.g. storage water heaters, some single appliances): `A = I_FL` or a fixed value, with "whichever is greater" logic where the table says so.

**Limits, factors and table values** (all ⚠PH, keys in data layer `AS3000.TC1.*`):

| Data key | What to enter |
|---|---|
| `AS3000.TC1.A.lighting` | A_first, n_first, A_step, n_step for lighting points; any outdoor/flood lighting rule |
| `AS3000.TC1.B.socket10` | Points rule for 10 A socket outlets; note on how multiple outlets are counted |
| `AS3000.TC1.B.socket15_20` | Rule for 15 A and 20 A outlets |
| `AS3000.TC1.C.cooking` | Rule for ranges, cooktops, ovens (see `calc.cooking`) |
| `AS3000.TC1.D.heating_ac` | Percentage/rule for fixed space heating and air conditioning |
| `AS3000.TC1.E.inst_water` | Rule for instantaneous water heaters |
| `AS3000.TC1.F.storage_water` | Rule for storage water heaters (incl. heat pumps) |
| `AS3000.TC1.G.pool_spa` | Rule for spa and pool heaters/pumps |
| `AS3000.TC1.EV` | EV charging equipment rule (or "use full rating unless load-managed") ⚑ED |
| `VIC.SIR.single_phase_max` | Largest MD per phase accepted on a single-phase service ⚑DNSP |

**Worked example** (example house, single phase; every allowance is ‡ITV, not Table C1):

| Group | Loads | ‡ITV rule | Allowance |
|---|---|---|---|
| A Lighting | 58 points | 2 A first 20 + 1 A per further 20 or part | 2 + 1 × ceil(38/20)=2 → **4.00 A** |
| B 10 A outlets | 72 points | 8 A first 20 + 4 A per further 20 or part | 8 + 4 × ceil(52/20)=3 → **20.00 A** |
| B 15 A outlet | 1 | 50 % of rating | 0.5 × 15 → **7.50 A** |
| C Cooking | Oven 3.6 kW + cooktop 7.4 kW | 50 % of connected (see `calc.cooking`) | 0.5 × 11 000/230 = 0.5 × 47.83 → **23.91 A** |
| D AC | 5.0 + 1.5 kW | 75 % of connected | 0.75 × 6 500/230 = 0.75 × 28.26 → **21.20 A** |
| F Water heater | Heat pump 1.0 kW | Full load | 1 000/230 → **4.35 A** |
| EV | 7.4 kW, 32 A | Full rating (no DLM) | **32.00 A** |
| | | **Total** | **112.96 A** |

Against a ‡ITV single-phase limit of 100 A this **fails**. Fix options the app suggests:
(a) commission the EV charger's DLM so the EV allowance is limited – with a ‡ITV managed allowance of 16 A:
MD = 112.96 − 32 + 16 = **96.96 A** ✓; or (b) apply for three-phase supply (see `calc.phase-balance`).
The full design (§4) continues with option (a), MD ≈ **97 A**.

Pool and spa example (not in the house): pool pump 1.1 kW, heat-pump pool heater 3.0 kW, spa heater 3.0 kW,
‡ITV rule 75 %: 0.75 × 7 100 / 230 = **23.15 A** added to the phase they are on.

**Common mistakes.**
- Using connected load instead of the Table C1 allowance (or the reverse – applying diversity twice).
- Counting a double socket outlet wrongly – check the Table C1 notes for how multiple outlets count. ⚑ED
- Forgetting the EV charger, or assuming DLM without it being commissioned and recorded.
- Splitting socket outlets across phases and forgetting each phase restarts the "first points" allowance.
- Treating solar/battery as negative load. Generation is not subtracted; a battery set to charge from the grid can be a load.
- Not checking the DNSP's single-phase limit before committing to a single-phase design.

---

<a id="calc.cooking"></a>
### 2.2 Ovens, cooktops and ranges — `calc.cooking`

**Purpose.** Cooking appliances are a large but intermittent load. Table C1 gives a group allowance for them so
the consumer mains are not oversized. Separately, each cooking circuit must be sized for its own full load.

**Source.** AS/NZS 3000 Appendix C, Table C1 group C and notes ⚑ED; Clause 2.5 / 3.4 for the final subcircuit.

**Formula.**

```
I_FL,i  = P_i / U₀                       (each appliance, single phase)
I_conn  = Σ I_FL,i                       (all cooking appliances on the phase)
A_C     = rule_C( I_conn, appliance types )   from Table C1 group C
Circuit design current  I_B,i = I_FL,i   (final subcircuit is NOT diversified)
```

Separate oven + cooktop vs a combined range: Table C1 may treat a range, and a separate oven + cooktop,
differently, and may set a minimum allowance ⚑ED. The app stores the rule as:

| Data key | What to enter |
|---|---|
| `AS3000.TC1.C.range` | Allowance rule for a single range (e.g. "x % of connected load or y A, whichever is greater") ⚠PH |
| `AS3000.TC1.C.separate` | Rule when the oven and cooktop are separate appliances ⚠PH |
| `AS3000.TC1.C.multi` | Rule for more than one cooking appliance on the phase ⚠PH |

**Worked example.** Oven 3.6 kW → 15.65 A; induction cooktop 7.4 kW → 32.17 A; I_conn = 47.83 A.
With the ‡ITV rule "50 % of connected load or 15 A, whichever is greater": A_C = max(23.91, 15) = **23.91 A**.
For a 13 kW combined range (56.52 A) the same ‡ITV rule gives 28.26 A.
Final subcircuits: cooktop I_B = 32.17 A → 32 A? **No** – 32.17 A > 32 A, so check the cooktop's stated
circuit requirement (most 7.4 kW cooktops specify a 32 A circuit because the 7.4 kW figure is a maximum with
power management). Use the manufacturer's installation requirement for the circuit; use nameplate for MD.

**Common mistakes.**
- Applying the group diversity to the final subcircuit cable – each circuit carries its appliance's full current.
- Using the cooktop's "boost" rating vs its power-managed maximum inconsistently.
- Forgetting that an induction cooktop on a split-phase or two-phase connection changes which phase the load is on.

---

<a id="calc.mains"></a>
### 2.3 Consumer mains and submains sizing — `calc.mains`

**Purpose.** Consumer mains (point of supply → main switch) and submains (MSB → sub-board) must carry the MD of
everything they supply, meet voltage drop, withstand the prospective fault, and meet DNSP minimum sizes.

**Source.** AS/NZS 3000 Clauses 2.2.2, 3.4, 3.6 and the consumer-mains clauses of Section 3 (protection of
consumer mains is usually by the DNSP's service protective device) ⚑ED; AS/NZS 3008.1.1 for ratings;
Victorian SIR minimum consumer mains size and type ⚑DNSP.

**Formula.**

```
I_B   = MD of the section (A)
I_z   = I_table(cable, size, method) × Π k_j        (see calc.ccc)
Requirements:
  I_z ≥ I_B                                        (capacity)
  I_z ≥ I_N   where the section is protected by an overcurrent device of rating I_N
  V_d,section ≤ allocated share of the 5 % budget   (see calc.vd)
  S ≥ S_min,DNSP
  Short-circuit withstand: I²t ≤ K² S²             (see calc.pfc)
```

**Limits, factors and table values.** Cable ratings ⚠PH (`AS3008.T*.ccc`); DNSP minimum consumer mains size
`VIC.SIR.cm_min_size` ⚠PH ⚑DNSP; service fuse rating `VIC.SIR.service_fuse` ⚠PH ⚑DNSP.

**Worked example.** MD = 96.96 A. Overhead service: consumer mains run from the point of attachment down the
external wall to the meter panel/MSB, two single-core double-insulated 90 °C copper cables in conduit on the wall
surface, 4 m. ‡ITV ratings for this method: 16 mm² → 84 A, 25 mm² → 108 A, 35 mm² → 130 A.
16 mm²: 84 < 96.96 ✗. **25 mm²: 108 ≥ 96.96 ✓.**
Voltage drop (ⓕ, see `calc.vd`): 2 × 96.96 × 4 × 0.879 / 1000 = **0.68 V (0.30 %)**.
*Underground variant* (12 m from a pit, enclosed in buried conduit – different installation method and ratings ⚠PH): 2 × 96.96 × 12 × 0.879/1000 = 2.05 V (0.89 %).
Submain to DB-G: design current I_B = 40 A (EV 32 A + 15 A outlet allowance 7.5 A, rounded), protected at
I_N = 40 A, 18 m, 10 mm² copper 2C+E 90 °C cable, ‡ITV I_z after derating 45.6 A ≥ 40 ✓ (see `calc.ccc`).

**Common mistakes.**
- Sizing consumer mains to the main switch rating when the DNSP's service fuse is what protects them (or vice versa) – know which device protects the mains.
- Forgetting the DNSP minimum size or cable type for consumer mains (overhead and underground rules differ ⚑DNSP).
- Overhead: forgetting where the point of supply is (normally the point of attachment) and the SIR rules for the mains route, raiser bracket/attachment and service fuse location ⚑DNSP.
- Using the final-subcircuit VD allowance for the mains and running out of budget downstream.
- Submain MD: apply Table C1 to the loads on the sub-board, not the whole house.

---

<a id="calc.protection"></a>
### 2.4 Main switch and overcurrent protection — `calc.protection`

**Purpose.** Pick the main switch and each circuit's protective device so that the device protects the cable
against overload and short circuit, isolates the installation, and coordinates with the DNSP service fuse.

**Source.** AS/NZS 3000 Clause 2.3 (main switches), Clause 2.5 (protection against overcurrent; coordination
I_B ≤ I_N ≤ I_z and I₂ ≤ 1.45 I_z), Clause 2.5.4 (short circuit) ⚑ED; Victorian SIR for main switch type,
rating and sealing ⚑DNSP.

**Formula.**

```
I_B ≤ I_N ≤ I_z                     (overload coordination)
I_2 ≤ 1.45 × I_z                    (I_2 = current ensuring operation within conventional time)
For circuit breakers to AS/NZS IEC 60898.1, I_2 = 1.45 I_N, so the second condition reduces to I_N ≤ I_z.
For fuses, I_2 = k_f × I_N  (k_f from the fuse standard ⚠PH) → I_N ≤ 1.45 I_z / k_f
Main switch:  I_rated,MS ≥ MD  and  I_rated,MS ≥ I_service fuse (⚑DNSP practice)
              Short-circuit rating (or conditional rating with the upstream fuse) ≥ I_pf at MSB
```

| Symbol | Meaning | Unit |
|---|---|---|
| I_B | Design current of the circuit | A |
| I_N | Nominal rating (setting) of the protective device | A |
| I_z | Continuous current-carrying capacity of the cable as installed | A |
| I_2 | Current that ensures effective operation of the device in the conventional time | A |

**Limits and table values.** Standard device ratings list `DEVICES.ratings` (manufacturer, not copyrighted);
fuse k_f ⚠PH; DNSP main switch requirements ⚠PH ⚑DNSP.

**Worked example.** Main switch: MD 96.96 A, ‡ITV service fuse 100 A → **100 A main switch** (switch-disconnector).
GPO circuit: I_B = 20 A (assumed full rating for a socket-outlet circuit), I_N = 20 A, I_z = 20.28 A
(see `calc.ccc`) → 20 ≤ 20 ≤ 20.28 ✓. Ducted AC: I_B = 21.74 A → I_N = 25 A (C curve for compressor inrush),
needs I_z ≥ 25 A.

**Common mistakes.**
- Choosing I_N from the load but not checking it against the cable's *derated* I_z.
- Applying the 1.45 rule to fuses as if they were MCBs.
- Using a B-curve breaker on motor/compressor loads (nuisance tripping) – then not re-checking loop impedance for the C-curve's higher I_a.
- Main switch rating below the service fuse.

---

<a id="calc.ccc"></a>
### 2.5 Cable current-carrying capacity and derating — `calc.ccc`

**Purpose.** A cable's rating depends on how it is installed. Grouping, thermal insulation, ambient temperature
and burial all reduce the current it can carry without exceeding its insulation temperature.

**Source.** AS/NZS 3008.1.1: Section 3 (selection by current-carrying capacity), installation method table
(e.g. Table 3), current rating tables (e.g. Tables 4–21), grouping factors (e.g. Tables 22–26), ambient
temperature factors (e.g. Table 27), soil/depth factors (e.g. Tables 28–29), thermal insulation rules
(Clause 3.5 and notes) ⚑ED. AS/NZS 3000 Clause 3.4.

**Formula.**

```
I_z = I_t × k_g × k_θ × k_i × k_d × k_s
Select the smallest S such that I_z ≥ max(I_B, I_N)

Ambient factor (ⓕ cross-check only; table governs):
k_θ ≈ √[ (θ_c − θ_a) / (θ_c − θ_ref) ]
```

| Symbol | Meaning | Unit |
|---|---|---|
| I_t | Tabulated rating for the cable type, size and installation method | A |
| k_g | Grouping (bunching) factor | – |
| k_θ | Ambient temperature factor | – |
| k_i | Thermal insulation factor (partially/completely surrounded) | – |

**Thermal insulation in the 2017 edition.** AS/NZS 3008.1.1:2017 gives no single k_i. It prints direct ratings for
cables partially or completely surrounded by insulation as extra columns of the rating tables. Where those ratings are
entered (`AS3008.INSUL.<cable>`), the app uses them as I_t and sets k_i = 1. A factor in `AS3008.INSULATION` is used
only if no direct rating is entered.

**Grouping columns the Standard skips** (e.g. 11 circuits) use the next larger count, which gives a lower factor. A
blank ambient column uses the next hotter column. Both choices are conservative.
| k_d, k_s | Depth of laying and soil thermal resistivity factors (buried cables) | – |
| θ_c | Maximum conductor operating temperature of the insulation (e.g. 75 °C or 90 °C) | °C |
| θ_a | Actual ambient (air or ground) | °C |
| θ_ref | Reference ambient of the rating tables (air and ground references differ) ⚠PH | °C |

**Table values** – all ⚠PH, keys: `AS3008.T3.methods`, `AS3008.T4_21.ccc`, `AS3008.T22_26.grouping`,
`AS3008.T27.ambient`, `AS3008.T28_29.burial`, `AS3008.C3_5.insulation`.

**Worked example.** GPO circuit, 2.5 mm² 2C+E TPS, 75 °C insulation, runs clipped in a roof space at 50 °C,
bunched with two other circuits, and for 2 m passes through ceiling batts.
‡ITV values: I_t = 30 A (2.5 mm²) / 40 A (4 mm²); k_g = 0.80; k_i (partially surrounded) = 0.75;
θ_ref = 40 °C → k_θ = √[(75 − 50)/(75 − 40)] = √0.714 = **0.845** (ⓕ form).

- 2.5 mm² through batts: 30 × 0.80 × 0.845 × 0.75 = **15.21 A** < 20 A ✗
- Fix 1 – reroute clear of batts (k_i = 1): 30 × 0.80 × 0.845 = **20.28 A** ≥ 20 A ✓
- Fix 2 – upsize to 4 mm²: 40 × 0.80 × 0.845 × 0.75 = **20.28 A** ≥ 20 A ✓

Submain (from `calc.mains`): 10 mm² ‡ITV I_t = 57 A, k_g = 0.80 → **45.6 A** ≥ 40 A ✓.

**Common mistakes.**
- Using the "unenclosed in air" column for cable that will actually be in insulation or in conduit.
- Forgetting that the worst 300 mm-plus section of the route sets the rating, not the average.
- Roof-space ambient in Victoria in summer is far above the table reference ambient.
- Applying both a "partially surrounded" and "completely surrounded" factor – pick the one that fits.
- Grouping factor applied for circuits that are not loaded simultaneously (allowed in some cases – check the notes) or, more often, not applied at all.

---

<a id="calc.vd"></a>
### 2.6 Voltage drop — `calc.vd`

**Purpose.** Keep the voltage at every point of use within limits so equipment works properly.

**Source.** AS/NZS 3000 Clause 3.6 (limit 5 % of nominal voltage from point of supply to any point in the
installation; a higher limit may apply where supply comes from a transformer or generator on the premises)
⚑ED; Appendix C guidance on distributed loads ⚑ED; AS/NZS 3008.1.1 Section 4 and V_c tables (e.g. Tables 40–42) ⚑ED.
How the 5 % is split between sections is a **design choice**, not a rule – the app defaults to a split the
user can change.

**Formula.**

*Table (mV/A.m) method*
```
V_d = V_c × I × L / 1000          (V)
V_d% = 100 × V_d / U_nom
```
*Formula (impedance) method*
```
Single phase:  V_d = 2 × I × L × (R_T cos φ + X sin φ) / 1000
Three phase:   V_d(line) = √3 × I × L × (R_T cos φ + X sin φ) / 1000
```
*Max route length for a VD allowance*
```
L_max = 1000 × V_d,allow / (V_c × I)
```
*Running total*
```
V_d,total(point) = Σ V_d(sections from point of supply to the point) ≤ 5 % × U_nom
```

| Symbol | Meaning | Unit |
|---|---|---|
| V_c | Unit voltage drop for the cable, size, configuration and temperature (single-phase or three-phase value) | mV/A.m |
| I | Current in the section: MD for mains/submains; I_B (or distributed-load equivalent) for final subcircuits | A |
| L | Route length, one way | m |
| R_T, X | Conductor resistance at operating temperature and reactance per conductor | mΩ/m |
| cos φ | Load power factor | – |
| U_nom | 230 V (single phase) or 400 V (three phase) | V |

**Limits and table values.** `AS3000.C3_6.vd_limit_pct` (⚠PH, commonly cited as 5 %); `AS3008.T40_42.vc` ⚠PH;
`AS3008.T34_35.r_x` ⚠PH; default budget split `APP.vd_split` (user setting, e.g. mains 1 % / submains 1.5 % / final 2.5 %).
Distributed-load rule for socket-outlet circuits `AS3000.AppC.vd_distributed` ⚠PH ⚑ED.

**Worked example** (ⓕ resistances, cos φ = 1, X ignored for ≤ 25 mm² – the app warns this is a simplification):

| Section | Cable | I (A) | L (m) | R_T (mΩ/m) | V_d (V) | Running (V) | Running % |
|---|---|---|---|---|---|---|---|
| Consumer mains | 25 mm² 90 °C | 96.96 | 4 | 0.879 | 2 × 96.96 × 4 × 0.879/1000 = **0.68** | 0.68 | 0.30 % |
| GPO circuit (default: all load at end) | 2.5 mm² 75 °C | 20 | 25 | 8.387 | 2 × 20 × 25 × 8.387/1000 = **8.39** | 9.07 | 3.94 % ✓ total; ⚠ exceeds 2.5 % final share |
| Cooktop circuit | 6 mm² 75 °C | 32 | 14 | 3.495 | 2 × 32 × 14 × 3.495/1000 = **3.13** | 3.81 | 1.66 % ✓ |
| Submain to DB-G | 10 mm² 90 °C | 40 | 18 | 2.198 | 2 × 40 × 18 × 2.198/1000 = **3.17** | 3.85 | 1.67 % |
| EV circuit (from DB-G) | 6 mm² 90 °C | 32 | 5 | 3.665 | 2 × 32 × 5 × 3.665/1000 = **1.17** | 5.02 | 2.18 % ✓ |

Table method gives the same answer when V_c = 2 × R_T (single phase, unity pf). For the consumer mains,
‡ITV V_c = 1.759 mV/A.m: 1.759 × 96.96 × 4 / 1000 = 0.68 V.

The app defaults to the conservative assumption for socket-outlet circuits: the full design current at the far end
(user choice; the distributed-load option halves the effective length where Appendix C guidance allows ⚠PH).
The GPO circuit passes the 5 % total (3.94 %) but uses more than its 2.5 % final-subcircuit share, so the app shows
an amber warning, not a red fail. L_max for its 2.5 % share (5.75 V), V_c = 16.77 mV/A.m:
1000 × 5.75 / (16.77 × 20) = **17.1 m**. Fixes offered: accept (total still OK), upsize to 4 mm²
(2 × 20 × 25 × 5.242/1000 = 5.24 V ✓ share), or split the circuit.
Distributed-load alternative for comparison: 4.19 V (I at L/2).

**Common mistakes.**
- Using route length twice (the "2" in the formula or the single-phase V_c already allows for the return conductor).
- Using the three-phase V_c for a single-phase circuit or vice versa.
- Forgetting upstream sections – the 5 % is cumulative from the point of supply.
- Using 20 °C resistance (too optimistic) for VD at full load.
- Ignoring reactance on large cables (≥ 35 mm²) where it matters.
- Inverters: voltage *rise* is a separate check (see `calc.pv`).

---

<a id="calc.efli"></a>
### 2.7 Earth fault loop impedance and maximum circuit length — `calc.efli`

**Purpose.** On an earth fault the protective device must operate fast enough to prevent dangerous touch
voltages. That requires the earth fault loop impedance to be low enough for the fault current to reach the
device's instantaneous tripping current.

**Source.** AS/NZS 3000 Clause 5.7 (automatic disconnection, disconnection times) and Appendix B
(maximum Z_s values, e.g. Table B1; maximum length method) ⚑ED. Tripping characteristics from AS/NZS IEC 60898.1
(MCB B/C/D curves) and manufacturer data.

**Formula.**

```
Z_s ≤ U₀ / I_a                                     (max loop impedance)
Z_s = Z_ext + R_phe                                 (full method)
R_phe = L × (R_ph + R_pe) / 1000   at operating temperature

Simplified maximum length (Appendix B method; assumes 80 % of U₀ is available at the circuit origin):
L_max = (0.8 × U₀ × S_ph × S_pe) / ( I_a × ρ × (S_ph + S_pe) )
```

| Symbol | Meaning | Unit |
|---|---|---|
| U₀ | Nominal phase-to-earth voltage, 230 V | V |
| I_a | Current causing automatic operation within the required time (for MCBs: upper limit of instantaneous trip band × I_N) | A |
| Z_ext | Loop impedance upstream of the circuit (supply + mains + submains) | Ω |
| R_ph, R_pe | Active and protective earth conductor resistance | mΩ/m |
| S_ph, S_pe | Active and PE conductor cross-sections | mm² |
| ρ | Resistivity at the elevated fault temperature used by the Standard's formula ⚠PH | Ω·mm²/m |
| 0.8 | Assumed fraction of U₀ available at the circuit origin ⚠PH | – |

**Limits and table values.** Disconnection times `AS3000.C5_7.disconnect_times` ⚠PH; Z_s max `AS3000.TB1.zs_max`
⚠PH; ρ and the 0.8 factor `AS3000.AppB.lmax_constants` ⚠PH; MCB instantaneous multipliers `DEVICES.curve_multipliers`
(B, C, D – from AS/NZS IEC 60898.1 or the manufacturer, ⚠PH).

**Worked example.** ‡ITV: C-curve I_a = 10 × I_N; ρ = 22.5 × 10⁻³ Ω·mm²/m; factor 0.8.

GPO circuit, 20 A C-curve, 2.5/2.5 mm²: I_a = 200 A; Z_s,max = 230/200 = **1.15 Ω**.
L_max = (0.8 × 230 × 2.5 × 2.5)/(200 × 0.0225 × 5) = 1150/22.5 = **51.1 m** ≥ 25 m ✓.

EV circuit from DB-G, 32 A C-curve, 6 mm² active / 2.5 mm² earth: I_a = 320 A;
L_max = (0.8 × 230 × 6 × 2.5)/(320 × 0.0225 × 8.5) = 2760/61.2 = **45.1 m** ≥ 5 m ✓ – **but** the 0.8 assumption
may not hold at a sub-board. Full method: ‡ITV Z_ext at the point of supply = 0.30 Ω; consumer mains are part of the supply
loop (active + neutral via MEN): 2 × 4 × 0.879/1000 = 0.007 Ω; submain 10/4 mm² (‡ITV earth size)
18 × (2.198 + 5.496)/1000 = 0.138 Ω; EV circuit 5 × (3.665 + 8.793)/1000 = 0.062 Ω.
Z_s = 0.30 + 0.007 + 0.138 + 0.062 = **0.508 Ω** (0.5078 unrounded) ≤ 230/320 = 0.719 Ω ✓.

**Common mistakes.**
- Using the simplified L_max for circuits fed from a sub-board without checking the submain's share of the loop.
- Using the active size for the earth in TPS (e.g. 6 mm² TPS has a smaller earth).
- Changing from B to C curve and not re-running this check.
- Relying on the RCD for earth-fault disconnection instead of checking the MCB (the RCD is additional protection).

---

<a id="calc.pfc"></a>
### 2.8 Prospective fault current and short-circuit ratings — `calc.pfc`

**Purpose.** Switchgear must safely interrupt (or withstand) the highest fault current that can flow at its
location, and cables must survive the fault energy until the device clears.

**Source.** AS/NZS 3000 Clause 2.5.4 (short-circuit protection) and Clause 2.3 (switchgear ratings) ⚑ED;
AS/NZS 3008.1.1 Section 5 (short-circuit performance, K constants) ⚑ED; DNSP declared fault level at the point
of supply (Victorian SIR) ⚑DNSP; manufacturer cascade/back-up tables.

**Formula.**

```
I_pf,POS = declared by DNSP  (or U₀ / Z_source)
I_pf,X   = U₀ / | Z_source + Z_cable,ph + Z_cable,n |      (vector sum, cold conductor resistance at 20 °C)
Device:  I_cn (or I_cu) ≥ I_pf at its location   (or a manufacturer-verified cascade with the upstream device)
Cable short-circuit withstand:  I² t ≤ K² S²   →   t_max = (K S / I)²
```

| Symbol | Meaning | Unit |
|---|---|---|
| Z_source | Supply impedance from the declared fault level (and X/R ratio if given) | Ω |
| I_cn / I_cu | Rated short-circuit (breaking) capacity of the device | kA |
| K | Constant for conductor material and insulation (start/final temperature) ⚠PH | A·s^½/mm² |
| t | Device clearing time at I_pf (from manufacturer I²t or time-current curves) | s |

**Limits and table values.** `VIC.SIR.fault_level_pos` ⚠PH ⚑DNSP; `AS3008.S5.k_values` ⚠PH.

**Worked example.** ‡ITV declared fault level at the point of supply 10 kA → Z_source = 230 / 10 000 = 0.023 Ω.
Consumer mains (phase + neutral, 20 °C): 2 × 4 × 0.690/1000 = 0.0055 Ω.
*Arithmetic sum* gives I_pf ≈ 230/(0.023 + 0.0055) = 8.07 kA – **but** this is non-conservative if Z_source is
mostly reactive, because |Z₁ + Z₂| ≤ |Z₁| + |Z₂|. With a ‡ITV source X/R = 1, Z_source = 0.0163 + j0.0163;
total = 0.0218 + j0.0163 → |Z| = 0.0272 Ω → **I_pf ≈ 8.46 kA** at the MSB. (Short overhead consumer mains add little impedance, so the fault level at the board is close to the declared value.)
→ 6 kA MCBs are **not** adequate on their own; use 10 kA devices or rely on a documented cascade with the
service fuse/main device. The app flags this red and offers both fixes.
Cable check: 2.5 mm² with ‡ITV K = 115 at 8.46 kA → t_max = (115 × 2.5 / 8460)² = **1.2 ms** – the MCB must
limit let-through I²t to ≤ (115 × 2.5)² = 82 656 A²s; check the MCB's let-through class/data.

**Common mistakes.**
- Assuming 6 kA is always enough in suburban Victoria – close to large transformers it may not be.
- Adding impedance magnitudes (underestimates the fault current).
- Using hot (operating) resistance for maximum fault current – use cold resistance for maximum, hot for minimum (loop impedance).
- Ignoring the cable I²t check for small cables on high fault levels.

---

<a id="calc.earthing"></a>
### 2.9 Main earthing conductor and protective earth conductors — `calc.earthing`

**Purpose.** The MEN system relies on the main earthing conductor, the MEN link and the PE conductors to carry
fault current back to the neutral and to hold exposed metal near earth potential.

**Source.** AS/NZS 3000 Section 5: main earthing conductor and PE conductor sizes (e.g. Table 5.1, sized from
the active conductor size), earth electrode requirements, MEN connection ⚑ED. Victorian SIR may add
requirements on electrode location/type ⚑DNSP.

**Formula.**

```
S_MEC = lookup( Table 5.1, S_active,consumer mains )
S_PE  = lookup( Table 5.1, S_active,circuit )      (or adiabatic: S ≥ √(I² t) / K)
```

**Table values.** `AS3000.T5_1.earth_sizes` ⚠PH; minimum MEC size `AS3000.C5.mec_min` ⚠PH; electrode
specification `AS3000.C5.electrode` ⚠PH.

**Worked example.** Consumer mains 25 mm² Cu → ‡ITV Table 5.1 lookup gives MEC 10 mm² Cu (illustrative only).
Submain 10 mm² → ‡ITV PE 4 mm². GPO 2.5 mm² TPS → integral 2.5 mm² earth ✓ (check ≥ table value).
Adiabatic cross-check of the submain earth at a ‡ITV earth-fault current of 1.5 kA cleared in 0.01 s, K = 115:
S ≥ √(1500² × 0.01)/115 = 150/115 = **1.30 mm²** ≤ 4 mm² ✓.

**Common mistakes.**
- Sizing the main earthing conductor from the main switch rating instead of the consumer mains active size.
- Assuming TPS earth = active size for 4 mm² and larger.
- Forgetting the MEN link and the electrode connection are separately specified.

---

<a id="calc.bonding"></a>
### 2.10 Equipotential bonding — `calc.bonding`

**Purpose.** Bonding connects conductive parts (e.g. metallic water pipes, conductive pool/spa structures,
shower/bath reinforcing where required) to the earthing system so they stay at the same potential.

**Source.** AS/NZS 3000 Clause 5.6 (equipotential bonding, conductor size), Section 6 (wet areas, pools and spas) ⚑ED.

**Formula.** Sizing is a minimum-size rule, not a calculation: `S_bond ≥ S_bond,min` (copper) ⚠PH.
Pools/spas: bond conductive parts per Section 6 rules ⚠PH.

**Table values.** `AS3000.C5_6.bond_min_size` ⚠PH; `AS3000.S6.pool_bonding` ⚠PH.

**Worked example.** Metallic water service entering the house: bond with ‡ITV 4 mm² Cu. Example house has no
pool – the app hides pool bonding unless a pool/spa load exists.

**Common mistakes.**
- Bonding plastic pipe (not required) or missing a metal section.
- Pool bonding left out of the design and only discovered at inspection.

---

<a id="calc.rcd"></a>
### 2.11 RCD requirements and circuits per RCD — `calc.rcd`

**Purpose.** RCDs give additional protection against electric shock. Domestic installations need RCD protection
on final subcircuits, with limits on how many circuits share one RCD so a single trip does not black out the house.

**Source.** AS/NZS 3000 Clause 2.6 (RCDs), in particular the domestic requirements in Clause 2.6.3 (which
circuits, rated residual current, maximum circuits per RCD, distribution of lighting circuits) ⚑ED.
EV supply equipment: RCD type requirements ⚑ED (Section 4 / EV clauses, and the charger manufacturer).

**Formula / allocation rule.**

```
For each final subcircuit c: requires_rcd(c) per the clause rules
Number of RCDs  N_RCD ≥ ceil( N_circuits_requiring_RCD / n_max )
Lighting circuits spread over ≥ 2 RCDs where more than one lighting circuit exists ⚠PH
I_Δn ≤ 30 mA for domestic final subcircuits ⚠PH
```

**Table values.** `AS3000.RULES` rows `rcd_max_circuits`, `rcd_idn_max_mA`, `rcd_lighting_spread` ⚠PH ⚑ED; `AS3000.RCD_REQ` (which circuit categories need RCD protection) ⚠PH ⚑ED. EV RCD type: from the charger manufacturer (the app warns on type AC).

**Worked example.** MSB final subcircuits: lighting × 3, GPO × 6, oven, cooktop, ducted AC, split AC, HWS,
inverter/battery AC (see `calc.pv`) = 15, plus the submain to DB-G. DB-G final subcircuits: EV, garage GPO,
15 A outlet = 3. With ‡ITV n_max = 3 → at least ceil(15/3) = 5 RCDs at the MSB (if the inverter circuit needs
one – check) and 1 at DB-G, lighting split L1→RCD1, L2→RCD2, L3→RCD3. The app's recommended fix for flexibility: **RCBOs on every circuit** (n = 1 each).
EV circuit: RCBO of the type the charger requires (e.g. Type A with 6 mA DC detection in the charger, or Type B) ⚠PH.

**Common mistakes.**
- Putting all lighting on one RCD.
- Inverter AC circuit RCD requirements – check the inverter manufacturer and AS/NZS 4777.1 (some inverters require a specific RCD type, some circuits are exempt) ⚑ED.
- Ignoring DC fault currents from EV chargers and the RCD type needed.

---

<a id="calc.conduit"></a>
### 2.12 Conduit and cable fill — `calc.conduit`

**Purpose.** Cables must be drawn in without damage and must not overheat. Conduit fill limits make sure there
is enough space.

**Source.** AS/NZS 3000 wiring-system clauses and Appendix C (tables of maximum numbers of cables in conduit)
⚑ED; conduit internal diameters and cable outside diameters from manufacturers (not copyrighted, but enter
from the product you use).

**Formula.**

```
A_cables  = Σ π d_i² / 4
A_conduit = π D_i² / 4
Fill      = A_cables / A_conduit  ≤ F_max
```

| Symbol | Meaning | Unit |
|---|---|---|
| d_i | Outside diameter of cable i (manufacturer) | mm |
| D_i | Internal diameter of the conduit (manufacturer) | mm |
| F_max | Maximum space factor ⚠PH (or use the Appendix C count tables directly) | – |

**Table values.** `AS3000.CONDUIT_FILL` (maximum fill by number of cables) ⚠PH ⚑ED; `MFR.CABLE_OD`, `MFR.CONDUIT_ID` (manufacturer data, user-entered). Flat cables (TPS) are taken as width × height. Single-core circuits count each active, neutral and earth core; consumer mains count actives and neutral only.

**Worked example.** Consumer mains: 2 × single-core 25 mm², ‡ITV OD 11.0 mm each, in 32 mm conduit (down the wall from the point of attachment) with ‡ITV
ID 28.0 mm. A_cables = 2 × π × 11²/4 = 190.1 mm²; A_conduit = π × 28²/4 = 615.8 mm²;
fill = **30.9 %** ≤ ‡ITV F_max 40 % ✓.

**Common mistakes.**
- Using nominal conduit size as the internal diameter.
- Forgetting the earth and any control cable in the same conduit.
- Bends: long runs with several bends need a lower fill or draw boxes even when the fill is "OK".

---

<a id="calc.ncc-lighting"></a>
### 2.13 NCC lighting power density — `calc.ncc-lighting`

**Purpose.** The NCC limits the installed artificial lighting power in houses for energy efficiency.

**Source.** NCC Volume Two / Housing Provisions – energy efficiency, artificial lighting (Housing Provisions
Part 13.7 artificial lighting in NCC 2022) ⚑ED. Includes allowances for interior, verandahs/balconies and
Class 10a, and adjustment factors for lighting controls.

**Formula.**

```
LPD_zone = Σ P_lamp(zone) / A_zone             (W/m²)
Compliance: LPD_zone ≤ LPD_allow,zone  (with control adjustment: P_lamp,adj = P_lamp × f_control)
```

| Symbol | Meaning | Unit |
|---|---|---|
| P_lamp | Rated input power of lamps/luminaires incl. control gear | W |
| A_zone | Floor area of the zone (interior, verandah/balcony, Class 10a) | m² |
| f_control | Adjustment factor for qualifying controls (e.g. dimmers, motion sensors) ⚠PH | – |

**Table values.** `NCC.LIGHTING` (interior / outdoor / class10a) ⚠PH ⚑ED; `NCC.LIGHTING_CONTROLS` (adjustment factors) ⚠PH ⚑ED.

**Worked example.** ‡ITV allowances 5 / 4 / 3 W/m² (interior / alfresco / garage).
Interior: 50 × 8 W + 4 × 12 W = 448 W over 240 m² → **1.87 W/m²** ✓. Alfresco: 4 × 8 W = 32 W / 20 m² → **1.60 W/m²** ✓.
Garage: 2 × 20 W / 40 m² → **1.00 W/m²** ✓.

**Common mistakes.**
- Using lamp watts without driver/transformer losses.
- Counting the garage in the interior area.
- Plug-in lamps – check what the NCC excludes or includes.

---

<a id="calc.ev"></a>
### 2.14 EV charger load and effect on maximum demand — `calc.ev`

**Purpose.** EV chargers are large, long-duration loads that can push MD beyond single-phase limits.

**Source.** AS/NZS 3000 Appendix C (EV allowance) and EV clauses ⚑ED; DNSP/SIR rules on EV charging and load
management ⚑DNSP; charger manufacturer installation instructions.

**Formula.**

```
I_EV = P_EV / U₀                (single phase)
I_EV = P_EV / (√3 × U)          (three phase)
MD_with_EV = MD_without_EV + A_EV
A_EV = I_EV (unmanaged) | A_EV,managed (DLM: per the rule allowed for a commissioned load-management system ⚠PH)
EV circuit: I_B = I_EV (continuous) → I_N ≥ I_B, I_z ≥ I_N
```

**Worked example.** 7.4 kW → 32.17 A, nameplate 32 A. MD without EV 80.96 A; unmanaged +32 → 112.96 A ✗ (‡ITV
limit 100 A). DLM ‡ITV managed allowance 16 A → **96.96 A** ✓. Three-phase alternative: 11 kW → 11 000/(√3 × 400) = **15.88 A/phase**.

**Common mistakes.**
- Treating the charger as diversified like socket outlets – it runs for hours at full current.
- Claiming DLM without a CT on the consumer mains and documented settings.
- Not checking the charger's RCD/DC fault protection requirement.

---

<a id="calc.pv"></a>
### 2.15 Solar PV – array, string voltage, inverter and cables — `calc.pv`

**Purpose.** Make sure the PV array voltage never exceeds equipment or domestic limits in cold weather, the
inverter MPPT works in hot weather, the inverter is sized within rules, and DC/AC cables are rated and keep
voltage drop/rise within limits.

**Source.** AS/NZS 5033 (PV array: maximum voltage, current factors, cable sizing, string protection, domestic
voltage limit) ⚑ED; AS/NZS 4777.1 (inverter installation, AC voltage rise limit) ⚑ED; Clean Energy Regulator /
CEC rules for array-to-inverter ratio (scheme rules, not a Standard) ⚑ED; DNSP export limits ⚑DNSP.

**Formula.**

```
Cold Voc per module:   V_oc,max = V_oc,STC × [1 + β_Voc × (T_min − 25)]
String Voc:            V_string,max = N_s × V_oc,max  ≤ min(V_inv,max DC, V_domestic,max)
Hot Vmp per module:    V_mp,min = V_mp,STC × [1 + β_Vmp × (T_cell,max − 25)]
String Vmp (hot):      N_s × V_mp,min ≥ V_MPPT,min
Design current:        I_sc,max = k_Isc × I_sc,STC × N_p        (k_Isc ⚠PH)
Array/inverter ratio:  R = P_array,STC / P_inv,AC ≤ R_max
DC VD:                 V_d = 2 × I_mp × L × R_T / 1000 ;  % of N_s × V_mp,STC
AC voltage rise:       V_rise = Σ 2 × I_inv × L × R_T / 1000 (inverter → point of supply) ≤ rise limit
I_inv = P_inv / U₀
```

| Symbol | Meaning | Unit |
|---|---|---|
| β_Voc, β_Vmp | Temperature coefficients (datasheet), negative, per °C | /°C |
| T_min | Lowest expected ambient at site (BoM records) | °C |
| T_cell,max | Highest expected cell temperature (ambient + rise for mounting type) | °C |
| N_s, N_p | Modules in series per string; strings in parallel | – |
| k_Isc | Current factor applied to I_sc for sizing ⚠PH | – |

**Table values.** `AS5033.RULES` rows `v_domestic_max`, `k_isc`, `string_protection_strings`, `dc_vd_max_pct` ⚠PH ⚑ED;
`AS4777.RULES` row `voltage_rise_max_pct` ⚠PH ⚑ED; `CER.RULES` row `array_inverter_ratio_max` ⚠PH;
`VIC.RULES` / `VIC.DNSP.<id>` row `export_limit_kW` ⚠PH ⚑DNSP. PV cable derated rating: entered by the designer.

**Worked example.** Module (datasheet ‡): V_oc 48.0 V, V_mp 40.5 V, I_sc 11.5 A, I_mp 10.9 A, β = −0.26 %/°C
(used for V_mp too – the app warns to use the datasheet V_mp coefficient where given). T_min = −2 °C (‡, use
BoM data for the site), T_cell,max = 70 °C (‡).

- V_oc,max = 48.0 × [1 + (−0.0026)(−27)] = 48.0 × 1.0702 = **51.37 V**
- One string of 15: 15 × 51.37 = **770.5 V** (from the unrounded 51.370 V) > ‡ITV 600 V domestic limit ✗ → **fix: two strings, 8 + 7, one per MPPT**
- 8 × 51.37 = **411.0 V** ≤ 600 V and ≤ inverter max ‡600 V ✓
- V_mp,min = 40.5 × [1 + (−0.0026)(45)] = 40.5 × 0.883 = **35.76 V**; 7 × 35.76 = **250.3 V** ≥ MPPT min ‡120 V ✓
- I_sc,max = ‡ITV 1.25 × 11.5 = **14.38 A** per string → 4 mm² PV cable, ‡ITV derated I_z 40 A ✓; one string per MPPT → no string fuse (‡ITV rule)
- Ratio: 6.6 / 5.0 = **1.32** ≤ ‡ITV 1.33 ✓
- DC VD, 20 m, 4 mm² at 70 °C (R = 4.310 × 1.1965 = 5.157 mΩ/m ⓕ): 2 × 10.9 × 20 × 5.157/1000 = **2.25 V** = 0.79 % of 7 × 40.5 = 283.5 V ✓
- AC: I_inv = 5000/230 = **21.74 A**; inverter → MSB 12 m 6 mm² 75 °C: 2 × 21.74 × 12 × 3.495/1000 = 1.82 V; plus consumer mains 2 × 21.74 × 4 × 0.879/1000 = 0.15 V → V_rise = **1.98 V = 0.86 %** ≤ ‡ITV 2 % ✓
- Export: 5 kW ≤ ‡ITV DNSP limit 5 kW/phase ✓ (else set export limiting).

**Common mistakes.**
- Using 25 °C or average winter temperature instead of the record low for cold V_oc.
- Checking V_oc against the inverter but not against the domestic array voltage limit.
- Forgetting voltage *rise* includes the consumer mains up to the point of supply.
- Not applying the current factor to I_sc for DC cable and isolator ratings.

---

<a id="calc.battery"></a>
### 2.16 Battery system calculations — `calc.battery`

**Purpose.** Size DC cabling and protection, confirm location/clearance limits and, if relevant, backup duration.

**Source.** AS/NZS 5139 (battery system installation: location restrictions, clearances, DC overcurrent
protection and isolation, cable sizing, signage) ⚑ED; AS/NZS 4777.1 for the inverter; manufacturer instructions
(pre-assembled integrated BESS often has its own requirements); DNSP rules ⚑DNSP.

**Formula.**

```
I_dc,max  = P_max,discharge / (V_batt,min × η)
DC cable:    I_z ≥ max(I_dc,max × k_batt, I_N,dc)      (k_batt per manufacturer/standard ⚠PH)
DC device:   breaking capacity ≥ I_sc,battery (manufacturer prospective DC short-circuit current)
Backup time: t = E_usable / P_backup
E_usable = E_nominal × DoD
MD:          include battery charging from the grid as a load if configured
```

**Table values.** `AS5139.RULES` row `k_batt` (optional – a manufacturer value can be entered instead) ⚠PH ⚑ED. Location, clearances, isolation and signage are a checklist the designer confirms against AS/NZS 5139.

**Worked example.** 10 kWh LFP, nominal 51.2 V, ‡ minimum 48 V, η = 0.96, max discharge 5 kW:
I_dc,max = 5000/(48 × 0.96) = **108.5 A**. With ‡ITV k_batt = 1.25 → I_z ≥ 135.6 A → cable per derated tables
(⚠PH). Manufacturer ‡ prospective DC fault 6 kA → DC breaker/fuse rated ≥ 6 kA DC.
Usable 10 × 0.95 = 9.5 kWh; backup circuits 1.5 kW → **6.3 h**. Location: garage wall, not in a habitable room,
clearances per ⚠PH rules. Charging only from PV → not added to MD (flag shown).

**Common mistakes.**
- Using nominal instead of minimum battery voltage for maximum current.
- AC-rated breakers used on DC.
- Battery placed in a location that AS/NZS 5139 excludes, found only at inspection.

---

<a id="calc.hot-water"></a>
### 2.17 Hot water – heat pump, electric storage and off-peak circuits — `calc.hot-water`

**Purpose.** Size the water heater circuit and decide whether it goes on a DNSP controlled-load (off-peak) circuit.

**Source.** AS/NZS 3000 Appendix C groups E/F ⚑ED; Victorian SIR and DNSP controlled-load requirements
(availability, metering, timeswitch/relay, whether boost is allowed) ⚑DNSP; manufacturer data (heat pumps may
have an electric boost element).

**Formula.**

```
I_FL = P / U₀
I_B  = max(compressor input current, element current) (or both, if they can run together per the manufacturer)
MD allowance per Table C1 group F/E (⚠PH)
Controlled load: circuit wired via DNSP-controlled contactor/meter element (⚑DNSP)
```

**Worked example.** Heat pump 1.0 kW → 4.35 A; no element. Circuit 2.5 mm², 16 A (manufacturer requirement), on
a ‡ DNSP controlled-load supply if the client wants off-peak. A 3.6 kW storage heater instead: 15.65 A → 20 A
circuit; MD allowance ‡ITV full load 15.65 A.

**Common mistakes.**
- Missing the boost element current on heat pumps.
- Wiring a heat pump on a controlled-load window too short for its recovery time.
- Not checking the DNSP still offers the controlled-load tariff/arrangement.

---

<a id="calc.phase-balance"></a>
### 2.18 Load balancing across phases (three-phase supply) — `calc.phase-balance`

**Purpose.** Distribute single-phase loads so that each phase carries a similar demand, the heaviest phase
sets the cable/switch size, and neutral current is reduced.

**Source.** AS/NZS 3000 Appendix C (MD per phase) ⚑ED; Victorian SIR (balancing requirements, if any) ⚑DNSP.

**Formula.**

```
MD_p = Σ allowances on phase p (Table C1 applied per phase)
I_avg = (MD_L1 + MD_L2 + MD_L3) / 3
Imbalance % = 100 × (max(MD_p) − I_avg) / I_avg
Neutral (resistive loads, 120° apart):
I_N = √( I_1² + I_2² + I_3² − I_1 I_2 − I_2 I_3 − I_3 I_1 )
```

**Worked example** (same house, three phase, EV 11 kW three phase; allowances ‡ITV):

| Load | L1 | L2 | L3 |
|---|---|---|---|
| Lighting 58 pts | 4.00 | | |
| 10 A outlets (24 pts per phase: 8 + 4) | 12.00 | 12.00 | 12.00 |
| Cooking | 23.91 | | |
| Ducted AC (0.75 × 21.74) | | 16.30 | |
| Split AC (0.75 × 6.52) | | | 4.89 |
| HWS | | 4.35 | |
| 15 A outlet | | | 7.50 |
| EV 11 kW | 15.88 | 15.88 | 15.88 |
| **Total** | **55.79** | **48.53** | **40.27** |

I_avg = 48.20; imbalance = (55.79 − 48.20)/48.20 = **15.8 %**. The app lists the single moves from the heaviest to the lightest phase that improve the balance, best first; moving lighting to L3 →
L1 51.79, L3 44.27 → I_avg 48.20, imbalance (51.79 − 48.20)/48.20 = **7.5 %**. Neutral: √(51.79² + 48.53² + 44.27² − 51.79×48.53 − 48.53×44.27 − 44.27×51.79) = **6.53 A**.
Note the socket-outlet allowance totals 36 A across three phases vs 20 A on one phase – the "first points" allowance restarts on each phase.

**Common mistakes.**
- Balancing connected load instead of MD.
- Putting all lighting on one phase (also a loss-of-supply issue).
- Forgetting non-linear loads (EV, inverters) produce neutral currents the simple formula does not show.

---

<a id="calc.verification"></a>
### 2.19 Verification tests on completion — `calc.verification`

**Purpose.** Prove the installation is safe before energising and certify it: continuity, insulation resistance,
polarity, correct circuit connections, earth fault loop impedance, RCD operation.

**Source.** AS/NZS 3000 Section 8 (verification: mandatory tests and pass values) ⚑ED; AS/NZS 3017 (test
methods, instruments, and pass values/tables for measured resistance) ⚑ED; Energy Safe Victoria certificate (COES) requirements.

**Formula.**

```
Insulation resistance:  IR_measured ≥ IR_min at test voltage V_test        (⚠PH)
Expected R_phe (20 °C): R_phe,calc = L × (ρ₂₀/S_ph + ρ₂₀/S_pe)
Compare:                R_phe,meas ≈ R_phe,calc (within tolerance ⚠PH; large difference ⇒ wrong cable/length/joint)
Operating-temperature check:
  Z_s,op = Z_ext,meas + R_phe,meas × [1 + α₂₀(θ_op − θ_meas)]  ≤ Z_s,max
  (or compare measured values with AS/NZS 3017 maximum measured-value tables ⚠PH)
Main earthing conductor and PE continuity: R ≤ R_max ⚠PH
RCD: t_trip at I_Δn ≤ t_max ⚠PH
```

**Table values.** `AS3000.VERIFY` rows `ir_test_voltage_V`, `ir_min_MOhm`, `rcd_trip_max_ms`, `mec_continuity_max_ohm`,
`rphe_tolerance_pct` ⚠PH ⚑ED. The hot correction uses the copper temperature coefficient α₂₀ ⓕ; the operating temperature is the
cable's rating temperature (conservative). Where AS/NZS 3017 measured-value tables are used instead, compare against those.

**Worked example.** GPO circuit 25 m 2.5/2.5 mm²: R_phe,calc = 25 × (6.896 + 6.896)/1000 = **0.345 Ω**;
measured 0.36 Ω → within ‡ITV ±10 % ✓. Measured Z_ext = 0.30 Ω at 20 °C.
Z_s,op = 0.30 + 0.36 × 1.21615 (to 75 °C) = **0.738 Ω** ≤ 1.15 Ω ✓.
IR at ‡ITV 500 V DC: 200 MΩ ≥ ‡ITV 1 MΩ ✓. RCD: 22 ms ≤ ‡ITV 300 ms ✓.

**Common mistakes.**
- Leaving surge protective devices, electronic loads or LED drivers connected during IR testing (false fails or damage).
- Comparing cold measured loop impedance directly with hot design limits.
- Testing loop impedance with RCDs that trip during the test and recording "pass".

---

## 3. Quick-reference summary

| ID | Check | Formula | Limit / data key |
|---|---|---|---|
| `calc.md` | Maximum demand | MD_p = Σ A_g | ≤ `VIC.SIR.single_phase_max` ⚠PH; allowances `AS3000.TC1.*` ⚠PH |
| `calc.cooking` | Cooking group | A_C = rule_C(Σ P/U₀) | `AS3000.TC1.C.*` ⚠PH |
| `calc.mains` | Mains/submains | I_z ≥ I_B; I_z ≥ I_N; S ≥ S_min | `VIC.SIR.cm_min_size` ⚠PH |
| `calc.protection` | Coordination | I_B ≤ I_N ≤ I_z; I₂ ≤ 1.45 I_z | MS ≥ MD and ≥ service fuse |
| `calc.ccc` | Derated capacity | I_z = I_t × k_g × k_θ × k_i × k_d × k_s | `AS3008.*` ⚠PH |
| `calc.vd` | Voltage drop | V_d = V_c I L/1000 ; 2IL(Rcosφ+Xsinφ)/1000 | Σ ≤ 5 % (11.5 V @ 230 V) ⚠PH |
| `calc.efli` | Loop impedance | Z_s ≤ U₀/I_a; L_max = 0.8U₀S_phS_pe/(I_aρ(S_ph+S_pe)) | `AS3000.TB1.*`, `AS3000.AppB.*` ⚠PH |
| `calc.pfc` | Fault current | I_pf = U₀/\|Z\|; I²t ≤ K²S² | Device kA ≥ I_pf; `VIC.SIR.fault_level_pos` ⚠PH |
| `calc.earthing` | MEC / PE size | Table lookup; S ≥ √(I²t)/K | `AS3000.T5_1.*` ⚠PH |
| `calc.bonding` | Bonding | S ≥ S_min | `AS3000.C5_6.*` ⚠PH |
| `calc.rcd` | RCDs | N_RCD ≥ ceil(N/n_max) | `AS3000.RULES` rcd_*, `AS3000.RCD_REQ` ⚠PH |
| `calc.conduit` | Conduit fill | Σπd²/4 ÷ πD²/4 ≤ F_max | `AS3000.CONDUIT_FILL`, `MFR.CABLE_OD`, `MFR.CONDUIT_ID` ⚠PH |
| `calc.ncc-lighting` | Lighting power | LPD = ΣP/A | `NCC.LIGHTING`, `NCC.LIGHTING_CONTROLS` ⚠PH |
| `calc.ev` | EV | I = P/U₀ or P/(√3U) | Managed allowance ⚠PH |
| `calc.pv` | PV | V_oc,max = V_oc[1+β(T_min−25)]; ratio; rise | `AS5033.RULES`, `AS4777.RULES`, `CER.RULES` ⚠PH |
| `calc.battery` | Battery | I = P/(V_min η); t = E_usable/P | `AS5139.RULES` ⚠PH |
| `calc.hot-water` | Hot water | I = P/U₀ | DNSP controlled load ⚑DNSP |
| `calc.phase-balance` | Phase balance | Imb% = 100(max−avg)/avg; I_N formula | SIR ⚑DNSP |
| `calc.verification` | Testing | R_phe = L(ρ/S_ph + ρ/S_pe); hot correction | `AS3000.VERIFY` ⚠PH |

---

## 4. Full worked design – the example house, end to end

All Standard-derived values are ‡ITV. The point is to show how results flow from one step to the next.

| Step | Input from earlier steps | Calculation | Result | Status |
|---|---|---|---|---|
| 1 MD | Load list (§1) | Table C1 rules (`calc.md`) | 112.96 A unmanaged → 96.96 A with EV DLM | ✗ → ✓ after fix |
| 2 Consumer mains | MD 96.96 A | Smallest S with I_z ≥ MD (`calc.mains`) | 2 × 1C 25 mm² Cu 90 °C, I_z 108 A | ✓ |
| 2b Submain DB-G | Sub-board loads 40 A | `calc.ccc` | 10 mm² 2C+E, I_z 45.6 A | ✓ |
| 3 Main switch / devices | MD; service fuse | `calc.protection` | 100 A main switch; per-circuit I_N in schedule | ✓ |
| 4 Final subcircuit cables | I_N per circuit; install method | `calc.ccc` | GPO 2.5 mm² rerouted clear of batts (20.28 A) | ✗ → ✓ |
| 5 Voltage drop | Steps 2, 2b, 4 sizes & lengths | `calc.vd` running totals | Worst point kitchen GPO 9.07 V (3.94 %) – total ✓, final share ⚠ | ✓ / ⚠ |
| 6 Loop impedance | Sizes, lengths, device curves | `calc.efli` | GPO L_max 51.1 m; EV Z_s 0.508 Ω ≤ 0.719 Ω | ✓ |
| 7 Fault current | DNSP fault level, mains | `calc.pfc` | 8.46 kA at MSB → 10 kA devices or cascade | ✗ → fix |
| 8 Earthing/bonding | Mains size 25 mm² | `calc.earthing`, `calc.bonding` | MEC per Table 5.1 (‡10 mm²); bond ‡4 mm² | ✓ |
| 9 RCDs | Circuit list | `calc.rcd` | RCBO per circuit; EV RCD type per charger | ✓ |
| 10 Conduit | Mains cable ODs | `calc.conduit` | 32 mm conduit, 30.9 % | ✓ |
| 11 NCC lighting | Luminaire schedule, areas | `calc.ncc-lighting` | 1.87 / 1.60 / 1.00 W/m² | ✓ |
| 12 PV | Module data, T_min, inverter | `calc.pv` | 2 strings (8 + 7); 411 V max; rise 0.86 % | ✗ → ✓ |
| 12b Battery | Battery data | `calc.battery` | DC I 108.5 A; ≥ 6 kA DC device | ✓ |
| 13 Phase balance | n/a single phase (three-phase variant: 15.8 % → 7.5 % after moving lighting) | `calc.phase-balance` | – | – |

### 4.1 Circuit schedule (example output)

| Cct | Description | Board | Device | Curve | I_N (A) | RCD | Cable | Length (m) | I_z (A) | V_d circuit (V) | Running % | L_max EFLI (m) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Lights – living/kitchen | MSB | RCBO | C | 10 | own 30 mA | 1.5 TPS | 30 | ‡ | ‡ | ‡ | ‡ |
| 4 | GPOs – kitchen | MSB | RCBO | C | 20 | own 30 mA | 2.5 TPS | 25 | 20.28 | 8.39 | 3.94 ⚠ | 51.1 |
| 10 | Cooktop | MSB | RCBO | C | 32 | own 30 mA | 6 TPS | 14 | ‡ | 3.13 | 2.25 | ‡ |
| 12 | Ducted AC | MSB | RCBO | C | 25 | own 30 mA | 4 TPS | 15 | ‡ | 3.42 | 1.78 | ‡ |
| 14 | Inverter AC | MSB | per mfr | C | 32 | per mfr | 6 TPS | 12 | ‡ | rise 1.82 | rise 0.86 | ‡ |
| 15 | Submain DB-G | MSB | MCB | C | 40 | at DB-G | 10 2C+E | 18 | 45.6 | 3.17 | 1.67 | – |
| G1 | EV charger | DB-G | RCBO (type per charger) | C | 32 | own | 6 2C+E X-90 | 5 | ‡ | 1.17 | 2.18 | Z_s 0.508 Ω ✓ |

(‡ = to be calculated by the app once real table data is entered.)

---

## 5. How this file is used

- **Reference library:** each `<a id="calc.*">` section becomes one library entry; the app parses the
  headings Purpose / Source / Formula / Limits / Worked example / Common mistakes.
- **Unit tests:** every worked example becomes a test fixture (`tests/fixtures/<calc-id>.itv.json`) that runs
  the engine with the **‡ITV values injected as test data**, independent of the real standards data. A second
  set of "golden" tests can be added from your licensed copies once the data layer is filled.
- **Data layer:** every data key above is a table/row in `data/standards/…` with status `placeholder` until you
  enter and verify it.
