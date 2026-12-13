// calc.earthing and calc.bonding – earthing conductor sizes (AS/NZS 3000 Section 5) and equipotential bonding (Clause 5.6).
import { Builder, fmt } from '../builder';
import { MissingData } from '../types';
import type { CalcContext, CalcResult, Fix, ProjectPatch } from '../types';
import { EDITION_NOTE } from '../types';

export interface EarthItem {
  label: string;
  activeMm2: number;
  earthMm2: number;
  how: string;
  patch?: (mm2: number) => ProjectPatch;
}

export interface EarthingInput {
  consumerMainsMm2: number;
  mecMm2?: number;
  items: EarthItem[];
}

export function runEarthing(ctx: CalcContext, input: EarthingInput): CalcResult<{ mecRequiredMm2: number | null }> {
  const b = new Builder(ctx, 'calc.earthing', 'Main earthing and protective earth conductors', [
    { standard: 'AS/NZS 3000', ref: 'Section 5 – main earthing conductor, MEN connection, protective earthing conductor sizes (e.g. Table 5.1)', note: EDITION_NOTE },
  ]);
  try {
    const t51 = b.value('AS3000.T5_1', (r) => r.active_mm2 === input.consumerMainsMm2, 'earth_mm2', `earth for ${input.consumerMainsMm2} mm² consumer mains`);
    const min = b.tryValue('AS3000.RULES', (r) => r.rule === 'mec_min_mm2', 'value', 'minimum MEC size');
    const req = Math.max(t51, min ?? 0);
    b.line({
      label: 'Main earthing conductor – required',
      formula: 'S_MEC = max(Table 5.1(S_active,mains), S_min)',
      substitution: `max(${t51}, ${min ?? '—'})`,
      value: req,
      unit: 'mm²',
      note: `consumer mains ${input.consumerMainsMm2} mm²`,
    });
    let ok = true;
    const mec = input.mecMm2 ?? req;
    const mecOk = mec >= req;
    b.line({ label: 'Main earthing conductor – selected', substitution: `${mec} mm² ${mecOk ? '≥' : '<'} ${req} mm²${input.mecMm2 == null ? ' (taken as the required size)' : ''}`, value: mecOk ? 'PASS' : 'FAIL' });
    if (!mecOk) {
      ok = false;
      b.flag({ severity: 'fail', code: 'mec-small', message: `Main earthing conductor ${mec} mm² is below ${req} mm².`, fixes: [{ label: `Use ${req} mm²`, patch: { target: 'project', id: '', changes: { 'earthing.mecMm2': req } } }] });
    }

    for (const it of input.items) {
      const need = b.value('AS3000.T5_1', (r) => r.active_mm2 === it.activeMm2, 'earth_mm2', `earth for ${it.activeMm2} mm² active`);
      const iOk = it.earthMm2 >= need;
      b.line({ label: `${it.label}`, formula: 'S_PE ≥ Table 5.1(S_active)', substitution: `${it.earthMm2} mm² (${it.how}) ${iOk ? '≥' : '<'} ${need} mm² for ${it.activeMm2} mm² active`, value: iOk ? 'PASS' : 'FAIL' });
      if (!iOk) {
        ok = false;
        const fixes: Fix[] = it.patch ? [{ label: `Use a ${need} mm² earth`, patch: it.patch(need) }] : [];
        b.flag({ severity: 'fail', code: 'pe-small', message: `${it.label}: earth ${it.earthMm2} mm² is below ${need} mm².`, fixes });
      }
    }
    b.flag({ severity: 'info', code: 'men', message: 'Confirm the MEN link, earth electrode and its connection meet Section 5 and any SIR requirements.' });
    return b.result(ok, { mecRequiredMm2: req });
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, { mecRequiredMm2: null });
    throw e;
  }
}

export interface BondingInput {
  bondMm2?: number;
  parts: string[];
}

export function runBonding(ctx: CalcContext, input: BondingInput): CalcResult<{ minMm2: number | null }> {
  const b = new Builder(ctx, 'calc.bonding', 'Equipotential bonding', [
    { standard: 'AS/NZS 3000', ref: 'Clause 5.6 – equipotential bonding; Section 6 – wet areas, pools and spas', note: EDITION_NOTE },
  ]);
  try {
    const min = b.value('AS3000.RULES', (r) => r.rule === 'bond_min_mm2', 'value', 'minimum bonding conductor size');
    const size = input.bondMm2 ?? min;
    const ok = size >= min;
    b.line({ label: 'Bonding conductor', formula: 'S_bond ≥ S_min', substitution: `${size} mm² ${ok ? '≥' : '<'} ${min} mm²${input.bondMm2 == null ? ' (taken as the minimum)' : ''}`, value: ok ? 'PASS' : 'FAIL' });
    if (input.parts.length) b.line({ label: 'Parts to bond', note: input.parts.join(', ') });
    else b.line({ label: 'Parts to bond', note: 'None listed – check for metallic water pipes and pool/spa conductive parts.' });
    if (!ok) b.flag({ severity: 'fail', code: 'bond-small', message: `Bonding conductor ${size} mm² is below ${fmt(min, 1)} mm².`, fixes: [{ label: `Use ${min} mm²`, patch: { target: 'project', id: '', changes: { 'earthing.bondMm2': min } } }] });
    return b.result(ok, { minMm2: min });
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, { minMm2: null });
    throw e;
  }
}
