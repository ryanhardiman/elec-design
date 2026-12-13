// calc.pfc – Prospective fault current and short-circuit ratings (AS/NZS 3000 Clause 2.5.4; AS/NZS 3008.1.1 Section 5).
import { cableType } from '../../data/catalogue';
import { Builder, fmt, round } from '../builder';
import { conductorR } from './conductors';
import { MissingData } from '../types';
import type { CalcContext, CalcResult, Fix, ProjectPatch } from '../types';
import { EDITION_NOTE } from '../types';

export interface PfcSection {
  name: string;
  sizeMm2: number;
  lengthM: number;
}

export interface PfcDevice {
  label: string;
  breakingkA: number | undefined;
  patch?: (kA: number) => ProjectPatch;
}

export interface PfcCable {
  label: string;
  cableTypeId: string;
  sizeMm2: number;
  letThroughA2s?: number;
}

export interface PfcInput {
  location: string;
  faultLevelkA: number | null;
  xOverR: number | null;
  /** Consumer mains / submains from the point of supply to this location (phase + neutral loop). */
  path: PfcSection[];
  devices: PfcDevice[];
  cables: PfcCable[];
}

export interface PfcOutput {
  ipfA: number | null;
  ipfArithmeticA: number | null;
}

export function runPfc(ctx: CalcContext, input: PfcInput): CalcResult<PfcOutput> {
  const b = new Builder(ctx, 'calc.pfc', `Prospective fault current – ${input.location}`, [
    { standard: 'AS/NZS 3000', ref: 'Clause 2.5.4 – protection against short-circuit current; Clause 2.3 switchgear ratings', note: EDITION_NOTE },
    { standard: 'AS/NZS 3008.1.1', ref: 'Section 5 – short-circuit performance (I²t ≤ K²S²)', note: EDITION_NOTE },
    { standard: '{SIR} / distributor', ref: 'Declared fault level at the point of supply' },
  ]);
  try {
    const U0 = 230;
    const fl = input.faultLevelkA ?? b.rule('fault_level_kA', 'declared fault level');
    if (fl == null) throw new MissingData(`${ctx.state}.RULES`, 'fault level at the point of supply has not been entered (site or distributor value)');
    const zSrc = U0 / (fl * 1000);
    b.line({ label: 'Source impedance', formula: 'Z_src = U₀ / I_pf,POS', substitution: `230 / ${fl * 1000}`, value: round(zSrc, 4), unit: 'Ω', note: `declared ${fl} kA` });
    const k = input.xOverR ?? b.rule('source_x_r', 'source X/R ratio');
    let rSrc: number;
    let xSrc: number;
    if (k == null) {
      rSrc = 0;
      xSrc = zSrc;
      b.flag({ severity: 'warn', code: 'no-xr', message: 'Source X/R not known – the source is treated as purely reactive, which gives the highest (conservative) fault current.' });
    } else {
      rSrc = zSrc / Math.sqrt(1 + k * k);
      xSrc = k * rSrc;
    }
    b.line({ label: 'Source R and X', formula: 'R = Z/√(1+(X/R)²), X = (X/R)·R', substitution: k == null ? 'X/R unknown → R = 0' : `X/R = ${k}`, value: `${fmt(rSrc, 4)} + j${fmt(xSrc, 4)}`, unit: 'Ω' });

    let rC = 0;
    let xC = 0;
    for (const s of input.path) {
      const r20 = conductorR(b, s.sizeMm2, 20);
      const x = b.tryValue('AS3008.R', (r) => r.size_mm2 === s.sizeMm2, 'x', `${s.sizeMm2} mm² reactance`) ?? 0;
      const r = (2 * s.lengthM * r20) / 1000;
      rC += r;
      xC += (2 * s.lengthM * x) / 1000;
      b.line({ label: `${s.name} (phase + neutral, 20 °C)`, formula: 'R = 2 × L × R₂₀ / 1000', substitution: `2 × ${s.lengthM} × ${fmt(r20, 3)} / 1000`, value: round(r, 4), unit: 'Ω' });
    }
    const zMag = Math.hypot(rSrc + rC, xSrc + xC);
    const ipf = U0 / zMag;
    const ipfArith = U0 / (zSrc + Math.hypot(rC, xC));
    b.line({
      label: 'Prospective fault current',
      formula: 'I_pf = U₀ / |Z_src + Z_cables|  (vector sum, cold conductors)',
      substitution: `230 / |${fmt(rSrc + rC, 4)} + j${fmt(xSrc + xC, 4)}| = 230 / ${fmt(zMag, 4)}`,
      value: round(ipf / 1000, 2),
      unit: 'kA',
    });
    if (input.path.length) {
      b.line({ label: 'For comparison: arithmetic sum', note: 'Adding impedance magnitudes under-estimates the fault current – not used', value: round(ipfArith / 1000, 2), unit: 'kA' });
    }

    let ok = true;
    const failing: PfcDevice[] = [];
    for (const d of input.devices) {
      if (d.breakingkA == null) {
        b.flag({ severity: 'warn', code: 'no-kA', message: `${d.label}: short-circuit rating not entered.` });
        continue;
      }
      const dOk = d.breakingkA * 1000 >= ipf;
      b.line({ label: `${d.label} rating`, formula: 'I_cn ≥ I_pf', substitution: `${d.breakingkA} kA ${dOk ? '≥' : '<'} ${fmt(ipf / 1000)} kA`, value: dOk ? 'PASS' : 'FAIL' });
      if (!dOk) {
        ok = false;
        failing.push(d);
        const fixes: Fix[] = [];
        const next = [6, 10, 15, 20, 25, 36, 50].find((x) => x * 1000 >= ipf);
        if (next && d.patch) fixes.push({ label: `Use a ${next} kA rated device`, patch: d.patch(next) });
        fixes.push({ label: 'Rely on a documented cascade (back-up) combination with the upstream device – manufacturer tables' });
        b.flag({ severity: 'fail', code: 'kA-low', message: `${d.label}: ${d.breakingkA} kA is below the prospective fault current ${fmt(ipf / 1000)} kA.`, fixes });
      } else if (d.breakingkA * 1000 < ipf * 1.1) {
        b.flag({ severity: 'warn', code: 'kA-margin', message: `${d.label}: rating is within 10 % of the fault current – confirm the declared fault level.` });
      }
    }

    const next = [6, 10, 15, 20, 25, 36, 50].find((x) => x * 1000 >= ipf);
    if (failing.length > 1 && next && failing.every((d) => d.patch)) {
      // One combined message instead of one per device; each device still shows FAIL in the working.
      b.flags = b.flags.filter((f) => f.code !== 'kA-low');
      b.flags.unshift({
        severity: 'fail',
        code: 'kA-low-board',
        message: `${failing.length} devices at ${input.location} are rated below the prospective fault current ${fmt(ipf / 1000)} kA: ${failing.map((d) => d.label).join(', ')}.`,
        fixes: [
          { label: `Use ${next} kA devices for all ${failing.length}`, patches: failing.map((d) => d.patch!(next)) },
          { label: 'Or rely on a documented cascade with the upstream device (manufacturer tables)' },
        ],
      });
    }

    const seen = new Set<string>();
    for (const c of input.cables) {
      const ct = cableType(c.cableTypeId);
      if (!ct) continue;
      const key = `${ct.insulation}-${c.sizeMm2}-${c.letThroughA2s ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const K = b.value('AS3008.K', (r) => r.insulation === ct.insulation, 'k', `K for ${ct.insulation}`);
      const k2s2 = (K * c.sizeMm2) ** 2;
      const tMax = (k2s2 / (ipf * ipf)) * 1000;
      b.line({
        label: `Cable withstand ${c.sizeMm2} mm² ${ct.insulation}`,
        formula: 'I²t ≤ K²S²;  t_max = (K S / I)²',
        substitution: `K²S² = (${K} × ${c.sizeMm2})² = ${Math.round(k2s2)} A²s; t_max = ${fmt(tMax, 2)} ms`,
        value: c.letThroughA2s != null ? (c.letThroughA2s <= k2s2 ? 'PASS' : 'FAIL') : 'CHECK',
        note: c.letThroughA2s != null ? `device let-through ${c.letThroughA2s} A²s (${c.label})` : `${c.label}: compare with the device’s let-through I²t at ${fmt(ipf / 1000)} kA`,
      });
      if (c.letThroughA2s != null && c.letThroughA2s > k2s2) {
        ok = false;
        b.flag({ severity: 'fail', code: 'i2t', message: `${c.label}: device let-through ${c.letThroughA2s} A²s exceeds the cable withstand ${Math.round(k2s2)} A²s.`, fixes: [{ label: 'Use a current-limiting device with lower let-through' }, { label: 'Upsize the cable' }] });
      }
    }
    return b.result(ok, { ipfA: ipf, ipfArithmeticA: ipfArith });
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, { ipfA: null, ipfArithmeticA: null });
    throw e;
  }
}
