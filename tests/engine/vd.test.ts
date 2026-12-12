import { describe, expect, it } from 'vitest';
import { maxLength, runVd } from '../../src/engine/calcs/vd';
import type { VdInput } from '../../src/engine/calcs/vd';
import { runEv } from '../../src/engine/calcs/ev';
import { emptyCtx, trainingCtx } from '../helpers';

// Worked example: docs/calculations-reference.md §2.6 (calc.vd)
const cases: [string, VdInput, number][] = [
  ['consumer mains 25 mm² X-90, 96.96 A, 4 m', { cableTypeId: '1C_X90', sizeMm2: 25, currentA: 96.96, lengthM: 4, phases: 1, method: 'table' }, 0.68],
  ['GPO 2.5 mm² TPS, 20 A, 25 m end-loaded', { cableTypeId: 'TPS_V90', sizeMm2: 2.5, currentA: 20, lengthM: 25, phases: 1, method: 'table', loadModel: 'end' }, 8.39],
  ['GPO distributed (I at L/2)', { cableTypeId: 'TPS_V90', sizeMm2: 2.5, currentA: 20, lengthM: 25, phases: 1, method: 'table', loadModel: 'distributed' }, 4.19],
  ['cooktop 6 mm² TPS, 32 A, 14 m', { cableTypeId: 'TPS_V90', sizeMm2: 6, currentA: 32, lengthM: 14, phases: 1, method: 'table' }, 3.13],
  ['submain 10 mm² X-90, 40 A, 18 m', { cableTypeId: 'MC_X90', sizeMm2: 10, currentA: 40, lengthM: 18, phases: 1, method: 'table' }, 3.17],
  ['EV 6 mm² X-90, 32 A, 5 m', { cableTypeId: 'MC_X90', sizeMm2: 6, currentA: 32, lengthM: 5, phases: 1, method: 'table' }, 1.17],
  ['GPO upsized 4 mm²', { cableTypeId: 'TPS_V90', sizeMm2: 4, currentA: 20, lengthM: 25, phases: 1, method: 'table' }, 5.24],
];

describe('calc.vd – voltage drop', () => {
  for (const [name, input, expected] of cases) {
    it(`table method: ${name} = ${expected} V`, () => {
      expect(runVd(trainingCtx(), input).outputs.vdV).toBeCloseTo(expected, 2);
    });
    it(`formula method equals table method when V_c = 2R: ${name}`, () => {
      const t = runVd(trainingCtx(), input).outputs.vdV!;
      const f = runVd(trainingCtx(), { ...input, method: 'formula' }).outputs.vdV!;
      expect(f).toBeCloseTo(t, 2);
    });
  }

  it('L_max for 2.5 % (5.75 V), 2.5 mm², 20 A end-loaded = 17.1 m', () => {
    expect(maxLength(16.773, 20, 5.75)).toBeCloseTo(17.1, 1);
    expect(maxLength(16.773, 20, 5.75, true)).toBeCloseTo(34.3, 1);
  });

  it('formula method falls back to derived copper resistance when the R table is empty', () => {
    const r = runVd(emptyCtx(), { cableTypeId: 'TPS_V90', sizeMm2: 2.5, currentA: 20, lengthM: 25, phases: 1, method: 'formula' });
    expect(r.outputs.vdV).toBeCloseTo(8.39, 2);
    expect(r.outputs.usedDerivedResistance).toBe(true);
    expect(r.flags.some((f) => f.code === 'derived-resistance')).toBe(true);
  });

  it('table method with no data is incomplete', () => {
    expect(runVd(emptyCtx(), cases[0][1]).ok).toBeNull();
  });

  it('property: voltage drop increases with length', () => {
    const a = runVd(trainingCtx(), { ...cases[1][1], lengthM: 10 }).outputs.vdV!;
    const b = runVd(trainingCtx(), { ...cases[1][1], lengthM: 20 }).outputs.vdV!;
    expect(b).toBeGreaterThan(a);
  });
});

describe('calc.ev', () => {
  it('7.4 kW single phase = 32.17 A; MD 80.96 + 16 managed = 96.96 A', () => {
    const r = runEv(trainingCtx(), { powerW: 7400, phases: 1, mdWithoutEvA: 80.96, managedAllowanceA: 16 });
    expect(r.outputs.currentA).toBeCloseTo(32.17, 2);
    expect(r.outputs.mdWithEvA).toBeCloseTo(96.96, 2);
  });
  it('11 kW three phase = 15.88 A per phase', () => {
    expect(runEv(trainingCtx(), { powerW: 11000, phases: 3 }).outputs.currentA).toBeCloseTo(15.88, 2);
  });
});
