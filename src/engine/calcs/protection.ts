// calc.protection – Main switch rating (AS/NZS 3000 Clause 2.3) and coordination with the service fuse.
import { Builder, fmt } from '../builder';
import { MissingData } from '../types';
import type { CalcContext, CalcResult } from '../types';
import { EDITION_NOTE } from '../types';

export interface ProtectionInput {
  maxDemandA: number | null;
  mainSwitchA: number;
  serviceFuseA?: number;
}

export function runMainSwitch(ctx: CalcContext, input: ProtectionInput): CalcResult<{ ok: boolean }> {
  const b = new Builder(ctx, 'calc.protection', 'Main switch', [
    { standard: 'AS/NZS 3000', ref: 'Clause 2.3 – main switches', note: EDITION_NOTE },
    { standard: 'AS/NZS 3000', ref: 'Clause 2.5 – protection against overcurrent', note: EDITION_NOTE },
    { standard: 'Victorian SIR', ref: 'Main switch type, rating and coordination with the service fuse (distributor dependent)' },
  ]);
  try {
    if (input.maxDemandA == null) throw new MissingData('calc.md', 'maximum demand not available (step 1)');
    let ok = true;
    const md = input.maxDemandA;
    const msOk = input.mainSwitchA >= md;
    b.line({ label: 'Main switch rating vs maximum demand', formula: 'I_MS ≥ MD', substitution: `${input.mainSwitchA} A ${msOk ? '≥' : '<'} ${fmt(md)} A`, value: msOk ? 'PASS' : 'FAIL' });
    if (!msOk) {
      ok = false;
      b.flag({
        severity: 'fail',
        code: 'ms-below-md',
        message: `Main switch ${input.mainSwitchA} A is below the maximum demand ${fmt(md)} A.`,
        fixes: [{ label: 'Increase the main switch rating', patch: { target: 'project', id: '', changes: { 'mainSwitch.ratingA': nextRating(md) } } }],
      });
    }
    const fuse = input.serviceFuseA ?? b.rule('service_fuse_A', 'service fuse rating');
    if (fuse == null) {
      b.flag({ severity: 'warn', code: 'no-service-fuse', message: 'Service fuse rating not entered (site or distributor) – coordination not checked.' });
    } else {
      const fOk = input.mainSwitchA >= fuse;
      b.line({ label: 'Main switch rating vs service fuse', formula: 'I_MS ≥ I_service fuse', substitution: `${input.mainSwitchA} A ${fOk ? '≥' : '<'} ${fuse} A`, value: fOk ? 'PASS' : 'CHECK' });
      if (!fOk) {
        b.flag({
          severity: 'warn',
          code: 'ms-below-fuse',
          message: `Main switch ${input.mainSwitchA} A is rated below the ${fuse} A service fuse. Check the distributor’s requirement – the main switch should not be the weak point.`,
          fixes: [{ label: `Use a ${fuse} A main switch`, patch: { target: 'project', id: '', changes: { 'mainSwitch.ratingA': fuse } } }],
        });
      }
    }
    b.flag({ severity: 'info', code: 'ms-sc', message: 'The main switch short-circuit rating is checked against the fault level in step 7.' });
    return b.result(ok, { ok });
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, { ok: false });
    throw e;
  }
}

const RATINGS = [40, 50, 63, 80, 100, 125, 160, 200];
function nextRating(a: number) {
  return RATINGS.find((r) => r >= a) ?? Math.ceil(a);
}
