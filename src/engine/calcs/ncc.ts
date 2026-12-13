// calc.ncc-lighting – NCC artificial lighting: lamp power density per zone ≤ the allowance.
import { NCC_CONTROLS, NCC_ZONES } from '../../data/catalogue';
import { Builder, fmt, round } from '../builder';
import { EDITION_NOTE, MissingData } from '../types';
import type { CalcContext, CalcResult } from '../types';
import type { LightingZone, Luminaire } from '../project';

export interface NccInput {
  zones: LightingZone[];
  luminaires: Luminaire[];
}

export interface NccOutput {
  byZone: Record<string, { areaM2: number; watts: number; lpd: number | null; allowance: number | null }>;
}

export const NCC_REFS = [{ standard: 'NCC', ref: 'Housing Provisions – energy efficiency, artificial lighting (Part 13.7 in NCC 2022)', note: EDITION_NOTE }];

export function runNccLighting(ctx: CalcContext, input: NccInput): CalcResult<NccOutput> {
  const b = new Builder(ctx, 'calc.ncc-lighting', 'NCC lighting power density', NCC_REFS);
  const out: NccOutput = { byZone: {} };
  try {
    if (!input.zones.length) {
      b.flag({ severity: 'warn', code: 'ncc-no-schedule', message: 'No lighting zones entered – add the floor areas and the luminaire schedule to check the NCC allowance.' });
      return b.result(null, out);
    }
    let ok = true;
    for (const kind of NCC_ZONES) {
      const zones = input.zones.filter((z) => z.kind === kind.id);
      if (!zones.length) continue;
      const area = zones.reduce((s, z) => s + z.areaM2, 0);
      const ids = new Set(zones.map((z) => z.id));
      const lums = input.luminaires.filter((l) => ids.has(l.zoneId));
      let watts = 0;
      const parts: string[] = [];
      for (const l of lums) {
        let f = 1;
        if (l.control) {
          const name = NCC_CONTROLS.find((c) => c.id === l.control)?.name ?? l.control;
          f = b.value('NCC.LIGHTING_CONTROLS', (r) => r.control === l.control, 'factor', `adjustment factor – ${name}`);
        }
        watts += l.qty * l.watts * f;
        parts.push(`${l.qty} × ${l.watts} W${f !== 1 ? ` × ${f}` : ''}`);
      }
      const allowance = b.value('NCC.LIGHTING', (r) => r.zone === kind.id, 'lpd_w_m2', `maximum lamp power density – ${kind.name}`);
      if (area <= 0) {
        ok = false;
        b.flag({ severity: 'fail', code: 'ncc-area', message: `${kind.name}: floor area is zero – enter the area.` });
        out.byZone[kind.id] = { areaM2: area, watts, lpd: null, allowance };
        continue;
      }
      const lpd = watts / area;
      out.byZone[kind.id] = { areaM2: area, watts, lpd, allowance };
      b.line({ label: `${kind.name} – lamp power`, formula: 'P = Σ n × P_lamp × f_control', substitution: parts.join(' + ') || 'no luminaires', value: round(watts, 1), unit: 'W' });
      const zOk = lpd <= allowance;
      b.line({
        label: `${kind.name} – density`,
        formula: 'LPD = P / A ≤ LPD_max',
        substitution: `${fmt(watts, 1)} / ${fmt(area, 1)} = ${fmt(lpd)} W/m² ${zOk ? '≤' : '>'} ${allowance} W/m²`,
        value: zOk ? 'PASS' : 'FAIL',
        note: zones.map((z) => `${z.name} ${z.areaM2} m²`).join(', '),
      });
      if (!zOk) {
        ok = false;
        const over = watts - allowance * area;
        b.flag({
          severity: 'fail',
          code: 'ncc-lpd',
          message: `${kind.name}: ${fmt(lpd)} W/m² exceeds ${allowance} W/m² (allowance ${fmt(allowance * area, 0)} W, ${fmt(over, 0)} W over).`,
          fixes: [{ label: `Reduce lamp power by at least ${Math.ceil(over)} W (lower-wattage luminaires or fewer)` }, { label: 'Add qualifying controls (timer, motion detector, dimmer) where the NCC allows an adjustment' }],
        });
      }
    }
    const orphan = input.luminaires.filter((l) => !input.zones.some((z) => z.id === l.zoneId));
    if (orphan.length) b.flag({ severity: 'warn', code: 'ncc-orphan', message: `${orphan.length} luminaire line(s) have no zone and are not counted.` });
    b.flag({ severity: 'info', code: 'ncc-watts', message: 'Use the luminaire input power including drivers/transformers, and check which lamps the NCC excludes (e.g. plug-in lamps).' });
    return b.result(ok, out);
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, out);
    throw e;
  }
}
