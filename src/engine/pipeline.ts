// Runs the design steps in order, each result feeding the next.
import { cableType } from '../data/catalogue';
import type { DataProvider } from '../data/resolve';
import { Builder, fmt, round } from './builder';
import { CCC_REFS, computeIz, smallestSize } from './calcs/ccc';
import type { CccInput } from './calcs/ccc';
import { runMaxDemand } from './calcs/md';
import type { MdOutput } from './calcs/md';
import { VD_REFS, computeVd } from './calcs/vd';
import { conductorR, earthSize } from './calcs/conductors';
import { runEfli } from './calcs/efli';
import type { UpstreamLoop } from './calcs/efli';
import { runPfc } from './calcs/pfc';
import { runBonding, runEarthing } from './calcs/earthing';
import type { EarthItem } from './calcs/earthing';
import { runMainSwitch } from './calcs/protection';
import { runRcd } from './calcs/rcd';
import type { RcdOutput } from './calcs/rcd';
import { runConduit } from './calcs/conduit';
import type { ConduitCable } from './calcs/conduit';
import { runNccLighting } from './calcs/ncc';
import type { RcdCategory } from '../data/catalogue';
import { runPv } from './calcs/pv';
import type { AcPathItem } from './calcs/pv';
import { runBattery } from './calcs/battery';
import { runHotWater } from './calcs/hotwater';
import { runPhaseBalance } from './calcs/phase';
import type { PhaseGroup } from './calcs/phase';
import type { VdInput } from './calcs/vd';
import type { Circuit, Load, Project, Section } from './project';
import { applianceCurrent, loadKind } from './project';
import { EDITION_NOTE, MissingData } from './types';
import type { CalcContext, CalcResult, Fix, Flag } from './types';

export interface StepItem {
  id: string;
  label: string;
  result: CalcResult;
}

export interface DesignStep {
  n: number;
  id: string;
  title: string;
  calcRef: string;
  available: boolean;
  items: StepItem[];
}

export interface DesignResult {
  steps: DesignStep[];
  summary: {
    fails: number;
    warns: number;
    incomplete: number;
    unverifiedLookups: number;
    trainingData: boolean;
    maxDemandA: number | null;
  };
  /** Design current and VD totals per circuit, for the schedule. */
  circuits: Record<string, { designA: number | null; izA: number | null; vdV: number | null; runningPct: number | null; zsOhm?: number | null; zsMaxOhm?: number | null; earthMm2?: number | null; rcd?: string }>;
  /** Prospective fault current at each board, A. */
  boards: Record<string, { ipfA: number | null }>;
}

export const STEP_DEFS = [
  { n: 1, id: 'md', title: 'Maximum demand', calcRef: 'calc.md', available: true },
  { n: 2, id: 'mains', title: 'Consumer mains and submains', calcRef: 'calc.mains', available: true },
  { n: 3, id: 'protection', title: 'Main switch and protective devices', calcRef: 'calc.protection', available: true },
  { n: 4, id: 'cables', title: 'Final subcircuit cable sizing', calcRef: 'calc.ccc', available: true },
  { n: 5, id: 'vd', title: 'Voltage drop and running totals', calcRef: 'calc.vd', available: true },
  { n: 6, id: 'efli', title: 'Earth fault loop impedance', calcRef: 'calc.efli', available: true },
  { n: 7, id: 'pfc', title: 'Prospective fault current', calcRef: 'calc.pfc', available: true },
  { n: 8, id: 'earthing', title: 'Earthing and bonding', calcRef: 'calc.earthing', available: true },
  { n: 9, id: 'rcd', title: 'RCD allocation', calcRef: 'calc.rcd', available: true },
  { n: 10, id: 'conduit', title: 'Conduit fill', calcRef: 'calc.conduit', available: true },
  { n: 11, id: 'ncc', title: 'NCC lighting power density', calcRef: 'calc.ncc-lighting', available: true },
  { n: 12, id: 'pv', title: 'Solar PV, battery and hot water', calcRef: 'calc.pv', available: true },
  { n: 13, id: 'phase', title: 'Phase balancing (three phase)', calcRef: 'calc.phase-balance', available: true },
] as const;

export function contextFor(project: Project, data: DataProvider): CalcContext {
  return { data, state: project.site.state, distributorId: project.distributorId };
}

/** Loads supplied by a board, including boards fed from it. */
export function loadsDownstream(p: Project, boardId: string, seen = new Set<string>()): Load[] {
  if (seen.has(boardId)) return [];
  seen.add(boardId);
  const circuitIds = new Set(p.circuits.filter((c) => c.boardId === boardId).map((c) => c.id));
  const own = p.loads.filter((l) => l.circuitId && circuitIds.has(l.circuitId));
  const sub = p.sections.filter((s) => s.kind === 'submain' && s.fromBoardId === boardId).flatMap((s) => loadsDownstream(p, s.toBoardId, seen));
  return [...own, ...sub];
}

/** Sections from the point of supply down to a board, in order. */
export function pathToBoard(p: Project, boardId: string): Section[] {
  const path: Section[] = [];
  let current: string | undefined = boardId;
  const guard = new Set<string>();
  while (current && !guard.has(current)) {
    guard.add(current);
    const feeder: Section | undefined = p.sections.find((s) => s.toBoardId === current);
    if (!feeder) break;
    path.unshift(feeder);
    current = feeder.kind === 'submain' ? feeder.fromBoardId : undefined;
  }
  return path;
}

export function circuitDesignCurrent(p: Project, c: Circuit): { a: number; why: string } {
  if (c.designCurrentOverrideA != null) return { a: c.designCurrentOverrideA, why: 'entered by designer' };
  const loads = p.loads.filter((l) => l.circuitId === c.id);
  if (!loads.length) return { a: c.device.ratingA, why: 'no loads assigned – taken as device rating' };
  if (loads.some((l) => loadKind(l.kind).points)) return { a: c.device.ratingA, why: 'lighting/socket-outlet circuit – taken as device rating (conservative)' };
  const a = loads.reduce((s, l) => s + applianceCurrent(l) * l.quantity, 0);
  return { a, why: `sum of appliance full-load currents (${loads.map((l) => fmt(applianceCurrent(l) * l.quantity)).join(' + ')})` };
}

const CATEGORY_OF: Record<string, RcdCategory> = {
  lighting: 'lighting',
  socket10: 'socket',
  socket15: 'socket',
  socket20: 'socket',
  oven: 'cooking',
  cooktop: 'cooking',
  range: 'cooking',
  hws_storage: 'water_heating',
  hws_heatpump: 'water_heating',
  hws_instant: 'water_heating',
  ac: 'hvac',
  heating: 'hvac',
  pool: 'pool_spa',
  spa: 'pool_spa',
  ev: 'ev',
};

/** Circuit category for RCD rules – the first matching load kind in priority order. */
export function circuitCategory(p: Project, c: Circuit): RcdCategory {
  const cats = new Set(p.loads.filter((l) => l.circuitId === c.id).map((l) => CATEGORY_OF[l.kind] ?? 'other'));
  for (const k of ['socket', 'lighting', 'ev', 'pool_spa', 'cooking', 'water_heating', 'hvac'] as RcdCategory[]) if (cats.has(k)) return k;
  return 'other';
}

function isSocketCircuit(p: Project, c: Circuit): boolean {
  return p.loads.some((l) => l.circuitId === c.id && (l.kind === 'socket10' || l.kind === 'socket15' || l.kind === 'socket20'));
}

function cccInput(x: { cable: { typeId: string; sizeMm2: number }; route: Circuit['route'] }): CccInput {
  return { cableTypeId: x.cable.typeId, sizeMm2: x.cable.sizeMm2, method: x.route.method, ambientC: x.route.ambientC, grouping: x.route.grouping, insulation: x.route.insulation };
}

// ---------------- Step 2: mains & submains ----------------

function sectionCapacity(ctx: CalcContext, s: Section, designA: number | null, mdWorking: string): CalcResult {
  const b = new Builder(ctx, 'calc.mains', s.name, [
    ...CCC_REFS,
    { standard: 'AS/NZS 3000', ref: 'Clause 2.2.2 and consumer mains / submains requirements of Section 3', note: EDITION_NOTE },
    { standard: 'Victorian SIR', ref: 'Consumer mains minimum size and type (distributor dependent)' },
  ]);
  try {
    if (designA == null) throw new MissingData('calc.md', 'maximum demand could not be calculated');
    b.line({ label: 'Design current I_B', substitution: mdWorking, value: round(designA), unit: 'A' });
    const out = computeIz(b, cccInput(s));
    let ok = out.izA >= designA;
    b.line({ label: 'Capacity check', substitution: `I_z ${fmt(out.izA)} A ${ok ? '≥' : '<'} I_B ${fmt(designA)} A`, value: ok ? 'PASS' : 'FAIL' });
    const fixes: Fix[] = [];
    let required = designA;
    if (s.deviceRatingA != null) {
      const coordOk = designA <= s.deviceRatingA && s.deviceRatingA <= out.izA;
      required = Math.max(designA, s.deviceRatingA);
      b.line({ label: 'Coordination with protective device', formula: 'I_B ≤ I_N ≤ I_z', substitution: `${fmt(designA)} ≤ ${s.deviceRatingA} ≤ ${fmt(out.izA)}`, value: coordOk ? 'PASS' : 'FAIL' });
      if (!coordOk) ok = false;
      if (designA > s.deviceRatingA) b.flag({ severity: 'fail', code: 'device-below-design', message: `Protective device ${s.deviceRatingA} A is below the design current ${fmt(designA)} A.` });
    }
    if (!ok) {
      const up = smallestSize(ctx, cccInput(s), required, s.cable.sizeMm2);
      if (up) fixes.push({ label: `Upsize to ${up.sizeMm2} mm² (I_z ${fmt(up.izA)} A)`, patch: { target: 'section', id: s.id, changes: { 'cable.sizeMm2': up.sizeMm2 } } });
      b.flag({ severity: 'fail', code: 'section-capacity', message: `${s.name}: I_z ${fmt(out.izA)} A is below the required ${fmt(required)} A.`, fixes });
    }
    if (s.kind === 'consumer_mains') {
      const minSize = b.rule('cm_min_size_mm2', 'consumer mains minimum size');
      if (minSize == null) b.flag({ severity: 'warn', code: 'no-cm-min', message: 'Distributor minimum consumer mains size not entered – check the SIR.' });
      else if (s.cable.sizeMm2 < minSize) {
        ok = false;
        b.flag({ severity: 'fail', code: 'cm-below-min', message: `Consumer mains ${s.cable.sizeMm2} mm² is below the distributor minimum ${minSize} mm².`, fixes: [{ label: `Use ${minSize} mm²`, patch: { target: 'section', id: s.id, changes: { 'cable.sizeMm2': minSize } } }] });
      } else b.line({ label: 'Distributor minimum size', substitution: `${s.cable.sizeMm2} mm² ≥ ${minSize} mm²`, value: 'PASS' });
      b.flag({ severity: 'info', code: 'cm-protection', message: 'Consumer mains are normally protected by the distributor’s service fuse – confirm its rating and that the mains are rated to suit (SIR).' });
    }
    return b.result(ok, { designA, izA: out.izA });
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, { designA, izA: null });
    throw e;
  }
}

// ---------------- Step 4: final subcircuits ----------------

function circuitCable(ctx: CalcContext, p: Project, c: Circuit): { result: CalcResult; designA: number; izA: number | null } {
  const b = new Builder(ctx, 'calc.ccc', `${c.number} ${c.description}`, [
    ...CCC_REFS,
    { standard: 'AS/NZS 3000', ref: 'Clause 2.5 – coordination I_B ≤ I_N ≤ I_z and I₂ ≤ 1.45 I_z', note: EDITION_NOTE },
  ]);
  const d = circuitDesignCurrent(p, c);
  try {
    b.line({ label: 'Design current I_B', substitution: d.why, value: round(d.a), unit: 'A' });
    b.line({ label: 'Protective device I_N', substitution: `${c.device.type} curve ${c.device.curve}`, value: c.device.ratingA, unit: 'A' });
    const out = computeIz(b, cccInput(c));
    const okB = d.a <= c.device.ratingA;
    const okZ = c.device.ratingA <= out.izA;
    b.line({ label: 'Coordination', formula: 'I_B ≤ I_N ≤ I_z', substitution: `${fmt(d.a)} ≤ ${c.device.ratingA} ≤ ${fmt(out.izA)}`, value: okB && okZ ? 'PASS' : 'FAIL' });
    if (c.device.type !== 'fuse') b.line({ label: 'I₂ ≤ 1.45 I_z', note: 'For circuit breakers I₂ = 1.45 I_N, so this is met when I_N ≤ I_z.' });
    if (!okB) {
      b.flag({ severity: 'fail', code: 'device-below-design', message: `Device ${c.device.ratingA} A is below the design current ${fmt(d.a)} A.`, why: 'The circuit breaker would trip under normal load.', fixes: [{ label: 'Increase the device rating (and re-check the cable)' }, { label: 'Split the load over two circuits' }] });
    }
    if (!okZ) {
      const fixes: Fix[] = [];
      if (c.route.insulation !== 'none') {
        const iz = smallestSize(ctx, { ...cccInput(c), insulation: 'none' }, c.device.ratingA, c.cable.sizeMm2);
        if (iz && iz.sizeMm2 === c.cable.sizeMm2) fixes.push({ label: `Reroute clear of thermal insulation (I_z ${fmt(iz.izA)} A)`, patch: { target: 'circuit', id: c.id, changes: { 'route.insulation': 'none' } } });
      }
      const up = smallestSize(ctx, cccInput(c), c.device.ratingA, c.cable.sizeMm2);
      if (up) fixes.push({ label: `Upsize to ${up.sizeMm2} mm² (I_z ${fmt(up.izA)} A)`, patch: { target: 'circuit', id: c.id, changes: { 'cable.sizeMm2': up.sizeMm2 } } });
      if (c.route.grouping.circuits > 1) fixes.push({ label: 'Separate from the grouped circuits' });
      b.flag({ severity: 'fail', code: 'iz-below-in', message: `Cable capacity ${fmt(out.izA)} A is below the device rating ${c.device.ratingA} A.`, why: 'The cable is not protected against overload.', fixes });
    }
    return { result: b.result(okB && okZ, { designA: d.a, izA: out.izA }), designA: d.a, izA: out.izA };
  } catch (e) {
    if (e instanceof MissingData) return { result: b.missing(e, { designA: d.a, izA: null }), designA: d.a, izA: null };
    throw e;
  }
}

// ---------------- Step 5: voltage drop ----------------

function vdQuiet(ctx: CalcContext, input: VdInput): number | null {
  const b = new Builder(ctx, 'calc.vd', '');
  try {
    return computeVd(b, input).vdV;
  } catch {
    return null;
  }
}

export function runDesign(project: Project, data: DataProvider): DesignResult {
  const ctx = contextFor(project, data);
  const phases = project.supply.phases;
  const steps: DesignStep[] = STEP_DEFS.map((s) => ({ ...s, items: [] }));
  const step = (id: string) => steps.find((s) => s.id === id)!;
  const circuitsOut: DesignResult['circuits'] = {};

  // Step 1
  const md = runMaxDemand(ctx, { loads: project.loads, supplyPhases: phases, scope: 'whole installation' });
  step('md').items.push({ id: 'md', label: 'Whole installation', result: md });
  const mdA = (md.outputs as MdOutput).maxDemandA;

  // Step 2
  const sectionDesign: Record<string, number | null> = {};
  for (const s of project.sections) {
    let designA: number | null;
    let why: string;
    if (s.designCurrentOverrideA != null) {
      designA = s.designCurrentOverrideA;
      why = 'entered by designer';
    } else if (s.kind === 'consumer_mains') {
      designA = mdA;
      why = `maximum demand (step 1)${phases === 3 ? ', heaviest phase' : ''}`;
    } else {
      const sub = runMaxDemand(ctx, { loads: loadsDownstream(project, s.toBoardId), supplyPhases: phases, scope: s.name, checkSupplyLimit: false });
      step('mains').items.push({ id: `${s.id}-md`, label: `${s.name} – maximum demand of loads supplied`, result: sub });
      designA = (sub.outputs as MdOutput).maxDemandA;
      why = 'maximum demand of loads on the sub-board (Table C1 applied to those loads)';
    }
    sectionDesign[s.id] = designA;
    step('mains').items.push({ id: s.id, label: s.name, result: sectionCapacity(ctx, s, designA, why) });
  }

  // Step 4
  const circuitDesign: Record<string, number> = {};
  for (const c of project.circuits) {
    const r = circuitCable(ctx, project, c);
    circuitDesign[c.id] = r.designA;
    circuitsOut[c.id] = { designA: r.designA, izA: r.izA, vdV: null, runningPct: null };
    step('cables').items.push({ id: c.id, label: `${c.number} ${c.description}`, result: r.result });
  }

  // Step 5
  const limitB = new Builder(ctx, 'calc.vd', '');
  const limitPct = limitB.tryValue('AS3000.RULES', (r) => r.rule === 'vd_limit_pct', 'value', 'voltage drop limit');
  const uNom = phases === 3 ? 400 : 230;
  const sectionVd: Record<string, number | null> = {};
  const split = project.settings.vdSplit;
  const method = project.settings.vdMethod;

  const vdItem = (
    label: string,
    input: VdInput,
    upstream: { name: string; v: number | null }[],
    sharePct: number,
    patchTarget: { target: 'circuit' | 'section'; id: string; cable: { typeId: string; sizeMm2: number } },
  ): { result: CalcResult; vd: number | null; totalPct: number | null } => {
    const b = new Builder(ctx, 'calc.vd', label, VD_REFS);
    try {
      if (limitPct == null) throw new MissingData('AS3000.RULES', 'voltage drop limit (AS3000.RULES vd_limit_pct) has not been entered');
      b.record('AS3000.RULES', 'voltage drop limit', limitPct);
      b.line({ label: 'Current used', substitution: `${fmt(input.currentA)} A`, value: round(input.currentA), unit: 'A' });
      const out = computeVd(b, input);
      if (upstream.some((u) => u.v == null)) throw new MissingData('calc.vd', 'an upstream section voltage drop could not be calculated');
      const up = upstream.reduce((s, u) => s + (u.v ?? 0), 0);
      const total = up + out.vdV!;
      const totalPct = (100 * total) / uNom;
      b.line({
        label: 'Running total from point of supply',
        formula: 'V_d,total = Σ V_d(upstream) + V_d(this section)',
        substitution: [...upstream.map((u) => `${fmt(u.v!)} (${u.name})`), fmt(out.vdV!)].join(' + '),
        value: round(total),
        unit: 'V',
      });
      const okTotal = totalPct <= limitPct;
      b.line({ label: 'Total check', substitution: `${fmt(totalPct)} % ${okTotal ? '≤' : '>'} ${limitPct} % (${fmt((limitPct / 100) * uNom)} V)`, value: okTotal ? 'PASS' : 'FAIL' });
      const okShare = out.vdPct! <= sharePct;
      b.line({ label: 'Share of the budget', substitution: `${fmt(out.vdPct!)} % ${okShare ? '≤' : '>'} ${sharePct} % allocated to this section`, value: okShare ? 'OK' : 'OVER' });

      const allowV = Math.max(0, (sharePct / 100) * uNom);
      const fixes: Fix[] = [];
      if (!okShare || !okTotal) {
        const ct = cableType(input.cableTypeId);
        const target = okTotal ? allowV : Math.min(allowV, (limitPct / 100) * uNom - up);
        for (const s of ct?.sizes ?? []) {
          if (s <= input.sizeMm2) continue;
          const v = vdQuiet(ctx, { ...input, sizeMm2: s });
          if (v != null && v <= target) {
            fixes.push({ label: `Upsize to ${s} mm² (V_d ${fmt(v)} V)`, patch: { target: patchTarget.target, id: patchTarget.id, changes: { 'cable.sizeMm2': s } } });
            break;
          }
        }
        const vcEff = (out.vdV! * 1000) / (input.currentA * out.effectiveLengthM);
        const lmax = (1000 * target) / (vcEff * input.currentA) * (input.loadModel === 'distributed' ? 2 : 1);
        fixes.push({ label: `Keep the route length ≤ ${fmt(lmax, 1)} m` });
        if (patchTarget.target === 'circuit') fixes.push({ label: 'Split the circuit' });
      }
      if (!okTotal) {
        b.flag({ severity: 'fail', code: 'vd-total', message: `Total voltage drop ${fmt(totalPct)} % exceeds the ${limitPct} % limit.`, why: 'Voltage at the point of use would be too low.', fixes });
      } else if (!okShare) {
        b.flag({ severity: 'warn', code: 'vd-share', message: `${label} uses ${fmt(out.vdPct!)} %, more than its ${sharePct} % share. The ${limitPct} % total is still met (${fmt(totalPct)} %).`, fixes: [{ label: 'Accept – total is within the limit' }, ...fixes] });
      }
      return { result: b.result(okTotal, { vdV: out.vdV, totalV: total, totalPct }), vd: out.vdV, totalPct };
    } catch (e) {
      if (e instanceof MissingData) return { result: b.missing(e, {}), vd: null, totalPct: null };
      throw e;
    }
  };

  // Sections in path order (consumer mains first)
  const orderedSections = [...project.sections].sort((a, b) => pathToBoard(project, a.toBoardId).length - pathToBoard(project, b.toBoardId).length);
  for (const s of orderedSections) {
    const designA = sectionDesign[s.id];
    const upstream = pathToBoard(project, s.toBoardId)
      .filter((x) => x.id !== s.id)
      .map((x) => ({ name: x.name, v: sectionVd[x.id] ?? null }));
    if (designA == null) {
      sectionVd[s.id] = null;
      const b = new Builder(ctx, 'calc.vd', s.name, VD_REFS);
      step('vd').items.push({ id: s.id, label: s.name, result: b.missing(new MissingData('calc.md', 'design current not available (see step 1/2)'), {}) });
      continue;
    }
    const r = vdItem(
      s.name,
      { cableTypeId: s.cable.typeId, sizeMm2: s.cable.sizeMm2, currentA: designA, lengthM: s.route.lengthM, phases, method },
      upstream,
      s.kind === 'consumer_mains' ? split.mains : split.submains,
      { target: 'section', id: s.id, cable: s.cable },
    );
    sectionVd[s.id] = r.vd;
    step('vd').items.push({ id: s.id, label: s.name, result: r.result });
  }
  for (const c of project.circuits) {
    const upstream = pathToBoard(project, c.boardId).map((x) => ({ name: x.name, v: sectionVd[x.id] ?? null }));
    const loadModel = isSocketCircuit(project, c) ? (c.loadModel ?? project.settings.socketLoadModel) : 'end';
    const r = vdItem(
      `${c.number} ${c.description}`,
      { cableTypeId: c.cable.typeId, sizeMm2: c.cable.sizeMm2, currentA: circuitDesign[c.id], lengthM: c.route.lengthM, phases: 1, method, loadModel },
      upstream,
      split.final,
      { target: 'circuit', id: c.id, cable: c.cable },
    );
    circuitsOut[c.id] = { ...circuitsOut[c.id], vdV: r.vd, runningPct: r.totalPct };
    step('vd').items.push({ id: c.id, label: `${c.number} ${c.description}`, result: r.result });
  }

  // Step 3 – main switch
  const ms = project.mainSwitch ?? { ratingA: 100 };
  step('protection').items.push({
    id: 'ms',
    label: `Main switch ${ms.ratingA} A`,
    result: runMainSwitch(ctx, { maxDemandA: mdA, mainSwitchA: ms.ratingA, serviceFuseA: project.supply.serviceFuseA }),
  });

  // Step 6 – earth fault loop impedance
  const zb = new Builder(ctx, 'calc.efli', '');
  const zExt = project.supply.zExtOhm ?? zb.rule('zext_ohm', 'external loop impedance');
  const upstreamFor = (boardId: string): { loops: UpstreamLoop[]; b: Builder } | null => {
    const b = new Builder(ctx, 'calc.efli', '');
    try {
      const loops = pathToBoard(project, boardId).map((s) => {
        const t = cableType(s.cable.typeId)?.ratingTempC ?? 75;
        const rph = conductorR(b, s.cable.sizeMm2, t);
        if (s.kind === 'consumer_mains') return { name: s.name, ohm: (2 * s.route.lengthM * rph) / 1000 };
        const pe = earthSize(b, s.cable).mm2;
        return { name: s.name, ohm: (s.route.lengthM * (rph + conductorR(b, pe, t))) / 1000 };
      });
      return { loops, b };
    } catch (e) {
      if (e instanceof MissingData) return null;
      throw e;
    }
  };
  for (const c of project.circuits) {
    const eb = new Builder(ctx, 'calc.efli', '');
    let earth: number | null = null;
    try {
      earth = earthSize(eb, c.cable).mm2;
    } catch (e) {
      if (!(e instanceof MissingData)) throw e;
      step('efli').items.push({ id: c.id, label: `${c.number} ${c.description}`, result: new Builder(ctx, 'calc.efli', c.description).missing(e, {}) });
      continue;
    }
    const up = upstreamFor(c.boardId);
    const r = runEfli(
      ctx,
      {
        device: c.device,
        cableTypeId: c.cable.typeId,
        phaseMm2: c.cable.sizeMm2,
        earthMm2: earth,
        lengthM: c.route.lengthM,
        zExtOhm: up ? zExt : null,
        upstream: up?.loops ?? [],
        circuitId: c.id,
      },
      `${c.number} ${c.description}`,
    );
    r.working.unshift({ label: 'Earth conductor', value: earth, unit: 'mm²', note: c.cable.earthMm2 != null ? 'stated' : 'from cable data / Table 5.1' });
    r.lookups.push(...eb.lookups, ...zb.lookups, ...(up?.b.lookups ?? []));
    const o = r.outputs as { zsOhm: number | null; zsMaxOhm: number | null };
    circuitsOut[c.id] = { ...circuitsOut[c.id], zsOhm: o.zsOhm, zsMaxOhm: o.zsMaxOhm, earthMm2: earth };
    step('efli').items.push({ id: c.id, label: `${c.number} ${c.description}`, result: r });
  }

  // Step 7 – prospective fault current per board
  const boardsOut: DesignResult['boards'] = {};
  for (const board of project.boards) {
    const path = pathToBoard(project, board.id).map((s) => ({ name: s.name, sizeMm2: s.cable.sizeMm2, lengthM: s.route.lengthM }));
    const onBoard = project.circuits.filter((c) => c.boardId === board.id);
    const devices = [
      ...(board.id === 'msb' ? [{ label: `Main switch ${ms.ratingA} A`, breakingkA: ms.shortCircuitkA, patch: (kA: number) => ({ target: 'project' as const, id: '', changes: { 'mainSwitch.shortCircuitkA': kA } }) }] : []),
      ...onBoard.map((c) => ({
        label: `${c.number} ${c.device.type} ${c.device.ratingA} A`,
        breakingkA: c.device.breakingkA ?? 6,
        patch: (kA: number) => ({ target: 'circuit' as const, id: c.id, changes: { 'device.breakingkA': kA } }),
      })),
    ];
    const r = runPfc(ctx, {
      location: board.name,
      faultLevelkA: project.supply.faultLevelkA ?? null,
      xOverR: project.supply.xOverR ?? null,
      path,
      devices,
      cables: onBoard.map((c) => ({ label: `${c.number} ${c.description}`, cableTypeId: c.cable.typeId, sizeMm2: c.cable.sizeMm2, letThroughA2s: c.device.letThroughA2s })),
    });
    if (onBoard.some((c) => c.device.breakingkA == null)) {
      r.flags.push({ severity: 'info', code: 'default-6kA', message: 'Devices without a stated short-circuit rating are taken as 6 kA – enter the actual rating on the circuit.' });
    }
    boardsOut[board.id] = { ipfA: (r.outputs as { ipfA: number | null }).ipfA };
    step('pfc').items.push({ id: board.id, label: board.name, result: r });
  }

  // Step 8 – earthing and bonding
  {
    const cm = project.sections.find((s) => s.kind === 'consumer_mains');
    const ib = new Builder(ctx, 'calc.earthing', '');
    const items: EarthItem[] = [];
    let missing: MissingData | null = null;
    try {
      for (const s of project.sections.filter((x) => x.kind === 'submain')) {
        const e = earthSize(ib, s.cable);
        items.push({ label: s.name, activeMm2: s.cable.sizeMm2, earthMm2: e.mm2, how: e.how, patch: (mm2) => ({ target: 'section', id: s.id, changes: { 'cable.earthMm2': mm2 } }) });
      }
      for (const c of project.circuits) {
        const e = earthSize(ib, c.cable);
        items.push({ label: `${c.number} ${c.description}`, activeMm2: c.cable.sizeMm2, earthMm2: e.mm2, how: e.how, patch: (mm2) => ({ target: 'circuit', id: c.id, changes: { 'cable.earthMm2': mm2 } }) });
      }
    } catch (e) {
      if (!(e instanceof MissingData)) throw e;
      missing = e;
    }
    if (!cm) {
      const nb = new Builder(ctx, 'calc.earthing', 'Earthing');
      step('earthing').items.push({ id: 'earthing', label: 'Earthing conductors', result: nb.missing(new MissingData('project', 'no consumer mains defined'), {}) });
    } else if (missing) {
      step('earthing').items.push({ id: 'earthing', label: 'Earthing conductors', result: new Builder(ctx, 'calc.earthing', 'Earthing').missing(missing, {}) });
    } else {
      const r = runEarthing(ctx, { consumerMainsMm2: cm.cable.sizeMm2, mecMm2: project.earthing?.mecMm2, items });
      r.lookups.push(...ib.lookups);
      step('earthing').items.push({ id: 'earthing', label: 'Earthing conductors', result: r });
    }
    step('earthing').items.push({ id: 'bonding', label: 'Equipotential bonding', result: runBonding(ctx, { bondMm2: project.earthing?.bondMm2, parts: project.earthing?.bondedParts ?? [] }) });
  }

  // Step 9 – RCDs
  {
    const rcds = project.rcds ?? [];
    const r = runRcd(ctx, {
      circuits: project.circuits.map((c) => ({
        id: c.id,
        label: `${c.number} ${c.description}`,
        boardId: c.boardId,
        category: circuitCategory(project, c),
        deviceType: c.device.type,
        idnmA: c.device.idnmA,
        rcdType: c.device.rcdType,
        rcdId: c.rcdId,
      })),
      rcds: rcds.map((x) => {
        const ids = new Set(project.circuits.filter((c) => c.rcdId === x.id && c.device.type !== 'RCBO').map((c) => c.id));
        const loads = project.loads.filter((l) => l.circuitId && ids.has(l.circuitId));
        let demandA: number | null = null;
        if (loads.length) {
          const m = runMaxDemand(ctx, { loads, supplyPhases: phases, scope: x.name, checkSupplyLimit: false });
          demandA = (m.outputs as MdOutput).maxDemandA;
        }
        return { ...x, demandA };
      }),
    });
    const prot = (r.outputs as RcdOutput).protection;
    for (const c of project.circuits) circuitsOut[c.id] = { ...circuitsOut[c.id], rcd: prot[c.id] };
    step('rcd').items.push({ id: 'rcd', label: 'RCD allocation', result: r });
  }

  // Step 10 – conduit fill
  for (const cd of project.conduits ?? []) {
    const cables: ConduitCable[] = [];
    const cb = new Builder(ctx, 'calc.conduit', '');
    const extraFlags: Flag[] = [];
    let missing: MissingData | null = null;
    const k = cd.contents.length;
    for (const item of cd.contents) {
      const x = item.kind === 'circuit' ? project.circuits.find((c) => c.id === item.id) : project.sections.find((s) => s.id === item.id);
      if (!x) continue;
      const label = 'number' in x ? `${x.number} ${x.description}` : x.name;
      const ct = cableType(x.cable.typeId);
      if (ct?.form === 'single') {
        const cores = item.kind === 'section' && phases === 3 ? 4 : 2;
        cables.push({ label: `${label} – active/neutral`, cableTypeId: x.cable.typeId, sizeMm2: x.cable.sizeMm2, count: cores });
        if (!('kind' in x && x.kind === 'consumer_mains')) {
          try {
            const e = earthSize(cb, x.cable).mm2;
            cables.push({ label: `${label} – earth`, cableTypeId: x.cable.typeId, sizeMm2: e, count: 1 });
          } catch (e) {
            if (!(e instanceof MissingData)) throw e;
            missing = e;
          }
        }
      } else {
        cables.push({ label, cableTypeId: x.cable.typeId, sizeMm2: x.cable.sizeMm2, count: 1 });
      }
      if (k > 1 && x.route.grouping.circuits < k) {
        extraFlags.push({
          severity: 'warn',
          code: 'conduit-grouping',
          message: `${label} is in ${cd.name} with ${k - 1} other circuit(s) but its cable sizing uses ${x.route.grouping.circuits} grouped.`,
          why: 'Circuits in the same conduit are grouped and need the grouping derating.',
          fixes: [{ label: `Set grouping to ${k} circuits (bunched) and re-check`, patch: { target: item.kind, id: x.id, changes: { 'route.grouping.circuits': k, 'route.grouping.arrangement': 'bunched' } } }],
        });
      }
    }
    if (missing) {
      step('conduit').items.push({ id: cd.id, label: cd.name, result: new Builder(ctx, 'calc.conduit', `Conduit – ${cd.name}`).missing(missing, {}) });
      continue;
    }
    const r = runConduit(ctx, { name: cd.name, typeId: cd.typeId, nominalMm: cd.nominalMm, cables, extras: cd.extras, conduitId: cd.id, extraFlags });
    r.lookups.unshift(...cb.lookups);
    step('conduit').items.push({ id: cd.id, label: cd.name, result: r });
  }

  // Step 11 – NCC lighting
  step('ncc').items.push({ id: 'ncc', label: 'Lamp power density', result: runNccLighting(ctx, project.lighting ?? { zones: [], luminaires: [] }) });

  // Step 12 – solar PV, battery, hot water
  if (project.pv) {
    const pv = project.pv;
    const acPath: AcPathItem[] = [];
    const ic = pv.acCircuitId ? project.circuits.find((c) => c.id === pv.acCircuitId) : undefined;
    if (ic) {
      const ct = cableType(ic.cable.typeId);
      acPath.push({
        name: `${ic.number} ${ic.description}`,
        sizeMm2: ic.cable.sizeMm2,
        lengthM: ic.route.lengthM,
        ratingTempC: ct?.ratingTempC ?? 75,
        sizes: ct?.sizes,
        patch: (size) => ({ target: 'circuit', id: ic.id, changes: { 'cable.sizeMm2': size } }),
      });
      for (const sct of [...pathToBoard(project, ic.boardId)].reverse()) {
        acPath.push({ name: sct.name, sizeMm2: sct.cable.sizeMm2, lengthM: sct.route.lengthM, ratingTempC: cableType(sct.cable.typeId)?.ratingTempC ?? 75 });
      }
    }
    step('pv').items.push({ id: 'pv', label: 'Solar PV', result: runPv(ctx, { pv, acPath }) });
  }
  if (project.battery) {
    step('pv').items.push({ id: 'battery', label: `Battery – ${project.battery.name || 'system'}`, result: runBattery(ctx, project.battery, project.loads.some((l) => l.kind === 'battery_charge')) });
  }
  for (const l of project.loads.filter((x) => x.kind === 'hws_storage' || x.kind === 'hws_heatpump' || x.kind === 'hws_instant')) {
    const c = l.circuitId ? project.circuits.find((x) => x.id === l.circuitId) : undefined;
    step('pv').items.push({
      id: `hw-${l.id}`,
      label: `Hot water – ${l.description || l.kind}`,
      result: runHotWater(ctx, {
        label: l.description || 'water heater',
        kind: l.kind as 'hws_storage',
        powerW: l.powerW ?? applianceCurrent(l) * 230,
        boostW: l.boostW,
        boostSimultaneous: l.boostSimultaneous,
        controlledLoad: l.controlledLoad,
        circuitId: c?.id,
        deviceA: c?.device.ratingA,
        izA: c ? circuitsOut[c.id]?.izA : null,
      }),
    });
  }

  // Step 13 – phase balance (three-phase supplies)
  if (phases === 3) {
    const groups: PhaseGroup[] = [
      ...project.circuits.map((c) => ({ label: `circuit ${c.number} ${c.description}`, circuitId: c.id, loadIds: project.loads.filter((l) => l.circuitId === c.id).map((l) => l.id) })),
      ...project.loads.filter((l) => !l.circuitId).map((l) => ({ label: l.description || l.kind, loadIds: [l.id] })),
    ];
    step('phase').items.push({ id: 'phase', label: 'Phase balance', result: runPhaseBalance(ctx, { loads: project.loads, groups }) });
  }

  // Summary
  const all = steps.flatMap((s) => s.items.map((i) => i.result));
  const flags = all.flatMap((r) => r.flags);
  return {
    steps,
    circuits: circuitsOut,
    boards: boardsOut,
    summary: {
      /** Number of checks (results) that fail. */
      fails: all.filter((r) => r.ok === false).length,
      warns: flags.filter((f) => f.severity === 'warn').length,
      incomplete: all.filter((r) => r.ok === null).length,
      unverifiedLookups: all.flatMap((r) => r.lookups).filter((l) => l.status !== 'verified').length,
      trainingData: data.mode === 'training',
      maxDemandA: mdA,
    },
  };
}
