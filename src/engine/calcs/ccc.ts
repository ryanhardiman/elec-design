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

  const It = b.value(`AS3008.CCC.${ct.id}`, (r) => r.size_mm2 === input.sizeMm2, input.method, `${input.sizeMm2} mm², ${m.name}`);
  b.line({ label: `${label}Tabulated rating I_t`, substitution: `${ct.name}, ${input.sizeMm2} mm², ${m.name}`, value: It, unit: 'A' });

  // Grouping
  let kg = 1;
  const n = Math.max(1, Math.round(input.grouping.circuits));
  if (n > 1) {
    const col = `n${Math.min(n, GROUPING_MAX_COLS)}`;
    kg = b.value('AS3008.GROUPING', (r) => r.arrangement === input.grouping.arrangement, col, `${input.grouping.arrangement}, ${n} circuits`);
  }
  b.line({ label: `${label}Grouping factor k_g`, substitution: n > 1 ? `${n} circuits, ${input.grouping.arrangement}` : 'single circuit', value: kg });

  // Ambient
  const cols = m.ambient === 'air' ? AMBIENT_AIR_COLS : AMBIENT_GROUND_COLS;
  const key = m.ambient === 'air' ? 'AS3008.AMBIENT_AIR' : 'AS3008.AMBIENT_GROUND';
  const col = nextHigher(cols, input.ambientC);
  if (col == null) {
    throw new MissingData(key, `ambient ${input.ambientC} °C is above the highest column of the ambient table`);
  }
  const kTheta = b.value(key, (r) => r.conductor_c === ct.ratingTempC, `t${col}`, `conductor ${ct.ratingTempC} °C, ambient ${col} °C`);
  b.line({
    label: `${label}Ambient temperature factor k_θ`,
    substitution: `${m.ambient} ambient ${input.ambientC} °C → column ${col} °C (next higher), conductor ${ct.ratingTempC} °C`,
    value: kTheta,
  });

  // Thermal insulation
  let ki = 1;
  if (input.insulation !== 'none') {
    ki = b.value('AS3008.INSULATION', (r) => r.condition === input.insulation, 'factor', `${input.insulation}ly surrounded`);
  }
  b.line({ label: `${label}Thermal insulation factor k_i`, substitution: input.insulation === 'none' ? 'not in insulation' : input.insulation, value: ki });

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
