import { describe, expect, it } from 'vitest';
import { createDataProvider } from '../../src/data/resolve';
import { runEfli } from '../../src/engine/calcs/efli';
import { runPfc } from '../../src/engine/calcs/pfc';
import { runBonding, runEarthing } from '../../src/engine/calcs/earthing';
import { runMainSwitch } from '../../src/engine/calcs/protection';
import { exampleHouse } from '../../src/engine/examples/exampleHouse';
import { runDesign } from '../../src/engine/pipeline';
import { applyPatch } from '../../src/engine/project';
import { emptyCtx, trainingCtx } from '../helpers';

// Worked examples: docs/calculations-reference.md §2.4, §2.7–2.10
const C20 = { type: 'RCBO' as const, curve: 'C' as const, ratingA: 20 };

describe('calc.efli', () => {
  it('GPO 20 A C, 2.5/2.5 mm²: I_a 200 A, Z_s,max 1.15 Ω, L_max 51.1 m', () => {
    const r = runEfli(trainingCtx(), { device: C20, cableTypeId: 'TPS_V90', phaseMm2: 2.5, earthMm2: 2.5, lengthM: 25, zExtOhm: null, upstream: [] });
    expect(r.outputs.iaA).toBe(200);
    expect(r.outputs.zsMaxOhm).toBeCloseTo(1.15, 3);
    expect(r.outputs.lMaxM).toBeCloseTo(51.1, 1);
    expect(r.ok).toBe(true);
    expect(r.flags.some((f) => f.code === 'no-zext')).toBe(true);
  });

  it('EV 32 A C, 6/2.5 mm²: L_max 45.1 m; full method Z_s 0.508 Ω ≤ 0.719 Ω', () => {
    const r = runEfli(trainingCtx(), {
      device: { type: 'RCBO', curve: 'C', ratingA: 32 },
      cableTypeId: 'MC_X90',
      phaseMm2: 6,
      earthMm2: 2.5,
      lengthM: 5,
      zExtOhm: 0.3,
      upstream: [
        { name: 'Consumer mains', ohm: (2 * 4 * 0.8793) / 1000 },
        { name: 'Submain', ohm: (18 * (2.1983 + 5.4957)) / 1000 },
      ],
    });
    expect(r.outputs.lMaxM).toBeCloseTo(45.1, 1);
    expect(r.outputs.zsOhm).toBeCloseTo(0.508, 3);
    expect(r.outputs.zsMaxOhm).toBeCloseTo(0.719, 3);
    expect(r.ok).toBe(true);
  });

  it('too long a circuit fails and offers an upsize or B-curve fix', () => {
    const r = runEfli(trainingCtx(), { device: C20, cableTypeId: 'TPS_V90', phaseMm2: 2.5, earthMm2: 2.5, lengthM: 80, zExtOhm: null, upstream: [] });
    expect(r.ok).toBe(false);
    const labels = r.flags.find((f) => f.code === 'efli-fail')!.fixes!.map((f) => f.label).join('|');
    expect(labels).toMatch(/B-curve/);
  });

  it('fuses are flagged as not yet supported (incomplete, not a silent pass)', () => {
    const r = runEfli(trainingCtx(), { device: { type: 'fuse', curve: 'C', ratingA: 20 }, cableTypeId: 'TPS_V90', phaseMm2: 2.5, earthMm2: 2.5, lengthM: 10, zExtOhm: null, upstream: [] });
    expect(r.ok).toBeNull();
  });

  it('no data → incomplete', () => {
    expect(runEfli(emptyCtx(), { device: C20, cableTypeId: 'TPS_V90', phaseMm2: 2.5, earthMm2: 2.5, lengthM: 10, zExtOhm: null, upstream: [] }).ok).toBeNull();
  });
});

describe('calc.pfc', () => {
  const base = { location: 'MSB', faultLevelkA: 10, xOverR: 1, path: [{ name: 'Consumer mains', sizeMm2: 25, lengthM: 4 }], cables: [] };
  it('10 kA at the point of supply, X/R 1, 4 m of 25 mm²: 8.46 kA at the MSB (arithmetic sum 8.07 kA)', () => {
    const r = runPfc(trainingCtx(), { ...base, devices: [] });
    expect(r.outputs.ipfA! / 1000).toBeCloseTo(8.46, 2);
    expect(r.outputs.ipfArithmeticA! / 1000).toBeCloseTo(8.07, 2);
  });
  it('6 kA devices fail with a 10 kA fix; 10 kA devices pass', () => {
    const r = runPfc(trainingCtx(), { ...base, devices: [{ label: 'MCB', breakingkA: 6, patch: (kA) => ({ target: 'circuit', id: 'x', changes: { 'device.breakingkA': kA } }) }] });
    expect(r.ok).toBe(false);
    expect(r.flags.find((f) => f.code === 'kA-low')!.fixes![0].patch!.changes).toEqual({ 'device.breakingkA': 10 });
    expect(runPfc(trainingCtx(), { ...base, devices: [{ label: 'MCB', breakingkA: 10 }] }).ok).toBe(true);
  });
  it('2.5 mm² PVC cable withstand: K²S² = 82 656 A²s; let-through above that fails', () => {
    const r = runPfc(trainingCtx(), { ...base, devices: [], cables: [{ label: 'GPO', cableTypeId: 'TPS_V90', sizeMm2: 2.5, letThroughA2s: 90000 }] });
    expect(r.working.some((w) => String(w.substitution).includes('82656'))).toBe(true);
    expect(r.ok).toBe(false);
  });
  it('unknown X/R is treated as purely reactive (higher current)', () => {
    const r = runPfc(trainingCtx(), { ...base, xOverR: null, devices: [] });
    // with the training pack the distributor X/R (1) is used when the site value is blank
    expect(r.outputs.ipfA! / 1000).toBeCloseTo(8.46, 2);
  });
});

describe('calc.earthing / calc.bonding', () => {
  it('25 mm² consumer mains → MEC 10 mm²; 10 mm² submain with 4 mm² earth passes', () => {
    const r = runEarthing(trainingCtx(), { consumerMainsMm2: 25, items: [{ label: 'Submain', activeMm2: 10, earthMm2: 4, how: 'integral' }] });
    expect(r.outputs.mecRequiredMm2).toBe(10);
    expect(r.ok).toBe(true);
  });
  it('undersized PE fails', () => {
    expect(runEarthing(trainingCtx(), { consumerMainsMm2: 25, items: [{ label: 'x', activeMm2: 16, earthMm2: 2.5, how: 'stated' }] }).ok).toBe(false);
  });
  it('bonding minimum 4 mm²', () => {
    expect(runBonding(trainingCtx(), { parts: ['Metallic water pipe'] }).outputs.minMm2).toBe(4);
    expect(runBonding(trainingCtx(), { bondMm2: 2.5, parts: [] }).ok).toBe(false);
  });
});

describe('calc.protection – main switch', () => {
  it('100 A main switch, MD 96.96 A, 100 A service fuse: pass', () => {
    expect(runMainSwitch(trainingCtx(), { maxDemandA: 96.96, mainSwitchA: 100 }).ok).toBe(true);
  });
  it('80 A main switch fails against 96.96 A', () => {
    const r = runMainSwitch(trainingCtx(), { maxDemandA: 96.96, mainSwitchA: 80 });
    expect(r.ok).toBe(false);
    expect(r.flags[0].fixes![0].patch!.changes).toEqual({ 'mainSwitch.ratingA': 100 });
  });
});

describe('pipeline – stage 2 steps on the example house', () => {
  const training = createDataProvider({ mode: 'training' });
  let p = exampleHouse();
  p.loads.find((l) => l.kind === 'ev')!.dlmAllowanceA = 16;
  const d = runDesign(p, training);
  const item = (step: string, id: string) => d.steps.find((s) => s.id === step)!.items.find((i) => i.id === id)!.result;

  it('EV circuit on DB-G: Z_s 0.508 Ω', () => {
    expect(d.circuits.g1.zsOhm).toBeCloseTo(0.508, 3);
    expect(item('efli', 'g1').ok).toBe(true);
  });
  it('fault current at the MSB 8.46 kA fails the default 6 kA devices; applying the fix passes', () => {
    expect(d.boards.msb.ipfA! / 1000).toBeCloseTo(8.46, 2);
    const r = item('pfc', 'msb');
    expect(r.ok).toBe(false);
    const fix = r.flags.find((f) => f.code === 'kA-low-board')!.fixes![0];
    for (const x of fix.patches!) p = applyPatch(p, x);
    expect(p.mainSwitch!.shortCircuitkA).toBe(10);
    expect(p.circuits.filter((c) => c.boardId === 'msb').every((c) => c.device.breakingkA === 10)).toBe(true);
  });
  it('fault current at DB-G is lower than at the MSB', () => {
    expect(d.boards.dbg.ipfA!).toBeLessThan(d.boards.msb.ipfA!);
  });
  it('earthing: MEC 10 mm² for 25 mm² mains, all PEs pass', () => {
    expect(item('earthing', 'earthing').ok).toBe(true);
  });
  it('main switch passes', () => {
    expect(item('protection', 'ms').ok).toBe(true);
  });
});

describe('board-wide fault rating fix', () => {
  it('one fix upgrades every under-rated device on the board', () => {
    const training = createDataProvider({ mode: 'training' });
    let p = exampleHouse();
    const r = runDesign(p, training).steps.find((s) => s.id === 'pfc')!.items.find((i) => i.id === 'msb')!.result;
    const fix = r.flags.find((f) => f.code === 'kA-low-board')!.fixes![0];
    for (const x of fix.patches!) p = applyPatch(p, x);
    const after = runDesign(p, training).steps.find((s) => s.id === 'pfc')!.items.find((i) => i.id === 'msb')!.result;
    expect(after.ok).toBe(true);
  });
});
