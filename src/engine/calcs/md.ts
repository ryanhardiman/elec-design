// calc.md and calc.cooking – Maximum demand, AS/NZS 3000 Appendix C (Table C1) method.
import type { Row } from '../../data/types';
import type { MdGroupId } from '../../data/tables';
import { MD_GROUPS } from '../../data/tables';
import { Builder, fmt, round } from '../builder';
import { MissingData } from '../types';
import type { CalcContext, CalcResult, ClauseRef } from '../types';
import { EDITION_NOTE } from '../types';
import type { Load, LoadKind, Phase } from '../project';
import { applianceCurrent, loadKind } from '../project';

const TC1 = 'AS3000.TC1';

export const MD_REFS: ClauseRef[] = [
  { standard: 'AS/NZS 3000', ref: 'Clause 2.2.2 – Maximum demand', note: EDITION_NOTE },
  { standard: 'AS/NZS 3000', ref: 'Appendix C, Table C1 (single domestic, per phase) and notes', note: EDITION_NOTE },
  { standard: '{SIR}', ref: 'Single-phase supply limits (distributor dependent)' },
];

const COOKING_KINDS: LoadKind[] = ['oven', 'cooktop', 'range'];

export function groupFor(kind: LoadKind): MdGroupId | 'cooking' {
  switch (kind) {
    case 'lighting':
      return 'lighting';
    case 'socket10':
      return 'socket10';
    case 'socket15':
    case 'socket20':
      return 'socket15_20';
    case 'oven':
    case 'cooktop':
    case 'range':
      return 'cooking';
    case 'hws_storage':
    case 'hws_heatpump':
      return 'storage_water';
    case 'hws_instant':
      return 'inst_water';
    case 'ac':
    case 'heating':
      return 'heating_ac';
    case 'pool':
    case 'spa':
      return 'pool_spa';
    case 'ev':
      return 'ev';
    default:
      return 'other_fixed';
  }
}

export interface RuleApplication {
  allowanceA: number;
  text: string;
}

/** Apply one Table C1 row. */
export function applyRule(b: Builder, row: Row, group: string, points: number, iConn: number): RuleApplication {
  const need = (col: string): number => {
    const v = row[col];
    b.record(TC1, `${group}: ${col}`, v ?? null);
    if (typeof v !== 'number') throw new MissingData(TC1, `Table C1 row "${group}" has no ${col}`);
    return v;
  };
  switch (row.rule) {
    case 'points': {
      const aFirst = need('a_first');
      const nFirst = need('n_first');
      const aStep = need('a_step');
      const nStep = need('n_step');
      if (points <= 0) return { allowanceA: 0, text: 'no points' };
      const steps = Math.ceil(Math.max(0, points - nFirst) / nStep);
      const a = aFirst + aStep * steps;
      return {
        allowanceA: a,
        text: `${aFirst} A for first ${nFirst} + ${aStep} A × ceil(max(0, ${points} − ${nFirst}) / ${nStep}) = ${aFirst} + ${aStep} × ${steps} = ${fmt(a)} A`,
      };
    }
    case 'percent': {
      const pct = need('percent');
      const a = (pct / 100) * iConn;
      return { allowanceA: a, text: `${pct} % × ${fmt(iConn)} A = ${fmt(a)} A` };
    }
    case 'percent_or_fixed': {
      const pct = need('percent');
      const fixed = need('fixed_a');
      const p = (pct / 100) * iConn;
      const a = Math.max(p, fixed);
      return { allowanceA: a, text: `max(${pct} % × ${fmt(iConn)} A, ${fixed} A) = max(${fmt(p)}, ${fixed}) = ${fmt(a)} A` };
    }
    case 'full':
      return { allowanceA: iConn, text: `full connected current = ${fmt(iConn)} A` };
    case 'fixed': {
      const fixed = need('fixed_a');
      return { allowanceA: iConn > 0 ? fixed : 0, text: `fixed allowance ${fixed} A` };
    }
    default:
      throw new MissingData(TC1, `Table C1 row "${group}" has no rule type`);
  }
}

// ---------------- calc.cooking ----------------

export interface CookingAppliance {
  kind: 'oven' | 'cooktop' | 'range';
  powerW?: number;
  currentA?: number;
  quantity: number;
}

export interface CookingOutput {
  iConnA: number;
  allowanceA: number | null;
  rowUsed: 'cooking_range' | 'cooking_separate' | null;
  circuitCurrents: { kind: string; currentA: number }[];
}

export function cookingAllowance(b: Builder, appliances: CookingAppliance[], prefix = ''): CookingOutput {
  const circuitCurrents = appliances.map((a) => ({
    kind: a.kind,
    currentA: a.currentA ?? (a.powerW ?? 0) / 230,
  }));
  let iConn = 0;
  appliances.forEach((a, i) => {
    const each = circuitCurrents[i].currentA;
    iConn += each * a.quantity;
    b.line({
      label: `${prefix}${a.kind} full-load current`,
      formula: 'I_FL = P / U₀',
      substitution: a.currentA != null ? `given ${fmt(each)} A` : `${a.powerW} / 230`,
      value: round(each * a.quantity),
      unit: 'A',
      note: a.quantity > 1 ? `× ${a.quantity}` : undefined,
    });
  });
  if (appliances.length === 0) return { iConnA: 0, allowanceA: 0, rowUsed: null, circuitCurrents };
  const rowUsed = appliances.some((a) => a.kind === 'range') ? 'cooking_range' : 'cooking_separate';
  b.line({ label: `${prefix}Connected cooking current`, formula: 'I_conn = Σ I_FL', value: round(iConn), unit: 'A' });
  const row = b.row(TC1, (r) => r.group === rowUsed, rowUsed);
  const app = applyRule(b, row, rowUsed, 0, iConn);
  b.line({
    label: `${prefix}Cooking group allowance (${rowUsed === 'cooking_range' ? 'range' : 'separate oven/cooktop'})`,
    formula: 'A_C = rule_C(I_conn)',
    substitution: app.text,
    value: round(app.allowanceA),
    unit: 'A',
  });
  return { iConnA: iConn, allowanceA: app.allowanceA, rowUsed, circuitCurrents };
}

export function runCooking(ctx: CalcContext, appliances: CookingAppliance[]): CalcResult<CookingOutput> {
  const b = new Builder(ctx, 'calc.cooking', 'Ovens, cooktops and ranges', [
    { standard: 'AS/NZS 3000', ref: 'Appendix C, Table C1 – cooking appliance group', note: EDITION_NOTE },
  ]);
  try {
    const out = cookingAllowance(b, appliances);
    b.flag({
      severity: 'info',
      code: 'cooking-circuit-not-diversified',
      message: 'Each cooking final subcircuit is sized for its own full current (or the manufacturer’s stated circuit rating) – the group allowance is for maximum demand only.',
    });
    return b.result(true, out);
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, { iConnA: 0, allowanceA: null, rowUsed: null, circuitCurrents: [] });
    throw e;
  }
}

// ---------------- calc.md ----------------

export interface MdGroupLine {
  group: MdGroupId;
  groupName: string;
  points: number;
  iConnA: number;
  allowanceA: number;
  text: string;
  loads: string[];
}

export interface MdPhase {
  phase: Phase;
  groups: MdGroupLine[];
  totalA: number;
}

export interface MdOutput {
  phases: MdPhase[];
  maxDemandA: number | null;
  heaviestPhase: Phase | null;
  singlePhaseLimitA: number | null;
}

export interface MdInput {
  loads: Load[];
  supplyPhases: 1 | 3;
  /** Label for the working, e.g. "whole installation" or "sub-board DB-G". */
  scope?: string;
  /** Skip the single-phase limit check (e.g. submains). */
  checkSupplyLimit?: boolean;
}

export function runMaxDemand(ctx: CalcContext, input: MdInput): CalcResult<MdOutput> {
  const b = new Builder(ctx, 'calc.md', `Maximum demand${input.scope ? ` – ${input.scope}` : ''}`, MD_REFS);
  const phasesUsed: Phase[] = input.supplyPhases === 1 ? ['L1'] : ['L1', 'L2', 'L3'];
  const empty: MdOutput = { phases: [], maxDemandA: null, heaviestPhase: null, singlePhaseLimitA: null };
  try {
    const phases: MdPhase[] = [];
    for (const ph of phasesUsed) {
      // Loads on this phase. Single-phase supply: everything is on L1.
      const onPhase = input.loads.filter((l) => input.supplyPhases === 1 || l.phase === ph || l.phase === '3P');
      b.line({ label: `Phase ${ph}`, note: `${onPhase.length} load entries` });
      const groups: MdGroupLine[] = [];

      // Cooking first (its own calc)
      const cooking = onPhase.filter((l) => COOKING_KINDS.includes(l.kind));
      if (cooking.length) {
        const out = cookingAllowance(
          b,
          cooking.map((l) => ({ kind: l.kind as CookingAppliance['kind'], powerW: l.powerW, currentA: l.currentA ?? (l.phase === '3P' ? applianceCurrent(l) : undefined), quantity: l.quantity })),
          `${ph} `,
        );
        groups.push({
          group: out.rowUsed!,
          groupName: MD_GROUPS.find((g) => g.id === out.rowUsed)!.name,
          points: 0,
          iConnA: out.iConnA,
          allowanceA: out.allowanceA ?? 0,
          text: 'see cooking working above',
          loads: cooking.map((l) => l.description || loadKind(l.kind).name),
        });
      }

      for (const g of MD_GROUPS) {
        if (g.id === 'cooking_range' || g.id === 'cooking_separate') continue;
        let inGroup = onPhase.filter((l) => groupFor(l.kind) === g.id);
        if (!inGroup.length) continue;

        // EV with commissioned DLM uses the managed allowance instead of the table rule.
        if (g.id === 'ev') {
          const managed = inGroup.filter((l) => l.dlmAllowanceA != null);
          for (const l of managed) {
            groups.push({
              group: 'ev',
              groupName: 'EV charging (dynamic load management)',
              points: 0,
              iConnA: applianceCurrent(l) * l.quantity,
              allowanceA: l.dlmAllowanceA! * l.quantity,
              text: `managed allowance ${l.dlmAllowanceA} A (DLM commissioned – record its settings)`,
              loads: [l.description || 'EV charger'],
            });
            b.line({ label: `${ph} EV (managed)`, substitution: `DLM allowance ${l.dlmAllowanceA} A`, value: l.dlmAllowanceA! * l.quantity, unit: 'A' });
            b.flag({
              severity: 'warn',
              code: 'ev-dlm',
              message: `EV demand uses a managed allowance of ${l.dlmAllowanceA} A. Confirm the load-management method is allowed and record the commissioned settings.`,
            });
          }
          inGroup = inGroup.filter((l) => l.dlmAllowanceA == null);
          if (!inGroup.length) continue;
        }

        const isPoints = inGroup.every((l) => loadKind(l.kind).points);
        const points = isPoints ? inGroup.reduce((s, l) => s + l.quantity, 0) : 0;
        const iConn = inGroup.reduce((s, l) => s + applianceCurrent(l) * l.quantity, 0);
        const row = b.row('AS3000.TC1', (r) => r.group === g.id, g.id);
        const app = applyRule(b, row, g.id, isPoints ? points : inGroup.reduce((s, l) => s + l.quantity, 0), iConn);
        groups.push({
          group: g.id,
          groupName: g.name,
          points,
          iConnA: iConn,
          allowanceA: app.allowanceA,
          text: app.text,
          loads: inGroup.map((l) => l.description || loadKind(l.kind).name),
        });
        b.line({
          label: `${ph} ${g.name}`,
          formula: isPoints ? 'A = A_first + A_step × ceil(max(0, n − n_first) / n_step)' : `rule: ${row.rule}`,
          substitution: app.text,
          value: round(app.allowanceA),
          unit: 'A',
          note: isPoints ? `${points} points` : `connected ${fmt(iConn)} A`,
        });
      }
      const total = groups.reduce((s, g) => s + g.allowanceA, 0);
      b.line({ label: `Maximum demand, phase ${ph}`, formula: 'MD = Σ A_g', substitution: groups.map((g) => fmt(g.allowanceA)).join(' + ') || '0', value: round(total), unit: 'A' });
      phases.push({ phase: ph, groups, totalA: total });
    }

    const heaviest = phases.reduce((a, p) => (p.totalA > a.totalA ? p : a), phases[0]);
    const out: MdOutput = { phases, maxDemandA: heaviest.totalA, heaviestPhase: heaviest.phase, singlePhaseLimitA: null };
    let ok = true;

    if (input.supplyPhases === 1 && input.checkSupplyLimit !== false) {
      const limit = b.rule('single_phase_max_A', 'single-phase MD limit');
      out.singlePhaseLimitA = limit;
      if (limit == null) {
        b.flag({ severity: 'warn', code: 'no-sp-limit', message: 'Single-phase MD limit not entered (Service and Installation Rules / distributor). The supply check was skipped.' });
      } else if (heaviest.totalA > limit) {
        ok = false;
        const ev = input.loads.find((l) => l.kind === 'ev' && l.dlmAllowanceA == null);
        b.flag({
          severity: 'fail',
          code: 'md-exceeds-single-phase',
          message: `Maximum demand ${fmt(heaviest.totalA)} A exceeds the single-phase limit of ${limit} A.`,
          why: 'The distributor will not connect this demand on a single-phase service.',
          fixes: [
            ...(ev ? [{ label: 'Commission EV dynamic load management and enter its managed allowance', patch: { target: 'load' as const, id: ev.id, changes: { dlmAllowanceA: 16 } } }] : []),
            { label: 'Apply for a three-phase supply', patch: { target: 'project' as const, id: '', changes: { 'supply.phases': 3 } } },
            { label: 'Reduce or manage other large loads (e.g. load-shedding controller)' },
          ],
        });
      } else {
        b.line({ label: 'Check against single-phase limit', substitution: `${fmt(heaviest.totalA)} A ≤ ${limit} A`, value: 'PASS' });
      }
    }
    if (input.loads.some((l) => l.kind === 'battery_charge')) {
      b.flag({ severity: 'info', code: 'battery-grid-charge', message: 'Battery grid charging is included as a load.' });
    }
    return b.result(ok, out);
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, empty);
    throw e;
  }
}
