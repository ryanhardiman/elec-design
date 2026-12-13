// TRAINING DATA PACK – ILLUSTRATIVE TEST VALUES (‡ITV).
// NOT taken from any Australian Standard. Chosen only so the worked examples in
// docs/calculations-reference.md can be followed and unit-tested.
// Anything calculated with this pack is stamped NOT FOR DESIGN.

import type { Row, TableData } from '../types';
import { AMBIENT_AIR_COLS, AMBIENT_GROUND_COLS, CABLE_TYPES, CONDUIT_NOMINAL_MM, CONDUIT_TYPES, GROUPING_ARRANGEMENTS, GROUPING_MAX_COLS, NCC_CONTROLS, RCD_CATEGORIES } from '../catalogue';
import { tableDef } from '../tables';
import { JURISDICTIONS } from '../jurisdictions';
import { copperResistance } from '../../engine/physics';

const EDITION = 'TRAINING – not a Standard';

function pack(key: string, rows: Row[]): TableData {
  return { key, edition: EDITION, rows, status: 'training', origin: 'training', notes: 'Illustrative test values only. NOT FOR DESIGN.' };
}

const tc1: Row[] = [
  { group: 'lighting', rule: 'points', a_first: 2, n_first: 20, a_step: 1, n_step: 20 },
  { group: 'socket10', rule: 'points', a_first: 8, n_first: 20, a_step: 4, n_step: 20 },
  { group: 'socket15_20', rule: 'percent', percent: 50 },
  { group: 'cooking_range', rule: 'percent_or_fixed', percent: 50, fixed_a: 15 },
  { group: 'cooking_separate', rule: 'percent_or_fixed', percent: 50, fixed_a: 15 },
  { group: 'heating_ac', rule: 'percent', percent: 75 },
  { group: 'storage_water', rule: 'full' },
  { group: 'inst_water', rule: 'full' },
  { group: 'pool_spa', rule: 'percent', percent: 75 },
  { group: 'ev', rule: 'full' },
  { group: 'other_fixed', rule: 'full' },
].map((r) => ({ a_first: null, n_first: null, a_step: null, n_step: null, percent: null, fixed_a: null, note: 'ITV', ...r }));

/** Illustrative ratings at one reference method per cable type, scaled for the other methods. */
const cccBase: Record<string, { ref: string; values: Record<number, number> }> = {
  TPS_V90: { ref: 'unenclosed_touching', values: { 1: 14, 1.5: 22, 2.5: 30, 4: 40, 6: 52, 10: 70, 16: 92 } },
  '1C_DI_V90': { ref: 'enclosed_air', values: { 4: 34, 6: 43, 10: 58, 16: 76, 25: 98, 35: 118, 50: 145 } },
  '1C_X90': { ref: 'enclosed_air', values: { 4: 38, 6: 48, 10: 62, 16: 84, 25: 108, 35: 130, 50: 160, 70: 200, 95: 240 } },
  MC_X90: { ref: 'enclosed_air', values: { 2.5: 27, 4: 36, 6: 46, 10: 57, 16: 76, 25: 100, 35: 122 } },
};
const methodScale: Record<string, number> = {
  unenclosed_spaced: 1.1,
  unenclosed_touching: 1.0,
  enclosed_air: 0.85,
  buried_direct: 1.15,
  underground_conduit: 1.0,
};

function cccRows(ctId: string): Row[] {
  const base = cccBase[ctId];
  const ct = CABLE_TYPES.find((c) => c.id === ctId)!;
  return ct.sizes.map((s) => {
    const refVal = base.values[s];
    const row: Row = { size_mm2: s };
    for (const m of Object.keys(methodScale)) {
      row[m] = m === base.ref ? refVal : Math.round((refVal * methodScale[m]) / methodScale[base.ref]);
    }
    return row;
  });
}

const groupingSeq = [1.0, 0.85, 0.8, 0.75, 0.7, 0.68, 0.65, 0.62, 0.6, 0.58, 0.56, 0.55, 0.54, 0.53, 0.52, 0.51, 0.5, 0.5, 0.49, 0.49];
const groupingRows: Row[] = GROUPING_ARRANGEMENTS.map((a, i) => ({
  arrangement: a.id,
  ...Object.fromEntries(
    Array.from({ length: GROUPING_MAX_COLS }, (_, n) => [`n${n + 1}`, Math.min(1, +(groupingSeq[n] + i * 0.03).toFixed(2))]),
  ),
}));

function ambientRows(cols: readonly number[], ref: number): Row[] {
  return [60, 75, 90, 110].map((tc) => ({
    conductor_c: tc,
    ...Object.fromEntries(cols.map((ta) => [`t${ta}`, ta < tc ? +Math.sqrt((tc - ta) / (tc - ref)).toFixed(3) : null])),
  }));
}

function vcRows(ctId: string): Row[] {
  const ct = CABLE_TYPES.find((c) => c.id === ctId)!;
  return ct.sizes.map((s) => {
    const r = copperResistance(s, ct.ratingTempC);
    return { size_mm2: s, vc_1ph: +(2 * r).toFixed(3), vc_3ph: +(Math.sqrt(3) * r).toFixed(3) };
  });
}

const rRows: Row[] = [1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120].map((s) => ({
  size_mm2: s,
  r_75: +copperResistance(s, 75).toFixed(4),
  r_90: +copperResistance(s, 90).toFixed(4),
  x: null,
}));

/** ‡ITV minimum earthing conductor size by active size. */
const earthByActive: Record<number, number> = { 1: 1, 1.5: 1.5, 2.5: 2.5, 4: 2.5, 6: 2.5, 10: 4, 16: 6, 25: 10, 35: 10, 50: 16, 70: 25, 95: 25, 120: 35 };
/** ‡ITV integral earth size of multicore cables. */
const integralEarth: Record<number, number> = { 1: 1, 1.5: 1.5, 2.5: 2.5, 4: 2.5, 6: 2.5, 10: 4, 16: 6, 25: 10, 35: 10 };

/** ‡ITV cable dimensions from a simple formula (not manufacturer data). */
function odRows(): Row[] {
  return tableDef('MFR.CABLE_OD')!.templateRows.map((r) => {
    const ct = CABLE_TYPES.find((c) => c.id === r.cable)!;
    const s = Math.sqrt(r.size_mm2 as number);
    if (ct.id === 'TPS_V90') return { ...r, width_mm: +(3.6 * s + 5).toFixed(1), height_mm: +(1.13 * s + 3.2).toFixed(1) };
    if (ct.form === 'multicore') return { ...r, od_mm: +(2.6 * s + 7).toFixed(1) };
    return { ...r, od_mm: +(1.13 * s + 5.35).toFixed(1) };
  });
}

export const TRAINING_PACK: TableData[] = [
  pack('AS3000.TC1', tc1),
  pack('AS3000.RULES', [
    { rule: 'vd_limit_pct', value: 5, unit: '%', ref: 'ITV' },
    { rule: 'vd_limit_onsite_tx_pct', value: 7, unit: '%', ref: 'ITV' },
    { rule: 'lmax_voltage_factor', value: 0.8, unit: '', ref: 'ITV' },
    { rule: 'rho_fault', value: 0.0225, unit: 'Ω·mm²/m', ref: 'ITV' },
    { rule: 'disconnect_final_s', value: 0.4, unit: 's', ref: 'ITV' },
    { rule: 'disconnect_other_s', value: 5, unit: 's', ref: 'ITV' },
    { rule: 'mec_min_mm2', value: 6, unit: 'mm²', ref: 'ITV' },
    { rule: 'bond_min_mm2', value: 4, unit: 'mm²', ref: 'ITV' },
    { rule: 'rcd_idn_max_mA', value: 30, unit: 'mA', ref: 'ITV' },
    { rule: 'rcd_max_circuits', value: 3, unit: '', ref: 'ITV' },
    { rule: 'rcd_lighting_spread', value: 1, unit: '', ref: 'ITV' },
  ]),
  pack('AS3000.RCD_REQ', RCD_CATEGORIES.map((c) => ({ category: c.id, required: 1, note: 'ITV' }))),
  pack('AS3000.CONDUIT_FILL', [
    { cables: 1, max_fill_pct: 50, note: 'ITV' },
    { cables: 2, max_fill_pct: 40, note: 'ITV' },
    { cables: 3, max_fill_pct: 40, note: 'ITV' },
  ]),
  pack('MFR.CABLE_OD', odRows()),
  pack('MFR.CONDUIT_ID', CONDUIT_TYPES.flatMap((t, i) => CONDUIT_NOMINAL_MM.map((n) => ({ conduit: t.id, nominal_mm: n, id_mm: +(n * (0.875 - i * 0.02)).toFixed(1) })))),
  pack('NCC.LIGHTING', [
    { zone: 'interior', lpd_w_m2: 5, ref: 'ITV' },
    { zone: 'outdoor', lpd_w_m2: 4, ref: 'ITV' },
    { zone: 'class10a', lpd_w_m2: 3, ref: 'ITV' },
  ]),
  pack('NCC.LIGHTING_CONTROLS', NCC_CONTROLS.map((c) => ({ control: c.id, factor: 0.8, note: 'ITV' }))),
  pack('DEVICES.CURVES', [
    { curve: 'B', i_min_multiple: 3, i_max_multiple: 5 },
    { curve: 'C', i_min_multiple: 5, i_max_multiple: 10 },
    { curve: 'D', i_min_multiple: 10, i_max_multiple: 20 },
  ]),
  pack('AS3000.T5_1', Object.entries(earthByActive).map(([a, e]) => ({ active_mm2: Number(a), earth_mm2: e }))),
  pack('AS3008.K', [
    { insulation: 'PVC', k: 115 },
    { insulation: 'XLPE', k: 143 },
  ]),
  pack(
    'MFR.EARTH_SIZE',
    CABLE_TYPES.filter((c) => c.form === 'multicore').flatMap((c) => c.sizes.map((a) => ({ cable: c.id, active_mm2: a, earth_mm2: integralEarth[a] }))),
  ),
  ...CABLE_TYPES.map((ct) => pack(`AS3008.CCC.${ct.id}`, cccRows(ct.id))),
  pack('AS3008.GROUPING', groupingRows),
  pack('AS3008.AMBIENT_AIR', ambientRows(AMBIENT_AIR_COLS, 40)),
  pack('AS3008.AMBIENT_GROUND', ambientRows(AMBIENT_GROUND_COLS, 25)),
  pack('AS3008.INSULATION', [
    { condition: 'partial', factor: 0.75, note: 'ITV' },
    { condition: 'complete', factor: 0.5, note: 'ITV' },
  ]),
  ...CABLE_TYPES.map((ct) => pack(`AS3008.VC.${ct.id}`, vcRows(ct.id))),
  pack('AS3008.R', rRows),
  ...JURISDICTIONS.map((j) => pack(`${j.id}.RULES`, [
    { rule: 'single_phase_max_A', value: 100, unit: 'A', ref: 'ITV' },
    { rule: 'service_fuse_A', value: 100, unit: 'A', ref: 'ITV' },
    { rule: 'cm_min_size_mm2', value: 16, unit: 'mm²', ref: 'ITV' },
    { rule: 'fault_level_kA', value: 10, unit: 'kA', ref: 'ITV' },
    { rule: 'export_limit_kW', value: 5, unit: 'kW', ref: 'ITV' },
    { rule: 'source_x_r', value: 1, unit: '', ref: 'ITV' },
    { rule: 'zext_ohm', value: 0.3, unit: 'Ω', ref: 'ITV' },
    { rule: 'phase_imbalance_max_pct', value: 10, unit: '%', ref: 'ITV' },
  ])),
  pack('AS5033.RULES', [
    { rule: 'v_domestic_max', value: 600, unit: 'V', ref: 'ITV' },
    { rule: 'k_isc', value: 1.25, unit: '', ref: 'ITV' },
    { rule: 'string_protection_strings', value: 3, unit: '', ref: 'ITV' },
    { rule: 'dc_vd_max_pct', value: 3, unit: '%', ref: 'ITV' },
  ]),
  pack('AS3000.VERIFY', [
    { rule: 'ir_test_voltage_V', value: 500, unit: 'V', ref: 'ITV' },
    { rule: 'ir_min_MOhm', value: 1, unit: 'MΩ', ref: 'ITV' },
    { rule: 'rcd_trip_max_ms', value: 300, unit: 'ms', ref: 'ITV' },
    { rule: 'mec_continuity_max_ohm', value: 0.5, unit: 'Ω', ref: 'ITV' },
    { rule: 'rphe_tolerance_pct', value: 10, unit: '%', ref: 'ITV' },
  ]),
  pack('AS4777.RULES', [{ rule: 'voltage_rise_max_pct', value: 2, unit: '%', ref: 'ITV' }]),
  pack('CER.RULES', [{ rule: 'array_inverter_ratio_max', value: 1.33, unit: '', ref: 'ITV' }]),
  pack('AS5139.RULES', [{ rule: 'k_batt', value: 1.25, unit: '', ref: 'ITV' }]),
];
