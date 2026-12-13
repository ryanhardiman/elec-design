// calc.verification – completion test results checked against limits and the design.
import { Builder, fmt, round } from '../builder';
import { ALPHA_CU_20, RHO_CU_20 } from '../physics';
import { EDITION_NOTE, MissingData } from '../types';
import { jurisdiction } from '../../data/jurisdictions';
import type { CalcContext, CalcResult } from '../types';
import type { CircuitTest } from '../project';

export const VERIFY_REFS = [
  { standard: 'AS/NZS 3000', ref: 'Section 8 – verification: visual inspection and mandatory tests', note: EDITION_NOTE },
  { standard: 'AS/NZS 3017', ref: 'Verification test methods, instruments and measured-value tables', note: EDITION_NOTE },
  { standard: '{REGULATOR}', ref: '{CERTIFICATE} – record of tests' },
];

export interface VerifyCircuitInput {
  label: string;
  phaseMm2: number;
  earthMm2: number;
  lengthM: number;
  /** Conductor operating temperature for the hot correction, °C. */
  operatingTempC: number;
  zsMaxOhm: number | null;
  rcdProtected: boolean;
  testTempC: number;
  zExtMeasOhm?: number;
  test: CircuitTest;
}

export interface VerifyOutput {
  rpheCalcOhm: number;
  zsOpOhm: number | null;
  recorded: boolean;
}

const rule = (b: Builder, id: string, what: string) => b.value('AS3000.VERIFY', (r) => r.rule === id, 'value', what);

export function runVerifyCircuit(ctx: CalcContext, x: VerifyCircuitInput): CalcResult<VerifyOutput> {
  const b = new Builder(ctx, 'calc.verification', `Tests – ${x.label}`, VERIFY_REFS);
  const t = x.test;
  const rCalc = (x.lengthM * (RHO_CU_20 / x.phaseMm2 + RHO_CU_20 / x.earthMm2));
  const out: VerifyOutput = { rpheCalcOhm: rCalc, zsOpOhm: null, recorded: Object.values(t).some((v) => v != null) };
  try {
    if (!out.recorded) {
      b.flag({ severity: 'warn', code: 'test-none', message: 'No test results recorded yet.' });
      return b.result(null, out);
    }
    let ok = true;
    b.line({ label: 'Expected R_phe at 20 °C', formula: 'R = L × (ρ₂₀/S_ph + ρ₂₀/S_pe)', substitution: `${x.lengthM} × (${fmt((RHO_CU_20 / x.phaseMm2) * 1000, 3)} + ${fmt((RHO_CU_20 / x.earthMm2) * 1000, 3)}) / 1000`, value: round(rCalc, 3), unit: 'Ω', note: 'copper resistivity ⓕ' });
    if (t.rpheOhm != null) {
      const tol = rule(b, 'rphe_tolerance_pct', 'allowed R_phe difference');
      const diff = (100 * (t.rpheOhm - rCalc)) / rCalc;
      const rOk = Math.abs(diff) <= tol;
      b.line({ label: 'Measured R_phe', substitution: `${t.rpheOhm} Ω vs ${fmt(rCalc, 3)} Ω (${diff >= 0 ? '+' : ''}${fmt(diff, 1)} %, allowed ±${tol} %)`, value: rOk ? 'PASS' : 'CHECK' });
      if (!rOk) b.flag({ severity: 'warn', code: 'test-rphe', message: `${x.label}: measured R_phe differs from the calculated value by ${fmt(diff, 1)} %.`, why: 'A large difference points to a wrong cable size or length, or a poor joint.', fixes: [{ label: 'Check terminations and the recorded route length' }] });
    }
    const factor = 1 + ALPHA_CU_20 * (x.operatingTempC - x.testTempC);
    if (x.zsMaxOhm != null && (t.rpheOhm != null || t.zsMeasOhm != null)) {
      let zs: number;
      if (t.rpheOhm != null && x.zExtMeasOhm != null) {
        zs = x.zExtMeasOhm + t.rpheOhm * factor;
        b.line({ label: 'Z_s at operating temperature', formula: 'Z_s,op = Z_ext + R_phe × [1 + α(θ_op − θ_test)]', substitution: `${x.zExtMeasOhm} + ${t.rpheOhm} × ${fmt(factor, 5)}`, value: round(zs, 3), unit: 'Ω' });
      } else if (t.zsMeasOhm != null) {
        zs = t.zsMeasOhm * factor;
        b.line({ label: 'Z_s at operating temperature', formula: 'Z_s,op ≈ Z_s,meas × [1 + α(θ_op − θ_test)]', substitution: `${t.zsMeasOhm} × ${fmt(factor, 5)}`, value: round(zs, 3), unit: 'Ω', note: 'whole loop corrected – conservative' });
      } else {
        zs = NaN;
        b.flag({ severity: 'warn', code: 'test-no-zext', message: 'Record the measured Z_ext (installation tab) or a measured Z_s to check the loop impedance.' });
      }
      if (!Number.isNaN(zs)) {
        out.zsOpOhm = zs;
        const zOk = zs <= x.zsMaxOhm;
        b.line({ label: 'Loop impedance check', substitution: `${fmt(zs, 3)} Ω ${zOk ? '≤' : '>'} ${fmt(x.zsMaxOhm, 3)} Ω`, value: zOk ? 'PASS' : 'FAIL' });
        if (!zOk) {
          ok = false;
          b.flag({ severity: 'fail', code: 'test-zs', message: `${x.label}: measured loop impedance (corrected) ${fmt(zs, 3)} Ω exceeds ${fmt(x.zsMaxOhm, 3)} Ω.`, fixes: [{ label: 'Check connections; if correct, re-design (larger cable/earth, B curve)' }] });
        }
      }
    }
    if (t.irMOhm != null) {
      const v = rule(b, 'ir_test_voltage_V', 'IR test voltage');
      const min = rule(b, 'ir_min_MOhm', 'minimum IR');
      const iOk = t.irMOhm >= min;
      b.line({ label: 'Insulation resistance', substitution: `${t.irMOhm} MΩ at ${v} V ${iOk ? '≥' : '<'} ${min} MΩ`, value: iOk ? 'PASS' : 'FAIL' });
      if (!iOk) {
        ok = false;
        b.flag({ severity: 'fail', code: 'test-ir', message: `${x.label}: insulation resistance ${t.irMOhm} MΩ is below ${min} MΩ.`, fixes: [{ label: 'Disconnect electronic loads/SPDs and retest; then find the fault' }] });
      }
    }
    for (const [k, label] of [['polarityOk', 'Polarity'], ['connectionsOk', 'Correct circuit connections']] as const) {
      if (t[k] == null) continue;
      b.line({ label, value: t[k] ? 'PASS' : 'FAIL' });
      if (!t[k]) {
        ok = false;
        b.flag({ severity: 'fail', code: `test-${k}`, message: `${x.label}: ${label.toLowerCase()} failed.` });
      }
    }
    if (x.rcdProtected) {
      if (t.rcdTripMs == null) b.flag({ severity: 'warn', code: 'test-no-rcd', message: `${x.label}: RCD trip time not recorded.` });
      else {
        const max = rule(b, 'rcd_trip_max_ms', 'maximum RCD trip time');
        const rOk = t.rcdTripMs <= max;
        b.line({ label: 'RCD trip time at I_Δn', substitution: `${t.rcdTripMs} ms ${rOk ? '≤' : '>'} ${max} ms`, value: rOk ? 'PASS' : 'FAIL' });
        if (!rOk) {
          ok = false;
          b.flag({ severity: 'fail', code: 'test-rcd', message: `${x.label}: RCD tripped in ${t.rcdTripMs} ms, above ${max} ms.`, fixes: [{ label: 'Replace the RCD and retest' }] });
        }
      }
    }
    const missing = [t.rpheOhm == null && t.zsMeasOhm == null && 'continuity/loop', t.irMOhm == null && 'insulation resistance', t.polarityOk == null && 'polarity', t.connectionsOk == null && 'circuit connections'].filter(Boolean);
    if (missing.length) b.flag({ severity: 'warn', code: 'test-missing', message: `${x.label}: not yet recorded – ${missing.join(', ')}.` });
    return b.result(missing.length ? (ok ? null : false) : ok, out);
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, out);
    throw e;
  }
}

export function runVerifyInstallation(ctx: CalcContext, x: { mecOhm?: number; irInstallationMOhm?: number }): CalcResult<{ recorded: boolean }> {
  const b = new Builder(ctx, 'calc.verification', 'Tests – installation', VERIFY_REFS);
  try {
    let ok: boolean | null = true;
    if (x.mecOhm == null) {
      ok = null;
      b.flag({ severity: 'warn', code: 'test-no-mec', message: 'Main earthing conductor resistance not recorded.' });
    } else {
      const max = rule(b, 'mec_continuity_max_ohm', 'maximum MEC resistance');
      const mOk = x.mecOhm <= max;
      b.line({ label: 'Main earthing conductor continuity', substitution: `${x.mecOhm} Ω ${mOk ? '≤' : '>'} ${max} Ω`, value: mOk ? 'PASS' : 'FAIL' });
      if (!mOk) {
        ok = false;
        b.flag({ severity: 'fail', code: 'test-mec', message: `Main earthing conductor ${x.mecOhm} Ω exceeds ${max} Ω.`, fixes: [{ label: 'Check the MEN link, electrode clamp and terminations' }] });
      }
    }
    if (x.irInstallationMOhm != null) {
      const min = rule(b, 'ir_min_MOhm', 'minimum IR');
      const iOk = x.irInstallationMOhm >= min;
      b.line({ label: 'Insulation resistance – whole installation', substitution: `${x.irInstallationMOhm} MΩ ${iOk ? '≥' : '<'} ${min} MΩ`, value: iOk ? 'PASS' : 'FAIL' });
      if (!iOk) ok = false;
    }
    b.flag({ severity: 'info', code: 'test-visual', message: `Record the visual inspection and issue the ${jurisdiction(ctx.state).certificate} as ${jurisdiction(ctx.state).regulator} requires.` });
    return b.result(ok, { recorded: x.mecOhm != null || x.irInstallationMOhm != null });
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, { recorded: true });
    throw e;
  }
}
