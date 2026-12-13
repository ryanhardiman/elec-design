// calc.efli – Earth fault loop impedance and maximum circuit length (AS/NZS 3000 Clause 5.7, Appendix B).
import { cableType } from '../../data/catalogue';
import { Builder, fmt, round } from '../builder';
import { conductorR } from './conductors';
import { MissingData } from '../types';
import type { CalcContext, CalcResult, ClauseRef, Fix } from '../types';
import { EDITION_NOTE } from '../types';

export const EFLI_REFS: ClauseRef[] = [
  { standard: 'AS/NZS 3000', ref: 'Clause 5.7 – automatic disconnection of supply; disconnection times', note: EDITION_NOTE },
  { standard: 'AS/NZS 3000', ref: 'Appendix B – maximum earth fault-loop impedance and maximum circuit length', note: EDITION_NOTE },
];

export interface UpstreamLoop {
  name: string;
  ohm: number;
}

export interface EfliInput {
  device: { type: 'MCB' | 'RCBO' | 'fuse'; curve: 'B' | 'C' | 'D'; ratingA: number };
  cableTypeId: string;
  phaseMm2: number;
  earthMm2: number;
  lengthM: number;
  /** External loop impedance at the point of supply; null if not known. */
  zExtOhm: number | null;
  /** Loop contributions of consumer mains / submains between the point of supply and this circuit's board. */
  upstream: UpstreamLoop[];
  /** Patch target for one-tap fixes. */
  circuitId?: string;
}

export interface EfliOutput {
  iaA: number | null;
  zsMaxOhm: number | null;
  lMaxM: number | null;
  rpheOhm: number | null;
  zsOhm: number | null;
}

interface Core {
  ia: number;
  zsMax: number;
  lMax: number;
  rphe: number;
  zs: number | null;
}

function core(b: Builder, input: EfliInput, quiet = false): Core {
  const line = quiet ? () => undefined : b.line.bind(b);
  if (input.device.type === 'fuse') {
    throw new MissingData('DEVICES.CURVES', 'fuse loop impedance needs I_a from the fuse time-current curve – not yet supported; check manually');
  }
  const U0 = 230;
  const mult = b.value('DEVICES.CURVES', (r) => r.curve === input.device.curve, 'i_max_multiple', `curve ${input.device.curve} upper trip multiple`);
  const ia = mult * input.device.ratingA;
  line({ label: 'Current for automatic operation I_a', formula: 'I_a = k × I_N', substitution: `${mult} × ${input.device.ratingA}`, value: ia, unit: 'A', note: `curve ${input.device.curve}, top of instantaneous band` });

  const calcZs = U0 / ia;
  const tableZs = b.tryValue('AS3000.TB1', (r) => r.curve === input.device.curve && r.rating_a === input.device.ratingA, 'zs_max', `${input.device.curve}${input.device.ratingA} max Z_s`);
  const zsMax = tableZs ?? calcZs;
  line({
    label: 'Maximum loop impedance Z_s,max',
    formula: tableZs != null ? 'from Appendix B table' : 'Z_s,max = U₀ / I_a',
    substitution: tableZs != null ? `table ${fmt(tableZs, 3)} Ω (U₀/I_a = ${fmt(calcZs, 3)} Ω)` : `230 / ${ia}`,
    value: round(zsMax, 3),
    unit: 'Ω',
  });

  const factor = b.value('AS3000.RULES', (r) => r.rule === 'lmax_voltage_factor', 'value', 'Appendix B voltage factor');
  const rho = b.value('AS3000.RULES', (r) => r.rule === 'rho_fault', 'value', 'Appendix B resistivity');
  const Sph = input.phaseMm2;
  const Spe = input.earthMm2;
  const lMax = (factor * U0 * Sph * Spe) / (ia * rho * (Sph + Spe));
  line({
    label: 'Maximum length (Appendix B method)',
    formula: 'L_max = (k_v × U₀ × S_ph × S_pe) / (I_a × ρ × (S_ph + S_pe))',
    substitution: `(${factor} × 230 × ${Sph} × ${Spe}) / (${ia} × ${rho} × ${Sph + Spe})`,
    value: round(lMax, 1),
    unit: 'm',
  });

  const t = cableType(input.cableTypeId)?.ratingTempC ?? 75;
  const rph = conductorR(b, Sph, t);
  const rpe = conductorR(b, Spe, t);
  const rphe = (input.lengthM * (rph + rpe)) / 1000;
  line({
    label: 'Circuit R_phe at operating temperature',
    formula: 'R_phe = L × (R_ph + R_pe) / 1000',
    substitution: `${input.lengthM} × (${fmt(rph, 3)} + ${fmt(rpe, 3)}) / 1000`,
    value: round(rphe, 3),
    unit: 'Ω',
    note: `${t} °C`,
  });

  let zs: number | null = null;
  if (input.zExtOhm != null) {
    const up = input.upstream.reduce((s, u) => s + u.ohm, 0);
    zs = input.zExtOhm + up + rphe;
    line({
      label: 'Loop impedance Z_s (full method)',
      formula: 'Z_s = Z_ext + Σ upstream + R_phe',
      substitution: [`${fmt(input.zExtOhm, 3)} (Z_ext)`, ...input.upstream.map((u) => `${fmt(u.ohm, 3)} (${u.name})`), fmt(rphe, 3)].join(' + '),
      value: round(zs, 3),
      unit: 'Ω',
    });
  }
  return { ia, zsMax, lMax, rphe, zs };
}

export function runEfli(ctx: CalcContext, input: EfliInput, title = 'Earth fault loop impedance'): CalcResult<EfliOutput> {
  const b = new Builder(ctx, 'calc.efli', title, EFLI_REFS);
  try {
    const c = core(b, input);
    let ok: boolean;
    if (c.zs != null) {
      ok = c.zs <= c.zsMax;
      b.line({ label: 'Check (full method)', substitution: `${fmt(c.zs, 3)} Ω ${ok ? '≤' : '>'} ${fmt(c.zsMax, 3)} Ω`, value: ok ? 'PASS' : 'FAIL' });
      if (input.upstream.some((u) => u.name.toLowerCase().includes('submain'))) {
        b.flag({ severity: 'info', code: 'efli-subboard', message: 'Circuit is on a sub-board: the full method includes the submain, which the simplified length method does not.' });
      }
    } else {
      ok = input.lengthM <= c.lMax;
      b.line({ label: 'Check (length method)', substitution: `${input.lengthM} m ${ok ? '≤' : '>'} ${fmt(c.lMax, 1)} m`, value: ok ? 'PASS' : 'FAIL' });
      b.flag({ severity: 'warn', code: 'no-zext', message: 'External loop impedance not known – only the Appendix B length method was used. It assumes the stated fraction of U₀ is available at the circuit origin.' });
    }
    if (!ok) {
      const fixes: Fix[] = [];
      const ct = cableType(input.cableTypeId);
      for (const s of ct?.sizes ?? []) {
        if (s <= input.phaseMm2) continue;
        // Conservative trial: active upsized, earth kept the same (as with flat TPS, whose earth grows slowly).
        const trial = quietCore(ctx, { ...input, phaseMm2: s });
        if (trial && (trial.zs != null ? trial.zs <= trial.zsMax : input.lengthM <= trial.lMax)) {
          fixes.push({ label: `Upsize to ${s} mm² (re-check with its earth size)`, patch: input.circuitId ? { target: 'circuit', id: input.circuitId, changes: { 'cable.sizeMm2': s } } : undefined });
          break;
        }
      }
      if (input.device.curve !== 'B') {
        const trial = quietCore(ctx, { ...input, device: { ...input.device, curve: 'B' } });
        if (trial && (trial.zs != null ? trial.zs <= trial.zsMax : input.lengthM <= trial.lMax)) {
          fixes.push({ label: 'Use a B-curve device (check inrush)', patch: input.circuitId ? { target: 'circuit', id: input.circuitId, changes: { 'device.curve': 'B' } } : undefined });
        }
      }
      fixes.push({ label: 'Larger earth conductor' }, { label: 'Shorten the circuit' });
      b.flag({
        severity: 'fail',
        code: 'efli-fail',
        message: c.zs != null ? `Loop impedance ${fmt(c.zs, 3)} Ω exceeds ${fmt(c.zsMax, 3)} Ω.` : `Circuit length ${input.lengthM} m exceeds the maximum ${fmt(c.lMax, 1)} m.`,
        why: 'The protective device may not disconnect fast enough on an earth fault. The RCD is additional protection and does not replace this check.',
        fixes,
      });
    }
    return b.result(ok, { iaA: c.ia, zsMaxOhm: c.zsMax, lMaxM: c.lMax, rpheOhm: c.rphe, zsOhm: c.zs });
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, { iaA: null, zsMaxOhm: null, lMaxM: null, rpheOhm: null, zsOhm: null });
    throw e;
  }
}

function quietCore(ctx: CalcContext, input: EfliInput): Core | null {
  try {
    return core(new Builder(ctx, 'calc.efli', ''), input, true);
  } catch {
    return null;
  }
}
