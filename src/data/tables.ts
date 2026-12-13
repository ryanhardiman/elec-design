// Table definitions (structure only). No Standards values here.
import type { ColumnDef, Row, StandardId, StandardInfo, TableDef } from './types';
import { JURISDICTIONS } from './jurisdictions';
import {
  AMBIENT_AIR_COLS,
  AMBIENT_GROUND_COLS,
  CABLE_TYPES,
  GROUPING_ARRANGEMENTS,
  GROUPING_MAX_COLS,
  INSTALL_METHODS,
  CONDUIT_NOMINAL_MM,
  CONDUIT_TYPES,
  MCB_CURVES,
  NCC_CONTROLS,
  NCC_ZONES,
  RCD_CATEGORIES,
  SIZES_MM2,
  ZS_TABLE_RATINGS,
} from './catalogue';

export const STANDARDS: StandardInfo[] = [
  { id: 'AS3000', name: 'AS/NZS 3000 Wiring Rules', defaultEdition: '2018 (with amendments)', notes: 'Confirm whether a later edition applies.' },
  { id: 'AS3008_1_1', name: 'AS/NZS 3008.1.1 Selection of cables', defaultEdition: '2017 (with amendments)', notes: '' },
  { id: 'AS3017', name: 'AS/NZS 3017 Verification guidelines', defaultEdition: '2022', notes: '' },
  { id: 'AS4777_1', name: 'AS/NZS 4777.1 Inverter installation', defaultEdition: '2024', notes: '' },
  { id: 'AS5033', name: 'AS/NZS 5033 PV arrays', defaultEdition: '2021 (with amendments)', notes: '' },
  { id: 'AS5139', name: 'AS/NZS 5139 Battery systems', defaultEdition: '2019', notes: '' },
  { id: 'NCC', name: 'National Construction Code – Housing Provisions', defaultEdition: 'NCC 2022', notes: 'Free from the ABCB.' },
  ...JURISDICTIONS.map((j) => ({ id: `${j.id}_SIR` as StandardId, name: j.sirName, defaultEdition: 'Current edition', notes: j.status === 'template' ? 'Template state – not yet reviewed.' : 'Free from the distributors.' })),
  { id: 'DNSP', name: 'Distributor technical requirements', defaultEdition: 'Current', notes: '' },
  { id: 'CER', name: 'Clean Energy Regulator / Solar Accreditation Australia scheme rules', defaultEdition: 'Current', notes: 'Scheme rules, not a Standard.' },
];

// ---------- Maximum demand (Appendix C Table C1) ----------

export const MD_RULE_TYPES = ['points', 'percent', 'percent_or_fixed', 'full', 'fixed'] as const;
export type MdRuleType = (typeof MD_RULE_TYPES)[number];

export const MD_GROUPS = [
  { id: 'lighting', name: 'Lighting points' },
  { id: 'socket10', name: '10 A socket-outlet points' },
  { id: 'socket15_20', name: '15 A and 20 A socket outlets' },
  { id: 'cooking_range', name: 'Cooking – single range' },
  { id: 'cooking_separate', name: 'Cooking – separate oven(s) and cooktop(s)' },
  { id: 'heating_ac', name: 'Fixed space heating and air conditioning' },
  { id: 'storage_water', name: 'Storage water heaters (incl. heat pump)' },
  { id: 'inst_water', name: 'Instantaneous water heaters' },
  { id: 'pool_spa', name: 'Pool and spa heating/pumps' },
  { id: 'ev', name: 'EV charging equipment (unmanaged)' },
  { id: 'other_fixed', name: 'Other fixed appliances' },
] as const;
export type MdGroupId = (typeof MD_GROUPS)[number]['id'];

const tc1Columns: ColumnDef[] = [
  { id: 'group', label: 'Group', type: 'string', key: true },
  { id: 'rule', label: 'Rule type', type: 'string', options: [...MD_RULE_TYPES] },
  { id: 'a_first', label: 'A for first points', type: 'number', unit: 'A' },
  { id: 'n_first', label: 'First points (count)', type: 'number' },
  { id: 'a_step', label: 'A per further step', type: 'number', unit: 'A' },
  { id: 'n_step', label: 'Points per step', type: 'number' },
  { id: 'percent', label: 'Percent of connected', type: 'number', unit: '%' },
  { id: 'fixed_a', label: 'Fixed / minimum', type: 'number', unit: 'A' },
  { id: 'note', label: 'Note (clause/table ref)', type: 'string' },
];

// ---------- Rules (single values) ----------

export interface RuleDef {
  id: string;
  label: string;
  unit?: string;
}

const rulesColumns: ColumnDef[] = [
  { id: 'rule', label: 'Rule', type: 'string', key: true },
  { id: 'value', label: 'Value', type: 'number' },
  { id: 'unit', label: 'Unit', type: 'string', key: true },
  { id: 'ref', label: 'Clause/section reference', type: 'string' },
];

export const AS3000_RULES: RuleDef[] = [
  { id: 'vd_limit_pct', label: 'Voltage drop limit, point of supply to any point', unit: '%' },
  { id: 'vd_limit_onsite_tx_pct', label: 'Voltage drop limit where supplied from an on-site transformer', unit: '%' },
  { id: 'lmax_voltage_factor', label: 'Appendix B max-length formula: fraction of U₀ assumed available at the circuit origin', unit: '' },
  { id: 'rho_fault', label: 'Appendix B max-length formula: copper resistivity at fault temperature', unit: 'Ω·mm²/m' },
  { id: 'disconnect_final_s', label: 'Max disconnection time – final subcircuits (socket outlets / hand-held)', unit: 's' },
  { id: 'disconnect_other_s', label: 'Max disconnection time – other circuits (e.g. submains)', unit: 's' },
  { id: 'mec_min_mm2', label: 'Minimum main earthing conductor size (copper)', unit: 'mm²' },
  { id: 'bond_min_mm2', label: 'Minimum equipotential bonding conductor size (copper)', unit: 'mm²' },
  { id: 'rcd_idn_max_mA', label: 'Maximum rated residual current I_Δn of RCDs for domestic final subcircuits', unit: 'mA' },
  { id: 'rcd_max_circuits', label: 'Maximum number of final subcircuits protected by one RCD (domestic)', unit: '' },
  { id: 'rcd_lighting_spread', label: 'Lighting circuits must be spread over more than one RCD where there is more than one (1 = yes, 0 = no)', unit: '' },
];

export const SUPPLY_RULES: RuleDef[] = [
  { id: 'single_phase_max_A', label: 'Largest maximum demand per phase accepted on a single-phase service', unit: 'A' },
  { id: 'service_fuse_A', label: 'Typical service fuse rating (single phase)', unit: 'A' },
  { id: 'cm_min_size_mm2', label: 'Minimum consumer mains conductor size (copper)', unit: 'mm²' },
  { id: 'fault_level_kA', label: 'Declared prospective fault level at the point of supply', unit: 'kA' },
  { id: 'export_limit_kW', label: 'Inverter export limit per phase without further assessment', unit: 'kW' },
  { id: 'source_x_r', label: 'Supply X/R ratio at the point of supply (for fault-current calculation)', unit: '' },
  { id: 'zext_ohm', label: 'External earth fault loop impedance at the point of supply (if declared)', unit: 'Ω' },
  { id: 'phase_imbalance_max_pct', label: 'Largest allowed imbalance between phases on a three-phase service (if the SIR/distributor sets one)', unit: '%' },
];

export const VERIFY_RULES: RuleDef[] = [
  { id: 'ir_test_voltage_V', label: 'Insulation resistance test voltage (230/400 V installation)', unit: 'V' },
  { id: 'ir_min_MOhm', label: 'Minimum insulation resistance', unit: 'MΩ' },
  { id: 'rcd_trip_max_ms', label: 'Maximum RCD tripping time at I_Δn', unit: 'ms' },
  { id: 'mec_continuity_max_ohm', label: 'Maximum resistance of the main earthing conductor', unit: 'Ω' },
  { id: 'rphe_tolerance_pct', label: 'Allowed difference between measured and calculated R_phe (AS/NZS 3017 guidance or your own practice)', unit: '%' },
];

export const AS5033_RULES: RuleDef[] = [
  { id: 'v_domestic_max', label: 'Maximum PV array voltage for a domestic installation', unit: 'V' },
  { id: 'k_isc', label: 'Current factor applied to I_sc for PV cable and device sizing', unit: '' },
  { id: 'string_protection_strings', label: 'Number of parallel strings (per MPPT) at which string overcurrent protection is required', unit: '' },
  { id: 'dc_vd_max_pct', label: 'Recommended maximum PV DC voltage drop', unit: '%' },
];

export const AS4777_RULES: RuleDef[] = [{ id: 'voltage_rise_max_pct', label: 'Maximum voltage rise, inverter to point of supply', unit: '%' }];

export const CER_RULES: RuleDef[] = [{ id: 'array_inverter_ratio_max', label: 'Maximum PV array to inverter capacity ratio', unit: '' }];

export const AS5139_RULES: RuleDef[] = [{ id: 'k_batt', label: 'Factor applied to the maximum battery DC current for cable and device sizing (if the Standard or manufacturer gives one)', unit: '' }];

function rulesTableDef(key: string, standardId: TableDef['standardId'], source: string, title: string, rules: RuleDef[], usedBy: string[], optional = false): TableDef {
  return { key, standardId, source, title, description: 'Single values used by the calculations.', columns: rulesColumns, templateRows: rulesTemplate(rules), usedBy, dependsOn: ['edition'], optional };
}

function rulesTemplate(rules: RuleDef[]): Row[] {
  return rules.map((r) => ({ rule: r.id, value: null, unit: r.unit ?? '', ref: null }));
}

// ---------- AS/NZS 3008.1.1 ----------

function cccDef(ct: (typeof CABLE_TYPES)[number]): TableDef {
  return {
    key: `AS3008.CCC.${ct.id}`,
    standardId: 'AS3008_1_1',
    source: 'Current-carrying capacity tables (e.g. Tables 4–21) – select the table for this cable type',
    title: `Current ratings – ${ct.name}`,
    description: `Continuous current-carrying capacity (A) at the table reference ambient, conductor at ${ct.ratingTempC} °C, for each installation method. Leave a cell blank if the method does not apply.`,
    columns: [
      { id: 'size_mm2', label: 'Size', type: 'number', unit: 'mm²', key: true },
      ...INSTALL_METHODS.map((m) => ({ id: m.id, label: m.name, type: 'number' as const, unit: 'A' })),
    ],
    templateRows: ct.sizes.map((s) => ({ size_mm2: s, ...Object.fromEntries(INSTALL_METHODS.map((m) => [m.id, null])) })),
    usedBy: ['calc.ccc', 'calc.mains'],
    dependsOn: ['edition'],
    entryNotes: 'Paste the size column and one column per installation method in the order shown. Single-phase (two loaded conductors) values.',
  };
}

function vcDef(ct: (typeof CABLE_TYPES)[number]): TableDef {
  return {
    key: `AS3008.VC.${ct.id}`,
    standardId: 'AS3008_1_1',
    source: 'Voltage drop tables (e.g. Tables 40–42)',
    title: `Voltage drop (mV/A.m) – ${ct.name}`,
    description: `Unit voltage drop V_c at conductor temperature ${ct.ratingTempC} °C. Single-phase and three-phase values.`,
    columns: [
      { id: 'size_mm2', label: 'Size', type: 'number', unit: 'mm²', key: true },
      { id: 'vc_1ph', label: 'V_c single phase', type: 'number', unit: 'mV/A.m' },
      { id: 'vc_3ph', label: 'V_c three phase', type: 'number', unit: 'mV/A.m' },
    ],
    templateRows: ct.sizes.map((s) => ({ size_mm2: s, vc_1ph: null, vc_3ph: null })),
    usedBy: ['calc.vd'],
    dependsOn: ['edition'],
  };
}

const groupingCols: ColumnDef[] = [
  { id: 'arrangement', label: 'Arrangement', type: 'string', key: true },
  ...Array.from({ length: GROUPING_MAX_COLS }, (_, i) => ({
    id: `n${i + 1}`,
    label: i + 1 === GROUPING_MAX_COLS ? `${i + 1}+ circuits` : `${i + 1} circuit${i ? 's' : ''}`,
    type: 'number' as const,
  })),
];

function insulDef(ct: (typeof CABLE_TYPES)[number]): TableDef {
  return {
    key: `AS3008.INSUL.${ct.id}`,
    standardId: 'AS3008_1_1',
    source: 'Current-carrying capacity tables – columns for cables in thermal insulation (Clause 3.4.3)',
    title: `Current ratings in thermal insulation – ${ct.name}`,
    description:
      'Direct ratings (A) for cables partially or completely surrounded by thermal insulation, unenclosed or in a wiring enclosure. ' +
      'Where entered they replace the installation-method rating (ambient and grouping factors still apply). Leave blank where the Standard has no value.',
    columns: [
      { id: 'size_mm2', label: 'Size', type: 'number', unit: 'mm²', key: true },
      { id: 'partial_unenclosed', label: 'Partially surrounded, unenclosed', type: 'number', unit: 'A' },
      { id: 'complete_unenclosed', label: 'Completely surrounded, unenclosed', type: 'number', unit: 'A' },
      { id: 'partial_enclosed', label: 'Partially surrounded, enclosed', type: 'number', unit: 'A' },
      { id: 'complete_enclosed', label: 'Completely surrounded, enclosed', type: 'number', unit: 'A' },
    ],
    templateRows: ct.sizes.map((s) => ({ size_mm2: s, partial_unenclosed: null, complete_unenclosed: null, partial_enclosed: null, complete_enclosed: null })),
    usedBy: ['calc.ccc'],
    dependsOn: ['edition'],
    optional: true,
  };
}

function ambientDef(kind: 'air' | 'ground'): TableDef {
  const cols = kind === 'air' ? AMBIENT_AIR_COLS : AMBIENT_GROUND_COLS;
  return {
    key: kind === 'air' ? 'AS3008.AMBIENT_AIR' : 'AS3008.AMBIENT_GROUND',
    standardId: 'AS3008_1_1',
    source: 'Ambient temperature rating factors (e.g. Table 27)',
    title: `Ambient temperature factors – ${kind}`,
    description: `Rating factor by conductor operating temperature (row) and ${kind} ambient temperature (column).`,
    columns: [
      { id: 'conductor_c', label: 'Conductor temp', type: 'number', unit: '°C', key: true },
      ...cols.map((c) => ({ id: `t${c}`, label: `${c} °C`, type: 'number' as const })),
    ],
    templateRows: [60, 75, 90, 110].map((t) => ({ conductor_c: t, ...Object.fromEntries(cols.map((c) => [`t${c}`, null])) })),
    usedBy: ['calc.ccc'],
    dependsOn: ['edition'],
    entryNotes: 'Where an ambient is between two columns the app uses the next higher ambient (conservative).',
  };
}

/** Victorian distributors (kept for older imports; use jurisdiction(state).distributors). */
export const DNSP_NAMES_LIST = JURISDICTIONS[0].distributors;

export const TABLE_DEFS: TableDef[] = [
  {
    key: 'AS3000.TC1',
    standardId: 'AS3000',
    source: 'Appendix C, Table C1 (single domestic installation, per phase) and its notes',
    title: 'Maximum demand allowances – domestic',
    description:
      'One row per load group. Choose the rule type that matches how the table states the allowance: ' +
      'points = A_first for the first n_first points plus A_step for each further n_step points or part; ' +
      'percent = % of connected current; percent_or_fixed = the greater of % of connected and the fixed value; ' +
      'full = full connected current; fixed = fixed value.',
    columns: tc1Columns,
    templateRows: MD_GROUPS.map((g) => ({ group: g.id, rule: null, a_first: null, n_first: null, a_step: null, n_step: null, percent: null, fixed_a: null, note: null })),
    usedBy: ['calc.md', 'calc.cooking', 'calc.ev'],
    dependsOn: ['edition'],
  },
  {
    key: 'AS3000.RULES',
    standardId: 'AS3000',
    source: 'Clause 3.6 (voltage drop), Appendix B, Section 5 and Clause 2.6 (RCDs) – check clause numbers in your edition',
    title: 'AS/NZS 3000 single-value limits',
    description: 'Limits used by the calculations.',
    columns: rulesColumns,
    templateRows: rulesTemplate(AS3000_RULES),
    usedBy: ['calc.vd', 'calc.efli', 'calc.earthing', 'calc.bonding', 'calc.rcd'],
    dependsOn: ['edition'],
  },
  ...CABLE_TYPES.map(cccDef),
  {
    key: 'AS3008.GROUPING',
    standardId: 'AS3008_1_1',
    source: 'Grouping derating factors (e.g. Tables 22–26)',
    title: 'Grouping factors',
    description: 'Derating factor by arrangement (row) and number of circuits grouped (column). The last column applies to that number or more. Leave a column blank where the Standard has none: the app then uses the next larger number of circuits (a lower factor).',
    columns: groupingCols,
    templateRows: GROUPING_ARRANGEMENTS.map((a) => ({ arrangement: a.id, ...Object.fromEntries(Array.from({ length: GROUPING_MAX_COLS }, (_, i) => [`n${i + 1}`, null])) })),
    usedBy: ['calc.ccc'],
    dependsOn: ['edition'],
  },
  ambientDef('air'),
  ambientDef('ground'),
  {
    key: 'AS3008.INSULATION',
    standardId: 'AS3008_1_1',
    source: 'Thermal insulation rating factors, only if your edition gives a factor (Clause 3.4.3 and notes)',
    title: 'Thermal insulation factors',
    description: 'Rating factor for cables in contact with building thermal insulation. Used only where the direct ratings in thermal insulation (tables "Current ratings in thermal insulation") are not entered.',
    columns: [
      { id: 'condition', label: 'Condition', type: 'string', key: true },
      { id: 'factor', label: 'Factor', type: 'number' },
      { id: 'note', label: 'Note', type: 'string' },
    ],
    templateRows: [
      { condition: 'partial', factor: null, note: null },
      { condition: 'complete', factor: null, note: null },
    ],
    usedBy: ['calc.ccc'],
    dependsOn: ['edition'],
    optional: true,
  },
  ...CABLE_TYPES.map(insulDef),
  ...CABLE_TYPES.map(vcDef),
  {
    key: 'AS3008.R',
    standardId: 'AS3008_1_1',
    source: 'Conductor a.c. resistance and reactance tables (e.g. Tables 34–35)',
    title: 'Conductor resistance and reactance (copper)',
    description: 'Used by the formula method. If blank, the app uses resistance derived from copper resistivity (marked as derived).',
    columns: [
      { id: 'size_mm2', label: 'Size', type: 'number', unit: 'mm²', key: true },
      { id: 'r_75', label: 'R at 75 °C', type: 'number', unit: 'mΩ/m' },
      { id: 'r_90', label: 'R at 90 °C', type: 'number', unit: 'mΩ/m' },
      { id: 'x', label: 'Reactance X', type: 'number', unit: 'mΩ/m' },
    ],
    templateRows: [1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120].map((s) => ({ size_mm2: s, r_75: null, r_90: null, x: null })),
    usedBy: ['calc.vd', 'calc.efli', 'calc.pfc'],
    dependsOn: ['edition'],
    optional: true,
  },
  {
    key: 'DEVICES.CURVES',
    standardId: 'AS3000',
    source: 'AS/NZS IEC 60898.1 instantaneous tripping ranges, or the manufacturer’s data',
    title: 'Circuit-breaker instantaneous trip ranges',
    description: 'Multiples of I_N bounding the instantaneous (magnetic) trip band. The upper value sets I_a for loop impedance checks.',
    columns: [
      { id: 'curve', label: 'Curve', type: 'string', key: true },
      { id: 'i_min_multiple', label: 'Lower multiple of I_N', type: 'number' },
      { id: 'i_max_multiple', label: 'Upper multiple of I_N (I_a)', type: 'number' },
    ],
    templateRows: MCB_CURVES.map((c) => ({ curve: c, i_min_multiple: null, i_max_multiple: null })),
    usedBy: ['calc.efli'],
    dependsOn: ['edition'],
  },
  {
    key: 'AS3000.TB1',
    standardId: 'AS3000',
    source: 'Appendix B – maximum earth fault-loop impedance table (e.g. Table B1)',
    title: 'Maximum earth fault-loop impedance Z_s (circuit breakers)',
    description: 'Optional. If entered, the table value is used as the limit; otherwise the app uses Z_s,max = U₀ / I_a from the trip ranges.',
    columns: [
      { id: 'curve', label: 'Curve', type: 'string', key: true },
      { id: 'rating_a', label: 'Rating', type: 'number', unit: 'A', key: true },
      { id: 'zs_max', label: 'Max Z_s', type: 'number', unit: 'Ω' },
    ],
    templateRows: MCB_CURVES.flatMap((c) => ZS_TABLE_RATINGS.map((r) => ({ curve: c, rating_a: r, zs_max: null }))),
    usedBy: ['calc.efli'],
    dependsOn: ['edition'],
    optional: true,
  },
  {
    key: 'AS3000.T5_1',
    standardId: 'AS3000',
    source: 'Section 5 – earthing conductor size table (e.g. Table 5.1), copper',
    title: 'Earthing conductor sizes',
    description: 'Minimum copper earthing conductor size for each active conductor size (main earthing conductor and protective earthing conductors).',
    columns: [
      { id: 'active_mm2', label: 'Active conductor', type: 'number', unit: 'mm²', key: true },
      { id: 'earth_mm2', label: 'Minimum earthing conductor', type: 'number', unit: 'mm²' },
    ],
    templateRows: SIZES_MM2.map((s) => ({ active_mm2: s, earth_mm2: null })),
    usedBy: ['calc.earthing'],
    dependsOn: ['edition'],
  },
  {
    key: 'AS3008.K',
    standardId: 'AS3008_1_1',
    source: 'Section 5 – short-circuit performance, constant K for copper conductors',
    title: 'Short-circuit constant K (copper)',
    description: 'K for the insulation type, between normal operating and short-circuit limiting temperatures.',
    columns: [
      { id: 'insulation', label: 'Insulation', type: 'string', key: true },
      { id: 'k', label: 'K', type: 'number', unit: 'A·s½/mm²' },
    ],
    templateRows: [
      { insulation: 'PVC', k: null },
      { insulation: 'XLPE', k: null },
    ],
    usedBy: ['calc.pfc', 'calc.earthing'],
    dependsOn: ['edition'],
  },
  {
    key: 'MFR.EARTH_SIZE',
    standardId: 'AS3008_1_1',
    source: 'Cable manufacturer data (multicore cable construction)',
    title: 'Integral earth size of multicore cables',
    description: 'Size of the earth conductor inside each multicore cable (e.g. flat TPS 2C+E). Used when a circuit does not state its earth size.',
    columns: [
      { id: 'cable', label: 'Cable type', type: 'string', key: true },
      { id: 'active_mm2', label: 'Active size', type: 'number', unit: 'mm²', key: true },
      { id: 'earth_mm2', label: 'Earth size', type: 'number', unit: 'mm²' },
    ],
    templateRows: CABLE_TYPES.filter((c) => c.form === 'multicore').flatMap((c) => c.sizes.map((s) => ({ cable: c.id, active_mm2: s, earth_mm2: null }))),
    usedBy: ['calc.efli', 'calc.earthing'],
    dependsOn: [],
  },
  {
    key: 'AS3000.RCD_REQ',
    standardId: 'AS3000',
    source: 'Clause 2.6.3 – additional protection by RCDs, domestic installations (circuits that require RCD protection)',
    title: 'Circuits that need RCD protection (domestic)',
    description: 'For each circuit category, enter 1 if the edition you use requires RCD protection for it in a domestic installation, 0 if not. Note any exceptions in the note column.',
    columns: [
      { id: 'category', label: 'Circuit category', type: 'string', key: true },
      { id: 'required', label: 'RCD required (1/0)', type: 'number' },
      { id: 'note', label: 'Note (clause / exception)', type: 'string' },
    ],
    templateRows: RCD_CATEGORIES.map((c) => ({ category: c.id, required: null, note: null })),
    usedBy: ['calc.rcd'],
    dependsOn: ['edition'],
  },
  {
    key: 'AS3000.CONDUIT_FILL',
    standardId: 'AS3000',
    source: 'Wiring systems – cables in conduit; Appendix C cable/conduit space factors',
    title: 'Maximum conduit fill (space factor)',
    description: 'Largest share of the conduit’s internal cross-section the cables may take up, by number of cables drawn in. "3" applies to three or more.',
    columns: [
      { id: 'cables', label: 'Number of cables', type: 'number', key: true },
      { id: 'max_fill_pct', label: 'Maximum fill', type: 'number', unit: '%' },
      { id: 'note', label: 'Note', type: 'string' },
    ],
    templateRows: [1, 2, 3].map((n) => ({ cables: n, max_fill_pct: null, note: null })),
    usedBy: ['calc.conduit'],
    dependsOn: ['edition'],
  },
  {
    key: 'MFR.CABLE_OD',
    standardId: 'AS3008_1_1',
    source: 'Cable manufacturer data sheets (overall dimensions)',
    title: 'Cable outside dimensions',
    description: 'Outside diameter of round cables. For flat cables (TPS) enter the width and height instead; the area is then taken as width × height.',
    columns: [
      { id: 'cable', label: 'Cable type', type: 'string', key: true },
      { id: 'size_mm2', label: 'Size', type: 'number', unit: 'mm²', key: true },
      { id: 'od_mm', label: 'Outside diameter', type: 'number', unit: 'mm' },
      { id: 'width_mm', label: 'Width (flat)', type: 'number', unit: 'mm' },
      { id: 'height_mm', label: 'Height (flat)', type: 'number', unit: 'mm' },
    ],
    templateRows: CABLE_TYPES.flatMap((c) =>
      (c.form === 'single' ? [...new Set([...SIZES_MM2.filter((s) => s >= 1.5 && s <= Math.max(...c.sizes)), ...c.sizes])].sort((a, b) => a - b) : c.sizes).map((s) => ({
        cable: c.id,
        size_mm2: s,
        od_mm: null,
        width_mm: null,
        height_mm: null,
      })),
    ),
    usedBy: ['calc.conduit'],
    dependsOn: [],
    entryNotes: 'Single-core rows include the smaller sizes used for separate earth conductors.',
  },
  {
    key: 'MFR.CONDUIT_ID',
    standardId: 'AS3000',
    source: 'Conduit manufacturer data (internal diameter)',
    title: 'Conduit internal diameters',
    description: 'Internal diameter of each conduit product and nominal size. Do not use the nominal size – it is the outside diameter.',
    columns: [
      { id: 'conduit', label: 'Conduit type', type: 'string', key: true },
      { id: 'nominal_mm', label: 'Nominal size', type: 'number', unit: 'mm', key: true },
      { id: 'id_mm', label: 'Internal diameter', type: 'number', unit: 'mm' },
    ],
    templateRows: CONDUIT_TYPES.flatMap((t) => CONDUIT_NOMINAL_MM.map((n) => ({ conduit: t.id, nominal_mm: n, id_mm: null }))),
    usedBy: ['calc.conduit'],
    dependsOn: [],
  },
  {
    key: 'NCC.LIGHTING',
    standardId: 'NCC',
    source: 'NCC Housing Provisions – artificial lighting (Part 13.7 in NCC 2022)',
    title: 'Maximum lamp power density',
    description: 'Maximum lamp power density for each zone.',
    columns: [
      { id: 'zone', label: 'Zone', type: 'string', key: true },
      { id: 'lpd_w_m2', label: 'Maximum', type: 'number', unit: 'W/m²' },
      { id: 'ref', label: 'Clause reference', type: 'string' },
    ],
    templateRows: NCC_ZONES.map((z) => ({ zone: z.id, lpd_w_m2: null, ref: null })),
    usedBy: ['calc.ncc-lighting'],
    dependsOn: ['edition'],
  },
  {
    key: 'NCC.LIGHTING_CONTROLS',
    standardId: 'NCC',
    source: 'NCC Housing Provisions – adjustment factors for lighting control devices (Part 13.7 in NCC 2022)',
    title: 'Lighting control adjustment factors',
    description: 'Factor applied to the lamp power of luminaires on a qualifying control. Leave blank where the NCC gives no factor.',
    columns: [
      { id: 'control', label: 'Control', type: 'string', key: true },
      { id: 'factor', label: 'Adjustment factor', type: 'number' },
      { id: 'note', label: 'Conditions', type: 'string' },
    ],
    templateRows: NCC_CONTROLS.map((c) => ({ control: c.id, factor: null, note: null })),
    usedBy: ['calc.ncc-lighting'],
    dependsOn: ['edition'],
    optional: true,
  },
  rulesTableDef('AS3000.VERIFY', 'AS3000', 'Section 8 – verification (and AS/NZS 3017 test methods)', 'Verification test limits', VERIFY_RULES, ['calc.verification']),
  rulesTableDef('AS5033.RULES', 'AS5033', 'AS/NZS 5033 – array maximum voltage, current factors, string protection, voltage drop', 'PV array limits', AS5033_RULES, ['calc.pv']),
  rulesTableDef('AS4777.RULES', 'AS4777_1', 'AS/NZS 4777.1 – AC voltage rise', 'Inverter AC voltage rise limit', AS4777_RULES, ['calc.pv']),
  rulesTableDef('CER.RULES', 'CER', 'Scheme rules for PV system design (array/inverter ratio)', 'PV scheme rules', CER_RULES, ['calc.pv']),
  rulesTableDef('AS5139.RULES', 'AS5139', 'AS/NZS 5139 – battery DC cable and protection sizing', 'Battery system factors', AS5139_RULES, ['calc.battery'], true),
  ...JURISDICTIONS.flatMap((j): TableDef[] => [
    {
      key: `${j.id}.RULES`,
      standardId: `${j.id}_SIR` as StandardId,
      source: j.sirName,
      title: `${j.name} – supply rules (all distributors)`,
      description: `State-wide values. A distributor table overrides any value it fills in.${j.status === 'template' ? ' TEMPLATE STATE – not yet reviewed.' : ''}`,
      columns: rulesColumns,
      templateRows: rulesTemplate(SUPPLY_RULES),
      usedBy: ['calc.md', 'calc.mains', 'calc.protection', 'calc.efli', 'calc.pfc', 'calc.pv', 'calc.phase-balance'],
      dependsOn: ['edition', 'distributor'],
      optional: j.status === 'template',
    },
    ...j.distributors.map(
      (d): TableDef => ({
        key: `${j.id}.DNSP.${d.id}`,
        standardId: 'DNSP',
        source: `Distributor technical requirements / ${j.sirShort} distributor-specific sections`,
        title: `Distributor overrides – ${d.name} (${j.id})`,
        description: 'Fill in only values that differ from, or are not given in, the state-wide rules.',
        columns: rulesColumns,
        templateRows: rulesTemplate(SUPPLY_RULES),
        usedBy: ['calc.md', 'calc.mains'],
        dependsOn: ['distributor'],
        optional: true,
      }),
    ),
  ]),
];

export function tableDef(key: string): TableDef | undefined {
  return TABLE_DEFS.find((t) => t.key === key);
}
