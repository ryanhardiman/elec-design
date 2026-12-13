import { describe, expect, it } from 'vitest';
import { runPv } from '../../src/engine/calcs/pv';
import type { AcPathItem } from '../../src/engine/calcs/pv';
import { runBattery } from '../../src/engine/calcs/battery';
import { runHotWater } from '../../src/engine/calcs/hotwater';
import { neutralCurrent, runPhaseBalance } from '../../src/engine/calcs/phase';
import { exampleHouse } from '../../src/engine/examples/exampleHouse';
import { runDesign } from '../../src/engine/pipeline';
import type { DesignResult } from '../../src/engine/pipeline';
import { applianceCurrent, applyPatch } from '../../src/engine/project';
import type { Load, Project } from '../../src/engine/project';
import { createDataProvider } from '../../src/data/resolve';
import { emptyCtx, trainingCtx } from '../helpers';

// Worked examples: docs/calculations-reference.md §2.15–2.18
const training = createDataProvider({ mode: 'training' });
const item = (d: DesignResult, step: string, id: string) => d.steps.find((s) => s.id === step)!.items.find((i) => i.id === id)!.result;

const pvBase = () => structuredClone(exampleHouse().pv!);
const acPath: AcPathItem[] = [
  { name: 'Inverter circuit', sizeMm2: 6, lengthM: 12, ratingTempC: 75 },
  { name: 'Consumer mains', sizeMm2: 25, lengthM: 4, ratingTempC: 90 },
];

describe('calc.pv', () => {
  it('cold V_oc 51.37 V; one string of 15 = 770.6 V fails, fix splits 8 + 7', () => {
    const pv = { ...pvBase(), mppts: [{ strings: 1, modulesPerString: 15 }] };
    const r = runPv(trainingCtx(), { pv, acPath });
    expect(r.outputs.vocModuleMaxV!).toBeCloseTo(51.37, 2);
    expect(r.outputs.stringVocMaxV!).toBeCloseTo(770.5, 1);
    expect(r.ok).toBe(false);
    const fix = r.flags.find((f) => f.code === 'pv-voc')!.fixes![0];
    expect(fix.label).toBe('Split into strings of 8 + 7 on separate MPPTs');
    expect(fix.patch!.changes['pv.mppts']).toEqual([
      { strings: 1, modulesPerString: 8 },
      { strings: 1, modulesPerString: 7 },
    ]);
  });

  it('8 + 7: 411.0 V, hot V_mp 250.3 V, ratio 1.32, DC VD 0.79 %, AC rise 0.86 %', () => {
    const r = runPv(trainingCtx(), { pv: pvBase(), acPath });
    expect(r.ok).toBe(true);
    expect(r.outputs.stringVocMaxV!).toBeCloseTo(411.0, 1);
    const hot = r.working.find((w) => w.label === 'MPPT 2 – string V_mp (hot)')!;
    expect(hot.substitution).toContain('250.3');
    expect(r.outputs.ratio!).toBeCloseTo(1.32, 2);
    expect(r.working.find((w) => w.label === 'MPPT 2 – DC voltage drop')!.value).toBeCloseTo(0.79, 2);
    expect(r.working.find((w) => w.label === 'MPPT 1 – design current')!.value).toBeCloseTo(14.38, 2);
    expect(r.outputs.risePct!).toBeCloseTo(0.86, 2);
  });

  it('export above the distributor limit fails with a set-limit fix', () => {
    const pv = { ...pvBase(), inverter: { ...pvBase().inverter, acKw: 6 } };
    const r = runPv(trainingCtx(), { pv, acPath });
    const f = r.flags.find((x) => x.code === 'pv-export')!;
    expect(f.fixes![0].patch!.changes['pv.exportLimitKw']).toBe(5);
  });

  it('is incomplete without data', () => {
    expect(runPv(emptyCtx(), { pv: pvBase(), acPath }).ok).toBeNull();
  });
});

describe('calc.battery', () => {
  it('10 kWh, 5 kW, 48 V min, η 0.96: I_dc 108.5 A; ×1.25 = 135.6 A; backup 6.3 h', () => {
    const r = runBattery(trainingCtx(), exampleHouse().battery!, false);
    expect(r.outputs.iDcMaxA).toBeCloseTo(108.5, 1);
    expect(r.working.find((w) => w.label === 'Required capacity')!.value).toBeCloseTo(135.6, 1);
    expect(r.outputs.backupH!).toBeCloseTo(6.3, 1);
    expect(r.ok).toBe(true);
  });

  it('AC-rated device fails', () => {
    const bat = exampleHouse().battery!;
    bat.dcDevice.dcRated = false;
    expect(runBattery(trainingCtx(), bat, false).flags.some((f) => f.code === 'bat-ac-device')).toBe(true);
  });
});

describe('calc.hot-water', () => {
  it('heat pump 1.0 kW → 4.35 A on 16 A passes', () => {
    const r = runHotWater(trainingCtx(), { label: 'HP', kind: 'hws_heatpump', powerW: 1000, circuitId: 'c', deviceA: 16, izA: 30 });
    expect(r.outputs.designA).toBeCloseTo(4.35, 2);
    expect(r.ok).toBe(true);
  });

  it('boost element running with the compressor raises I_B and the device fails', () => {
    const r = runHotWater(trainingCtx(), { label: 'HP', kind: 'hws_heatpump', powerW: 1000, boostW: 3600, boostSimultaneous: true, circuitId: 'c', deviceA: 16, izA: 30 });
    expect(r.outputs.designA).toBeCloseTo(20, 2);
    expect(r.ok).toBe(false);
    expect(r.flags.find((f) => f.code === 'hw-device')!.fixes![0].patch!.changes['device.ratingA']).toBe(20);
  });

  it('applianceCurrent includes the boost element', () => {
    const l: Load = { id: 'x', kind: 'hws_heatpump', description: '', quantity: 1, powerW: 1000, boostW: 3600, phase: 'L1' };
    expect(applianceCurrent(l)).toBeCloseTo(3600 / 230, 4);
  });
});

describe('calc.phase-balance', () => {
  // §2.18 table: three-phase house, EV 11 kW three phase.
  const loads: Load[] = [
    { id: 'light', kind: 'lighting', description: 'Lighting', quantity: 58, phase: 'L1' },
    { id: 's1', kind: 'socket10', description: 'GPO L1', quantity: 24, phase: 'L1' },
    { id: 's2', kind: 'socket10', description: 'GPO L2', quantity: 24, phase: 'L2' },
    { id: 's3', kind: 'socket10', description: 'GPO L3', quantity: 24, phase: 'L3' },
    { id: 'oven', kind: 'oven', description: 'Oven', quantity: 1, powerW: 3600, phase: 'L1' },
    { id: 'cook', kind: 'cooktop', description: 'Cooktop', quantity: 1, powerW: 7400, phase: 'L1' },
    { id: 'dac', kind: 'ac', description: 'Ducted AC', quantity: 1, powerW: 5000, phase: 'L2' },
    { id: 'sac', kind: 'ac', description: 'Split AC', quantity: 1, powerW: 1500, phase: 'L3' },
    { id: 'hws', kind: 'hws_heatpump', description: 'HWS', quantity: 1, powerW: 1000, phase: 'L2' },
    { id: 'o15', kind: 'socket15', description: '15 A outlet', quantity: 1, phase: 'L3' },
    { id: 'ev', kind: 'ev', description: 'EV 11 kW', quantity: 1, powerW: 11000, phase: '3P' },
  ];
  const groups = loads.map((l) => ({ label: l.description, loadIds: [l.id] }));

  it('55.79 / 48.53 / 40.27 A, imbalance 15.8 % (fails ‡ITV 10 %)', () => {
    const r = runPhaseBalance(trainingCtx(), { loads, groups });
    expect(r.outputs.perPhaseA!.L1).toBeCloseTo(55.79, 2);
    expect(r.outputs.perPhaseA!.L2).toBeCloseTo(48.53, 2);
    expect(r.outputs.perPhaseA!.L3).toBeCloseTo(40.27, 2);
    expect(r.outputs.imbalancePct!).toBeCloseTo(15.8, 1);
    expect(r.ok).toBe(false);
  });

  it('moving lighting to L3 gives 7.5 % and neutral 6.53 A', () => {
    const r = runPhaseBalance(trainingCtx(), { loads, groups });
    const fix = r.flags.find((f) => f.code === 'phase-imbalance')!.fixes!.find((f) => f.label.startsWith('Move Lighting'))!;
    expect(fix.label).toContain('imbalance 7.5 %');
    expect(fix.label).toContain('neutral 6.53 A');
    expect(neutralCurrent(51.79, 48.53, 44.27)).toBeCloseTo(6.53, 2);
  });
});

describe('pipeline stage 4', () => {
  it('example house: PV, battery and hot water pass; phase step empty on single phase', () => {
    const d = runDesign(exampleHouse(), training);
    expect(item(d, 'pv', 'pv').ok).toBe(true);
    expect((item(d, 'pv', 'pv').outputs as { risePct: number }).risePct).toBeCloseTo(0.86, 2);
    expect(item(d, 'pv', 'battery').ok).toBe(true);
    expect(d.steps.find((s) => s.id === 'pv')!.items.filter((i) => i.id.startsWith('hw-'))).toHaveLength(1);
    expect(d.steps.find((s) => s.id === 'phase')!.items).toHaveLength(0);
  });

  it('three-phase: phase fix moves a circuit and its loads', () => {
    let p: Project = exampleHouse();
    p.supply.phases = 3;
    let d = runDesign(p, training);
    const r = item(d, 'phase', 'phase');
    expect(r.ok).toBe(false); // everything on L1
    const fix = r.flags.find((f) => f.code === 'phase-imbalance')!.fixes![0];
    p = fix.patches!.reduce(applyPatch, p);
    d = runDesign(p, training);
    const before = (r.outputs as { imbalancePct: number }).imbalancePct;
    expect((item(d, 'phase', 'phase').outputs as { imbalancePct: number }).imbalancePct).toBeLessThan(before);
  });
});
