import { describe, expect, it } from 'vitest';
import { runRcd } from '../../src/engine/calcs/rcd';
import type { RcdCircuit } from '../../src/engine/calcs/rcd';
import { runConduit } from '../../src/engine/calcs/conduit';
import { runNccLighting } from '../../src/engine/calcs/ncc';
import { exampleHouse } from '../../src/engine/examples/exampleHouse';
import { runDesign } from '../../src/engine/pipeline';
import type { DesignResult } from '../../src/engine/pipeline';
import { applyPatch } from '../../src/engine/project';
import type { Project } from '../../src/engine/project';
import { createDataProvider } from '../../src/data/resolve';
import { emptyCtx, trainingCtx } from '../helpers';

// Worked examples: docs/calculations-reference.md §2.11–2.13
const training = createDataProvider({ mode: 'training' });
const item = (d: DesignResult, step: string, id: string) => d.steps.find((s) => s.id === step)!.items.find((i) => i.id === id)!.result;
const applyAll = (p: Project, d: DesignResult, step: string, id: string, code: string) => {
  const fix = item(d, step, id).flags.find((f) => f.code === code)!.fixes![0];
  return (fix.patches ?? [fix.patch!]).reduce(applyPatch, p);
};

const mcb = (id: string, cat: RcdCircuit['category'], rcdId?: string): RcdCircuit => ({ id, label: id, boardId: 'msb', category: cat, deviceType: 'MCB', rcdId });
const rcd = (id: string) => ({ id, name: id.toUpperCase(), boardId: 'msb', ratingA: 40, idnmA: 30, type: 'A' as const, demandA: null });

describe('calc.rcd', () => {
  it('RCBO on every circuit passes', () => {
    const r = runRcd(trainingCtx(), { circuits: [{ ...mcb('L1', 'lighting'), deviceType: 'RCBO', idnmA: 30 }, { ...mcb('L2', 'lighting'), deviceType: 'RCBO', idnmA: 30 }], rcds: [] });
    expect(r.ok).toBe(true);
    expect(r.outputs.protection.L1).toBe('RCBO 30 mA');
  });

  it('unprotected circuit fails with an RCBO fix', () => {
    const r = runRcd(trainingCtx(), { circuits: [mcb('P1', 'socket')], rcds: [] });
    expect(r.ok).toBe(false);
    const f = r.flags.find((x) => x.code === 'rcd-unprotected')!;
    expect(f.fixes![0].patch!.changes['device.type']).toBe('RCBO');
  });

  it('more than n_max (‡ITV 3) circuits on one RCD fails', () => {
    const r = runRcd(trainingCtx(), { circuits: ['a', 'b', 'c', 'd'].map((x) => mcb(x, 'socket', 'rcd1')), rcds: [rcd('rcd1')] });
    expect(r.ok).toBe(false);
    expect(r.flags.find((f) => f.code === 'rcd-too-many')!.fixes![0].patches).toHaveLength(4);
  });

  it('all lighting on one RCD fails; a second RCD with room is offered', () => {
    const r = runRcd(trainingCtx(), { circuits: [mcb('L1', 'lighting', 'rcd1'), mcb('L2', 'lighting', 'rcd1')], rcds: [rcd('rcd1'), rcd('rcd2')] });
    expect(r.ok).toBe(false);
    const f = r.flags.find((x) => x.code === 'rcd-lighting')!;
    expect(f.fixes!.map((x) => x.label)).toContain('Move L2 to RCD2');
  });

  it('lighting spread over two RCDs passes; minimum shared RCDs = ceil(N/3)', () => {
    const r = runRcd(trainingCtx(), {
      circuits: [mcb('L1', 'lighting', 'rcd1'), mcb('L2', 'lighting', 'rcd2'), mcb('P1', 'socket', 'rcd1'), mcb('P2', 'socket', 'rcd2')],
      rcds: [rcd('rcd1'), rcd('rcd2')],
    });
    expect(r.ok).toBe(true);
    expect(r.working.find((w) => w.label === 'Shared RCDs needed (minimum)')!.value).toBe(2);
  });

  it('type AC RCD on an EV circuit warns', () => {
    const r = runRcd(trainingCtx(), { circuits: [{ ...mcb('EV', 'ev'), deviceType: 'RCBO', idnmA: 30, rcdType: 'AC' }], rcds: [] });
    expect(r.flags.some((f) => f.code === 'ev-rcd-type')).toBe(true);
  });

  it('is incomplete without data', () => {
    expect(runRcd(emptyCtx(), { circuits: [mcb('P1', 'socket')], rcds: [] }).ok).toBeNull();
  });
});

describe('calc.conduit', () => {
  it('consumer mains 2 × 25 mm² (‡ITV OD 11.0) in 32 mm (‡ITV ID 28.0): 30.9 % ≤ 40 %', () => {
    const r = runConduit(trainingCtx(), { name: 'CM', typeId: 'rigid_md', nominalMm: 32, cables: [{ label: 'CM', cableTypeId: '1C_X90', sizeMm2: 25, count: 2 }], extras: [] });
    expect(r.ok).toBe(true);
    expect(r.outputs.fillPct!).toBeCloseTo(30.9, 1);
    expect(r.outputs.maxPct).toBe(40);
  });

  it('overfull conduit fails and offers the next size that fits', () => {
    const r = runConduit(trainingCtx(), {
      name: 'C',
      typeId: 'rigid_md',
      nominalMm: 20,
      conduitId: 'cd',
      cables: [{ label: 'TPS', cableTypeId: 'TPS_V90', sizeMm2: 2.5, count: 4 }],
      extras: [],
    });
    expect(r.ok).toBe(false);
    const fix = r.flags.find((f) => f.code === 'conduit-fill')!.fixes![0];
    expect(fix.patch!.changes.nominalMm).toBeGreaterThan(20);
  });
});

describe('calc.ncc-lighting', () => {
  it('example house: 1.87 / 1.60 / 1.00 W/m²', () => {
    const r = runNccLighting(trainingCtx(), exampleHouse().lighting!);
    expect(r.ok).toBe(true);
    expect(r.outputs.byZone.interior.lpd!).toBeCloseTo(1.87, 2);
    expect(r.outputs.byZone.outdoor.lpd!).toBeCloseTo(1.6, 2);
    expect(r.outputs.byZone.class10a.lpd!).toBeCloseTo(1.0, 2);
  });

  it('over the allowance fails; a control factor reduces the power', () => {
    const zones = [{ id: 'z', name: 'Garage', kind: 'class10a' as const, areaM2: 10 }];
    const over = runNccLighting(trainingCtx(), { zones, luminaires: [{ id: 'a', zoneId: 'z', description: 'Batten', qty: 2, watts: 20 }] });
    expect(over.ok).toBe(false); // 4.0 > ‡ITV 3
    const ctl = runNccLighting(trainingCtx(), { zones, luminaires: [{ id: 'a', zoneId: 'z', description: 'Batten', qty: 2, watts: 18, control: 'motion' }] });
    expect(ctl.outputs.byZone.class10a.watts).toBeCloseTo(28.8, 3); // 36 × ‡ITV 0.8
    expect(ctl.ok).toBe(true);
  });

  it('no schedule → incomplete', () => {
    expect(runNccLighting(trainingCtx(), { zones: [], luminaires: [] }).ok).toBeNull();
  });
});

describe('pipeline stage 3', () => {
  it('example house: RCBOs pass, mains conduit 30.9 %, NCC passes', () => {
    const d = runDesign(exampleHouse(), training);
    expect(item(d, 'rcd', 'rcd').ok).toBe(true);
    expect(d.circuits.c1.rcd).toBe('RCBO 30 mA');
    expect((item(d, 'conduit', 'cd1').outputs as { fillPct: number }).fillPct).toBeCloseTo(30.9, 1);
    expect(item(d, 'ncc', 'ncc').ok).toBe(true);
  });

  it('shared RCD over-loaded → board fix changes them to RCBOs', () => {
    let p = exampleHouse();
    p.rcds = [{ id: 'r1', boardId: 'msb', name: 'RCD1', ratingA: 63, idnmA: 30, type: 'A' }];
    for (const id of ['c1', 'c2', 'c3', 'c4']) {
      const c = p.circuits.find((x) => x.id === id)!;
      c.device.type = 'MCB';
      c.rcdId = 'r1';
    }
    let d = runDesign(p, training);
    const r = item(d, 'rcd', 'rcd');
    expect(r.ok).toBe(false);
    expect(r.flags.some((f) => f.code === 'rcd-lighting')).toBe(true);
    p = applyAll(p, d, 'rcd', 'rcd', 'rcd-too-many');
    d = runDesign(p, training);
    expect(item(d, 'rcd', 'rcd').ok).toBe(true);
  });

  it('conduit with several circuits warns about grouping and fixes it', () => {
    let p = exampleHouse();
    p.conduits = [{ id: 'cd2', name: 'Kitchen run', typeId: 'rigid_md', nominalMm: 25, contents: [{ kind: 'circuit', id: 'c10' }, { kind: 'circuit', id: 'c11' }], extras: [] }];
    let d = runDesign(p, training);
    const r = item(d, 'conduit', 'cd2');
    expect(r.flags.filter((f) => f.code === 'conduit-grouping')).toHaveLength(2);
    p = applyAll(p, d, 'conduit', 'cd2', 'conduit-grouping');
    expect(p.circuits.find((c) => c.id === 'c10')!.route.grouping.circuits).toBe(2);
  });
});
