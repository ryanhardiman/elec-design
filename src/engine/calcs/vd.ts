// calc.vd – Voltage drop (AS/NZS 3000 Clause 3.6; AS/NZS 3008.1.1 Section 4).
import { cableType } from '../../data/catalogue';
import { Builder, fmt, round } from '../builder';
import { copperResistance } from '../physics';
import { MissingData } from '../types';
import type { CalcContext, CalcResult, ClauseRef } from '../types';
import { EDITION_NOTE } from '../types';

export const VD_REFS: ClauseRef[] = [
  { standard: 'AS/NZS 3000', ref: 'Clause 3.6 – voltage drop limit (point of supply to any point)', note: EDITION_NOTE },
  { standard: 'AS/NZS 3008.1.1', ref: 'Section 4 and voltage drop tables (mV/A.m)', note: EDITION_NOTE },
];

export interface VdInput {
  cableTypeId: string;
  sizeMm2: number;
  currentA: number;
  lengthM: number;
  phases: 1 | 3;
  method: 'table' | 'formula';
  loadModel?: 'end' | 'distributed';
  powerFactor?: number;
}

export interface VdOutput {
  vdV: number | null;
  vdPct: number | null;
  effectiveLengthM: number;
  vcMvAm: number | null;
  usedDerivedResistance: boolean;
}

/** Section voltage drop; throws MissingData. */
export function computeVd(b: Builder, input: VdInput, label = ''): VdOutput {
  const ct = cableType(input.cableTypeId);
  if (!ct) throw new MissingData('catalogue', `unknown cable type ${input.cableTypeId}`);
  const uNom = input.phases === 3 ? 400 : 230;
  const L = input.loadModel === 'distributed' ? input.lengthM / 2 : input.lengthM;
  if (input.loadModel === 'distributed') {
    b.line({ label: `${label}Effective length (load distributed)`, formula: 'L_eff = L / 2', substitution: `${input.lengthM} / 2`, value: L, unit: 'm' });
  } else if (input.loadModel === 'end') {
    b.line({ label: `${label}Load model`, note: 'Conservative: full design current at the far end', value: L, unit: 'm' });
  }

  let vd: number;
  let vc: number | null = null;
  let derived = false;
  if (input.method === 'table') {
    vc = b.value(`AS3008.VC.${ct.id}`, (r) => r.size_mm2 === input.sizeMm2, input.phases === 3 ? 'vc_3ph' : 'vc_1ph', `${input.sizeMm2} mm² ${input.phases === 3 ? 'three' : 'single'} phase`);
    vd = (vc * input.currentA * L) / 1000;
    b.line({
      label: `${label}Voltage drop (table method)`,
      formula: 'V_d = V_c × I × L / 1000',
      substitution: `${vc} × ${fmt(input.currentA)} × ${L} / 1000`,
      value: round(vd),
      unit: 'V',
    });
  } else {
    const col = ct.ratingTempC === 90 ? 'r_90' : 'r_75';
    let R = b.tryValue('AS3008.R', (r) => r.size_mm2 === input.sizeMm2, col, `${input.sizeMm2} mm² R at ${ct.ratingTempC} °C`);
    if (R == null) {
      R = copperResistance(input.sizeMm2, ct.ratingTempC);
      derived = true;
      b.flag({
        severity: 'info',
        code: 'derived-resistance',
        message: `Resistance for ${input.sizeMm2} mm² derived from copper resistivity (${fmt(R, 3)} mΩ/m at ${ct.ratingTempC} °C). The AS/NZS 3008.1.1 table value governs once entered.`,
      });
    }
    const X = b.tryValue('AS3008.R', (r) => r.size_mm2 === input.sizeMm2, 'x', `${input.sizeMm2} mm² reactance`) ?? 0;
    const pf = input.powerFactor ?? 1;
    const sin = Math.sqrt(Math.max(0, 1 - pf * pf));
    const k = input.phases === 3 ? Math.sqrt(3) : 2;
    vd = (k * input.currentA * L * (R * pf + X * sin)) / 1000;
    b.line({
      label: `${label}Voltage drop (formula method)`,
      formula: input.phases === 3 ? 'V_d = √3 × I × L × (R cos φ + X sin φ) / 1000' : 'V_d = 2 × I × L × (R cos φ + X sin φ) / 1000',
      substitution: `${input.phases === 3 ? '√3' : '2'} × ${fmt(input.currentA)} × ${L} × (${fmt(R, 3)} × ${pf} + ${fmt(X, 3)} × ${fmt(sin, 3)}) / 1000`,
      value: round(vd),
      unit: 'V',
    });
    if (X === 0 && input.sizeMm2 >= 35) {
      b.flag({ severity: 'warn', code: 'reactance-ignored', message: 'Reactance ignored for a cable of 35 mm² or larger – enter X in the resistance table.' });
    }
  }
  const pct = (100 * vd) / uNom;
  b.line({ label: `${label}As a percentage`, formula: 'V_d% = 100 × V_d / U_nom', substitution: `100 × ${fmt(vd)} / ${uNom}`, value: round(pct), unit: '%' });
  return { vdV: vd, vdPct: pct, effectiveLengthM: L, vcMvAm: vc, usedDerivedResistance: derived };
}

/** Max route length for a voltage-drop allowance (table method). */
export function maxLength(vcMvAm: number, currentA: number, allowanceV: number, distributed = false): number {
  const L = (1000 * allowanceV) / (vcMvAm * currentA);
  return distributed ? 2 * L : L;
}

export function runVd(ctx: CalcContext, input: VdInput, allowancePct?: number): CalcResult<VdOutput & { lMaxM: number | null }> {
  const b = new Builder(ctx, 'calc.vd', 'Voltage drop', VD_REFS);
  try {
    const out = computeVd(b, input);
    let ok = true;
    let lMax: number | null = null;
    if (allowancePct != null) {
      const uNom = input.phases === 3 ? 400 : 230;
      const allowV = (allowancePct / 100) * uNom;
      ok = out.vdV! <= allowV;
      const vcEff = (out.vdV! * 1000) / (input.currentA * out.effectiveLengthM);
      lMax = maxLength(vcEff, input.currentA, allowV, input.loadModel === 'distributed');
      b.line({
        label: 'Maximum route length for the allowance',
        formula: 'L_max = 1000 × V_d,allow / (V_c × I)',
        substitution: `1000 × ${fmt(allowV)} / (${fmt(vcEff, 3)} × ${fmt(input.currentA)})${input.loadModel === 'distributed' ? ' × 2 (distributed)' : ''}`,
        value: round(lMax, 1),
        unit: 'm',
      });
      b.line({ label: 'Check', substitution: `${fmt(out.vdPct!)} % ${ok ? '≤' : '>'} ${allowancePct} %`, value: ok ? 'PASS' : 'FAIL' });
      if (!ok) b.flag({ severity: 'fail', code: 'vd-over', message: `Voltage drop ${fmt(out.vdPct!)} % exceeds the ${allowancePct} % allowance.`, fixes: [{ label: 'Upsize the cable' }, { label: `Shorten the run to ≤ ${fmt(lMax, 1)} m` }, { label: 'Split the circuit' }] });
    }
    return b.result(ok, { ...out, lMaxM: lMax });
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, { vdV: null, vdPct: null, effectiveLengthM: input.lengthM, vcMvAm: null, usedDerivedResistance: false, lMaxM: null });
    throw e;
  }
}
