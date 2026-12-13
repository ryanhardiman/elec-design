// calc.phase-balance – maximum demand per phase, imbalance and neutral current; suggests moves that improve balance.
import { Builder, fmt, round } from '../builder';
import { EDITION_NOTE, MissingData } from '../types';
import type { CalcContext, CalcResult, Fix, ProjectPatch } from '../types';
import type { Load, Phase } from '../project';
import { runMaxDemand } from './md';
import type { MdOutput } from './md';

/** Loads that move together (a circuit, or one unassigned load). */
export interface PhaseGroup {
  label: string;
  loadIds: string[];
  circuitId?: string;
}

export interface PhaseInput {
  loads: Load[];
  groups: PhaseGroup[];
}

export interface PhaseOutput {
  perPhaseA: Record<Phase, number> | null;
  imbalancePct: number | null;
  neutralA: number | null;
}

export const PHASE_REFS = [
  { standard: 'AS/NZS 3000', ref: 'Appendix C – maximum demand per phase', note: EDITION_NOTE },
  { standard: 'Victorian SIR', ref: 'Balancing of load across phases (distributor dependent)' },
];

const PH: Phase[] = ['L1', 'L2', 'L3'];

export function neutralCurrent(i1: number, i2: number, i3: number): number {
  return Math.sqrt(Math.max(0, i1 * i1 + i2 * i2 + i3 * i3 - i1 * i2 - i2 * i3 - i3 * i1));
}

export function imbalance(a: number[]): number {
  const avg = (a[0] + a[1] + a[2]) / 3;
  return avg > 0 ? (100 * (Math.max(...a) - avg)) / avg : 0;
}

function perPhase(ctx: CalcContext, loads: Load[]): number[] | null {
  const r = runMaxDemand(ctx, { loads, supplyPhases: 3, checkSupplyLimit: false });
  const o = r.outputs as MdOutput;
  if (r.ok === null || !o.phases.length) return null;
  return PH.map((p) => o.phases.find((x) => x.phase === p)?.totalA ?? 0);
}

export function runPhaseBalance(ctx: CalcContext, input: PhaseInput): CalcResult<PhaseOutput> {
  const b = new Builder(ctx, 'calc.phase-balance', 'Phase balance', PHASE_REFS);
  const out: PhaseOutput = { perPhaseA: null, imbalancePct: null, neutralA: null };
  try {
    const a = perPhase(ctx, input.loads);
    if (!a) throw new MissingData('AS3000.TC1', 'maximum demand per phase could not be calculated (see step 1)');
    out.perPhaseA = { L1: a[0], L2: a[1], L3: a[2] };
    const avg = (a[0] + a[1] + a[2]) / 3;
    const imb = imbalance(a);
    const n = neutralCurrent(a[0], a[1], a[2]);
    out.imbalancePct = imb;
    out.neutralA = n;
    b.line({ label: 'Maximum demand per phase', substitution: PH.map((p, i) => `${p} ${fmt(a[i])} A`).join(', '), note: 'Table C1 applied separately to each phase (step 1).' });
    b.line({ label: 'Average', formula: 'I_avg = (MD_L1 + MD_L2 + MD_L3) / 3', value: round(avg), unit: 'A' });
    b.line({ label: 'Imbalance', formula: '100 × (max − I_avg) / I_avg', substitution: `100 × (${fmt(Math.max(...a))} − ${fmt(avg)}) / ${fmt(avg)}`, value: round(imb, 1), unit: '%' });
    b.line({ label: 'Neutral current (balanced power factor)', formula: 'I_N = √(I₁² + I₂² + I₃² − I₁I₂ − I₂I₃ − I₃I₁)', value: round(n), unit: 'A', note: 'Non-linear loads (EV chargers, inverters) add neutral current not shown here.' });

    // Suggest single moves from the heaviest phase to the lightest.
    const hi = PH[a.indexOf(Math.max(...a))];
    const lo = PH[a.indexOf(Math.min(...a))];
    const cands: { g: PhaseGroup; imb: number; n: number }[] = [];
    for (const g of input.groups) {
      const moving = input.loads.filter((l) => g.loadIds.includes(l.id));
      if (!moving.length || moving.some((l) => l.phase !== hi)) continue;
      const moved = input.loads.map((l) => (g.loadIds.includes(l.id) ? { ...l, phase: lo } : l));
      const a2 = perPhase(ctx, moved);
      if (!a2) continue;
      const i2 = imbalance(a2);
      if (i2 < imb - 0.05) cands.push({ g, imb: i2, n: neutralCurrent(a2[0], a2[1], a2[2]) });
    }
    cands.sort((x, y) => x.imb - y.imb);
    const fixes: Fix[] = cands.slice(0, 3).map((c) => {
      const patches: ProjectPatch[] = c.g.loadIds.map((id) => ({ target: 'load', id, changes: { phase: lo } }));
      if (c.g.circuitId) patches.unshift({ target: 'circuit', id: c.g.circuitId, changes: { phase: lo } });
      return { label: `Move ${c.g.label} from ${hi} to ${lo} (imbalance ${fmt(c.imb, 1)} %, neutral ${fmt(c.n)} A)`, patches };
    });

    const limit = b.rule('phase_imbalance_max_pct', 'phase imbalance limit');
    let ok = true;
    if (limit == null) {
      if (fixes.length) b.flag({ severity: 'info', code: 'phase-improve', message: `Imbalance ${fmt(imb, 1)} %. No distributor limit entered; these moves would improve it.`, fixes });
    } else {
      ok = imb <= limit;
      b.line({ label: 'Check', substitution: `${fmt(imb, 1)} % ${ok ? '≤' : '>'} ${limit} %`, value: ok ? 'PASS' : 'FAIL' });
      if (!ok) b.flag({ severity: 'fail', code: 'phase-imbalance', message: `Phase imbalance ${fmt(imb, 1)} % exceeds ${limit} % (heaviest ${hi}, lightest ${lo}).`, why: 'The heaviest phase sets the size of the mains and main switch, and imbalance raises neutral current.', fixes: fixes.length ? fixes : [{ label: `Move single-phase loads from ${hi} to ${lo}` }] });
      else if (fixes.length) b.flag({ severity: 'info', code: 'phase-improve', message: 'Within the limit. These moves would improve the balance further.', fixes });
    }
    const lightingPhases = new Set(input.loads.filter((l) => l.kind === 'lighting').map((l) => l.phase));
    if (input.loads.some((l) => l.kind === 'lighting') && lightingPhases.size === 1) b.flag({ severity: 'info', code: 'phase-lighting', message: 'All lighting is on one phase – consider spreading it so loss of one phase does not black out the house.' });
    return b.result(ok, out);
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, out);
    throw e;
  }
}

/** Quick check from three per-phase maximum demands. */
export function runPhaseCurrents(ctx: CalcContext, a: [number, number, number]): CalcResult<PhaseOutput> {
  const b = new Builder(ctx, 'calc.phase-balance', 'Phase balance', PHASE_REFS);
  const avg = (a[0] + a[1] + a[2]) / 3;
  const imb = imbalance(a);
  const n = neutralCurrent(...a);
  b.line({ label: 'Average', formula: 'I_avg = (I₁ + I₂ + I₃) / 3', substitution: `(${a.map((x) => fmt(x)).join(' + ')}) / 3`, value: round(avg), unit: 'A' });
  b.line({ label: 'Imbalance', formula: '100 × (max − I_avg) / I_avg', value: round(imb, 1), unit: '%' });
  b.line({ label: 'Neutral current', formula: 'I_N = √(I₁² + I₂² + I₃² − I₁I₂ − I₂I₃ − I₃I₁)', value: round(n), unit: 'A' });
  const limit = b.rule('phase_imbalance_max_pct', 'phase imbalance limit');
  let ok = true;
  if (limit != null) {
    ok = imb <= limit;
    b.line({ label: 'Check', substitution: `${fmt(imb, 1)} % ${ok ? '≤' : '>'} ${limit} %`, value: ok ? 'PASS' : 'FAIL' });
    if (!ok) b.flag({ severity: 'fail', code: 'phase-imbalance', message: `Imbalance ${fmt(imb, 1)} % exceeds ${limit} %.`, fixes: [{ label: 'Move single-phase loads from the heaviest phase to the lightest' }] });
  }
  return b.result(ok, { perPhaseA: { L1: a[0], L2: a[1], L3: a[2] }, imbalancePct: imb, neutralA: n });
}
