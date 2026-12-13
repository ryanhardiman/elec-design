import { describe, expect, it } from 'vitest';
import { runVerifyCircuit, runVerifyInstallation } from '../../src/engine/calcs/verification';
import { exampleHouse } from '../../src/engine/examples/exampleHouse';
import { runDesign } from '../../src/engine/pipeline';
import { diffSnapshot, takeSnapshot } from '../../src/engine/recheck';
import { runVerification } from '../../src/engine/verify';
import { createDataProvider } from '../../src/data/resolve';
import { TRAINING_PACK } from '../../src/data/training/trainingPack';
import type { TableData } from '../../src/data/types';
import { emptyCtx, trainingCtx } from '../helpers';

// Worked example: docs/calculations-reference.md §2.19
const gpo = {
  label: 'GPO',
  phaseMm2: 2.5,
  earthMm2: 2.5,
  lengthM: 25,
  operatingTempC: 75,
  zsMaxOhm: 1.15,
  rcdProtected: true,
  testTempC: 20,
  zExtMeasOhm: 0.3,
};

describe('calc.verification', () => {
  it('R_phe calc 0.345 Ω; measured 0.36 within ±10 %; Z_s,op 0.738 Ω ≤ 1.15; IR and RCD pass', () => {
    const r = runVerifyCircuit(trainingCtx(), { ...gpo, test: { rpheOhm: 0.36, irMOhm: 200, rcdTripMs: 22, polarityOk: true, connectionsOk: true } });
    expect(r.outputs.rpheCalcOhm).toBeCloseTo(0.345, 3);
    expect(r.outputs.zsOpOhm!).toBeCloseTo(0.738, 3);
    expect(r.ok).toBe(true);
  });

  it('slow RCD and low IR fail', () => {
    const r = runVerifyCircuit(trainingCtx(), { ...gpo, test: { rpheOhm: 0.36, irMOhm: 0.5, rcdTripMs: 400, polarityOk: true, connectionsOk: true } });
    expect(r.ok).toBe(false);
    expect(r.flags.map((f) => f.code)).toEqual(expect.arrayContaining(['test-ir', 'test-rcd']));
  });

  it('partly recorded tests are incomplete; nothing recorded is incomplete', () => {
    expect(runVerifyCircuit(trainingCtx(), { ...gpo, test: { irMOhm: 200 } }).ok).toBeNull();
    expect(runVerifyCircuit(trainingCtx(), { ...gpo, test: {} }).ok).toBeNull();
  });

  it('installation: MEC continuity', () => {
    expect(runVerifyInstallation(trainingCtx(), { mecOhm: 0.1 }).ok).toBe(true);
    expect(runVerifyInstallation(trainingCtx(), { mecOhm: 2 }).ok).toBe(false);
    expect(runVerifyInstallation(emptyCtx(), { mecOhm: 0.1 }).ok).toBeNull();
  });

  it('project runner uses the design Z_s,max', () => {
    const p = exampleHouse();
    p.tests = { zExtMeasOhm: 0.3, circuits: { c4: { rpheOhm: 0.36, irMOhm: 200, rcdTripMs: 22, polarityOk: true, connectionsOk: true } } };
    const data = createDataProvider({ mode: 'training' });
    const items = runVerification(p, runDesign(p, data), data);
    expect(items.find((i) => i.id === 'c4')!.result.ok).toBe(true);
    expect(items.find((i) => i.id === 'c1')!.result.ok).toBeNull();
  });
});

describe('re-check after data changes', () => {
  const asUser = (t: TableData): TableData => ({ ...structuredClone(t), origin: 'user', status: 'entered', edition: '2018 A2' });
  const base = TRAINING_PACK.map(asUser);

  it('no change → no diff', () => {
    const p = exampleHouse();
    p.dataMode = 'licensed';
    const data = createDataProvider({ mode: 'licensed', userTables: base });
    const snap = takeSnapshot(p, runDesign(p, data), data);
    expect(diffSnapshot(snap, p, runDesign(p, data), data).changed).toBe(false);
  });

  it('new edition with a changed value is listed, with the results it changes', () => {
    const p = exampleHouse();
    p.dataMode = 'licensed';
    const d1 = createDataProvider({ mode: 'licensed', userTables: base });
    const snap = takeSnapshot(p, runDesign(p, d1), d1);
    const changed = base.map((t) =>
      t.key === 'AS3000.RULES' ? { ...t, edition: '2025', rows: t.rows.map((r) => (r.rule === 'vd_limit_pct' ? { ...r, value: 3.5 } : r)) } : t,
    );
    const d2 = createDataProvider({ mode: 'licensed', userTables: changed });
    const diff = diffSnapshot(snap, p, runDesign(p, d2), d2);
    expect(diff.changed).toBe(true);
    expect(diff.tables).toEqual([expect.objectContaining({ key: 'AS3000.RULES', change: 'edition' })]);
    // c4 kitchen GPOs ran at 3.99 % – now over 3.5 %
    expect(diff.results.some((r) => r.key === 'vd/c4' && r.before === true && r.after === false)).toBe(true);
  });

  it('entering a table that was empty is listed', () => {
    const p = exampleHouse();
    p.dataMode = 'licensed';
    const without = base.filter((t) => t.key !== 'AS3000.TB1' && t.key !== 'NCC.LIGHTING');
    const d1 = createDataProvider({ mode: 'licensed', userTables: without });
    const snap = takeSnapshot(p, runDesign(p, d1), d1);
    const d2 = createDataProvider({ mode: 'licensed', userTables: base });
    const diff = diffSnapshot(snap, p, runDesign(p, d2), d2);
    expect(diff.tables.find((t) => t.key === 'NCC.LIGHTING')!.change).toBe('entered');
    expect(diff.results.find((r) => r.key === 'ncc/ncc')!.after).toBe(true);
  });
});
