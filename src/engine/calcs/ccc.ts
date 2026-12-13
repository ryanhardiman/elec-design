// calc.ccc – Cable current-carrying capacity with derating (AS/NZS 3008.1.1).
import { AMBIENT_AIR_COLS, AMBIENT_GROUND_COLS, GROUPING_MAX_COLS, cableType, installMethod } from '../../data/catalogue';
import type { InsulationCondition } from '../../data/catalogue';
import { Builder, fmt, round } from '../builder';
import { MissingData } from '../types';
import type { CalcContext, CalcResult, ClauseRef } from '../types';
import { EDITION_NOTE } from '../types';

export const CCC_REFS: ClauseRef[] = [
  { standard: 'AS/NZS 3008.1.1', ref: 'Section 3 – current-carrying capacity; installation method, rating and derating tables', note: EDITION_NOTE },
  { standard: 'AS/NZS 3000', ref: 'Clause 3.4 – current-carrying capacity', note: EDITION_NOTE },
];

export interface CccInput {
  cableTypeId: string;
  sizeMm2: number;
  method: string;
  ambientC: number;
  grouping: { arrangement: string; circuits: number };
  insulation: InsulationCondition;
}

export interface CccOutput {
  ratingA: number | null;
  kg: number | null;
  kTheta: number | null;
  ki: number | null;
  izA: number | null;
}

function nextHigher(cols: readonly number[], t: number): number | null {
  return cols.find((c) => c >= t) ?? null;
}

/** Core derating maths; throws MissingData. */
export type IzResult = { [K in keyof CccOutput]: number };

export function computeIz(b: Builder, input: CccInput, label = ''): IzResult {
  const ct = cableType(input.cableTypeId);
  const m = installMethod(input.method);
  if (!ct) throw new MissingData('catalogue', `unknown cable type ${input.cableTypeId}`);
  if (!m) throw new MissingData('catalogue', `unknown installation method ${input.method}`);

  let It = b.value(`AS3008.CCC.${ct.id}`, (r) => r.size_mm2 === input.sizeMm2, input.method, `${input.sizeMm2} mm², ${m.name}`);
  b.line({ label: `${label}Tabulated rating I_t`, substitution: `${ct.name}, ${input.sizeMm2} mm², ${m.name}`, value: It, unit: 'A' });

  // Thermal insulation: a direct rating from the Standard's insulation columns replaces I_t where entered;
  // otherwise a factor k_i (only if the edition gives one).
  let ki = 1;
  let insulDirect = false;
  if (input.insulation !== 'none') {
    const enclosed = m.id === 'enclosed_air';
    const col = `${input.insulation}_${enclosed ? 'enclosed' : 'unenclosed'}`;
    const insulKey = `AS3008.INSUL.${ct.id}`;
    const desc = `${input.sizeMm2} mm², ${input.insulation}ly surrounded, ${enclosed ? 'enclosed' : 'unenclosed'}`;
    const direct = b.ctx.data.get(insulKey)?.data ? b.tryValue(insulKey, (r) => r.size_mm2 === input.sizeMm2, col, desc) : null;
    if (direct != null) {
      It = direct;
      insulDirect = true;
      b.line({ label: `${label}Rating in thermal insulation I_t`, substitution: `${desc} (replaces the rating above)`, value: It, unit: 'A' });
    } else {
      const f = b.tryValue('AS3008.INSULATION', (r) => r.condition === input.insulation, 'factor', `${input.insulation}ly surrounded`);
      if (f == null) {
        throw new MissingData(insulKey, `no rating in thermal insulation for ${ct.name} ${desc}, and no insulation factor entered`);
      }
      ki = f;
    }
  }

  // Grouping
  let kg = 1;
  let groupNote = '';
  const n = Math.max(1, Math.round(input.grouping.circuits));
  if (n > 1) {
    // Use the column for n; where the Standard has none (blank), the next larger number of circuits (lower factor).
    const row = b.row('AS3008.GROUPING', (r) => r.arrangement === input.grouping.arrangement, input.grouping.arrangement);
    let used: number | null = null;
    for (let c = Math.min(n, GROUPING_MAX_COLS); c <= GROUPING_MAX_COLS; c++) {
      const v = row[`n${c}`];
      if (typeof v === 'number') {
        kg = v;
        used = c;
        break;
      }
    }
    b.record('AS3008.GROUPING', `${input.grouping.arrangement}, ${n} circuits`, used == null ? null : kg);
    if (used == null) throw new MissingData('AS3008.GROUPING', `Grouping factors: no value for ${input.grouping.arrangement} at ${n} or more circuits`);
    groupNote = used === n || (n > GROUPING_MAX_COLS && used === GROUPING_MAX_COLS) ? '' : ` (no ${n}-circuit column – ${used}-circuit value used)`;
  }
  b.line({ label: `${label}Grouping factor k_g`, substitution: n > 1 ? `${n} circuits, ${input.grouping.arrangement}${groupNote}` : 'single circuit', value: kg });

  // Ambient
  const cols = m.ambient === 'air' ? AMBIENT_AIR_COLS : AMBIENT_GROUND_COLS;
  const key = m.ambient === 'air' ? 'AS3008.AMBIENT_AIR' : 'AS3008.AMBIENT_GROUND';
  const first = nextHigher(cols, input.ambientC);
  if (first == null) {
    throw new MissingData(key, `ambient ${input.ambientC} °C is above the highest column of the ambient table`);
  }
  // Next higher ambient column that has a value (a blank column falls to the next hotter one – conservative).
  const arow = b.row(key, (r) => r.conductor_c === ct.ratingTempC, `conductor ${ct.ratingTempC} °C`);
  const col = cols.filter((c) => c >= first).find((c) => typeof arow[`t${c}`] === 'number') ?? first;
  const kTheta = b.value(key, (r) => r.conductor_c === ct.ratingTempC, `t${col}`, `conductor ${ct.ratingTempC} °C, ambient ${col} °C`);
  b.line({
    label: `${label}Ambient temperature factor k_θ`,
    substitution: `${m.ambient} ambient ${input.ambientC} °C → column ${col} °C (next higher), conductor ${ct.ratingTempC} °C`,
    value: kTheta,
  });

  b.line({
    label: `${label}Thermal insulation factor k_i`,
    substitution: input.insulation === 'none' ? 'not in insulation' : insulDirect ? 'rating in insulation used directly' : input.insulation,
    value: ki,
  });

  const iz = It * kg * kTheta * ki;
  b.line({
    label: `${label}Derated capacity I_z`,
    formula: 'I_z = I_t × k_g × k_θ × k_i',
    substitution: `${It} × ${kg} × ${kTheta} × ${ki}`,
    value: round(iz),
    unit: 'A',
  });
  return { ratingA: It, kg, kTheta, ki, izA: iz };
}

/** Iz without recording working (used to search for a fix). */
export function izQuiet(ctx: CalcContext, input: CccInput): number | null {
  const b = new Builder(ctx, 'calc.ccc', '');
  try {
    return computeIz(b, input).izA;
  } catch (e) {
    if (e instanceof MissingData) return null;
    throw e;
  }
}

/** Smallest size of the cable type with I_z ≥ required. */
export function smallestSize(ctx: CalcContext, input: CccInput, requiredA: number, minSize = 0): { sizeMm2: number; izA: number } | null {
  const ct = cableType(input.cableTypeId);
  if (!ct) return null;
  for (const s of ct.sizes) {
    if (s < minSize) continue;
    const iz = izQuiet(ctx, { ...input, sizeMm2: s });
    if (iz != null && iz >= requiredA) return { sizeMm2: s, izA: iz };
  }
  return null;
}

export function runCcc(ctx: CalcContext, input: CccInput, requiredA?: number): CalcResult<CccOutput> {
  const b = new Builder(ctx, 'calc.ccc', 'Cable current-carrying capacity', CCC_REFS);
  try {
    const out = computeIz(b, input);
    let ok = true;
    if (requiredA != null) {
      ok = out.izA >= requiredA;
      b.line({ label: 'Check', substitution: `I_z ${fmt(out.izA)} A ${ok ? '≥' : '<'} required ${fmt(requiredA)} A`, value: ok ? 'PASS' : 'FAIL' });
      if (!ok) {
        const up = smallestSize(ctx, input, requiredA, input.sizeMm2);
        b.flag({
          severity: 'fail',
          code: 'iz-too-low',
          message: `Derated capacity ${fmt(out.izA)} A is below the required ${fmt(requiredA)} A.`,
          fixes: [
            ...(up ? [{ label: `Upsize to ${up.sizeMm2} mm² (I_z ${fmt(up.izA)} A)` }] : []),
            ...(input.insulation !== 'none' ? [{ label: 'Reroute clear of thermal insulation' }] : []),
          ],
        });
      }
    }
    return b.result(ok, out);
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, { ratingA: null, kg: null, kTheta: null, ki: null, izA: null });
    throw e;
  }
}
