import { describe, expect, it } from 'vitest';
import { runCcc, smallestSize } from '../../src/engine/calcs/ccc';
import type { CccInput } from '../../src/engine/calcs/ccc';
import { trainingCtx } from '../helpers';

// Worked example: docs/calculations-reference.md §2.5 (calc.ccc)
const gpo: CccInput = {
  cableTypeId: 'TPS_V90',
  sizeMm2: 2.5,
  method: 'unenclosed_touching',
  ambientC: 50,
  grouping: { arrangement: 'bunched', circuits: 3 },
  insulation: 'partial',
};

describe('calc.ccc – derated capacity', () => {
  it('2.5 mm² through batts: 15.21 A, fails 20 A', () => {
    const r = runCcc(trainingCtx(), gpo, 20);
    expect(r.outputs.kTheta).toBeCloseTo(0.845, 3);
    expect(r.outputs.izA).toBeCloseTo(15.21, 2);
    expect(r.ok).toBe(false);
  });
  it('rerouted clear of batts: 20.28 A, passes', () => {
    const r = runCcc(trainingCtx(), { ...gpo, insulation: 'none' }, 20);
    expect(r.outputs.izA).toBeCloseTo(20.28, 2);
    expect(r.ok).toBe(true);
  });
  it('upsized to 4 mm² in batts: 20.28 A', () => {
    const r = runCcc(trainingCtx(), { ...gpo, sizeMm2: 4 }, 20);
    expect(r.outputs.izA).toBeCloseTo(20.28, 2);
  });
  it('smallestSize finds 4 mm² for 20 A in batts', () => {
    expect(smallestSize(trainingCtx(), gpo, 20)?.sizeMm2).toBe(4);
  });
  it('submain 10 mm² MC X-90 enclosed, 3 grouped: 45.6 A', () => {
    const r = runCcc(trainingCtx(), { cableTypeId: 'MC_X90', sizeMm2: 10, method: 'enclosed_air', ambientC: 40, grouping: { arrangement: 'bunched', circuits: 3 }, insulation: 'none' }, 40);
    expect(r.outputs.izA).toBeCloseTo(45.6, 2);
    expect(r.ok).toBe(true);
  });
  it('ambient between columns uses the next higher column', () => {
    const a = runCcc(trainingCtx(), { ...gpo, ambientC: 46, insulation: 'none', grouping: { arrangement: 'bunched', circuits: 1 } });
    expect(a.outputs.kTheta).toBeCloseTo(Math.sqrt((75 - 50) / 35), 3);
  });
  it('property: derating never increases capacity', () => {
    const base = runCcc(trainingCtx(), { ...gpo, ambientC: 40, insulation: 'none', grouping: { arrangement: 'bunched', circuits: 1 } }).outputs.izA!;
    for (const n of [2, 3, 6, 12]) {
      const r = runCcc(trainingCtx(), { ...gpo, ambientC: 40, insulation: 'none', grouping: { arrangement: 'bunched', circuits: n } });
      expect(r.outputs.izA!).toBeLessThanOrEqual(base);
    }
  });
});
