// calc.ev – EV charger current and its effect on maximum demand.
import { Builder, fmt, round } from '../builder';
import type { CalcContext, CalcResult } from '../types';
import { EDITION_NOTE } from '../types';

export interface EvInput {
  powerW: number;
  phases: 1 | 3;
  mdWithoutEvA?: number;
  managedAllowanceA?: number;
}

export interface EvOutput {
  currentA: number;
  mdWithEvA: number | null;
}

export function runEv(ctx: CalcContext, input: EvInput): CalcResult<EvOutput> {
  const b = new Builder(ctx, 'calc.ev', 'EV charger load', [
    { standard: 'AS/NZS 3000', ref: 'Appendix C (EV allowance) and EV charging clauses', note: EDITION_NOTE },
    { standard: 'Victorian SIR / distributor', ref: 'EV charging and load-management requirements' },
  ]);
  const i = input.phases === 3 ? input.powerW / (Math.sqrt(3) * 400) : input.powerW / 230;
  b.line({
    label: 'Charger current',
    formula: input.phases === 3 ? 'I = P / (√3 × U)' : 'I = P / U₀',
    substitution: input.phases === 3 ? `${input.powerW} / (√3 × 400)` : `${input.powerW} / 230`,
    value: round(i),
    unit: input.phases === 3 ? 'A per phase' : 'A',
  });
  let md: number | null = null;
  if (input.mdWithoutEvA != null) {
    const add = input.managedAllowanceA ?? i;
    md = input.mdWithoutEvA + add;
    b.line({
      label: 'Maximum demand with EV',
      formula: 'MD = MD_without_EV + A_EV',
      substitution: `${fmt(input.mdWithoutEvA)} + ${fmt(add)}${input.managedAllowanceA != null ? ' (managed allowance)' : ' (full current – check Table C1 EV rule)'}`,
      value: round(md),
      unit: 'A',
    });
  }
  b.flag({ severity: 'info', code: 'ev-continuous', message: 'EV charging is a continuous load: size the circuit for full current; check the charger’s RCD / DC fault protection requirement.' });
  return b.result(true, { currentA: i, mdWithEvA: md });
}
