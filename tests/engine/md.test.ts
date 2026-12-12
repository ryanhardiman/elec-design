import { describe, expect, it } from 'vitest';
import { runCooking, runMaxDemand } from '../../src/engine/calcs/md';
import type { MdOutput } from '../../src/engine/calcs/md';
import { exampleHouse } from '../../src/engine/examples/exampleHouse';
import { emptyCtx, trainingCtx } from '../helpers';

// Worked example: docs/calculations-reference.md §2.1 (calc.md) and §2.2 (calc.cooking)

describe('calc.md – maximum demand', () => {
  it('example house unmanaged EV: 112.96 A, fails the 100 A single-phase limit', () => {
    const p = exampleHouse();
    const r = runMaxDemand(trainingCtx(), { loads: p.loads, supplyPhases: 1 });
    const out = r.outputs as MdOutput;
    const g = Object.fromEntries(out.phases[0].groups.map((x) => [x.group, x.allowanceA]));
    expect(g.lighting).toBeCloseTo(4, 2);
    expect(g.socket10).toBeCloseTo(20, 2);
    expect(g.socket15_20).toBeCloseTo(7.5, 2);
    expect(g.cooking_separate).toBeCloseTo(23.91, 2);
    expect(g.heating_ac).toBeCloseTo(21.2, 2);
    expect(g.storage_water).toBeCloseTo(4.35, 2);
    expect(g.ev).toBeCloseTo(32, 2);
    expect(out.maxDemandA).toBeCloseTo(112.96, 2);
    expect(r.ok).toBe(false);
    const flag = r.flags.find((f) => f.code === 'md-exceeds-single-phase');
    expect(flag?.fixes?.[0].patch?.changes).toEqual({ dlmAllowanceA: 16 });
  });

  it('with EV DLM allowance 16 A: 96.96 A, passes', () => {
    const p = exampleHouse();
    p.loads.find((l) => l.kind === 'ev')!.dlmAllowanceA = 16;
    const r = runMaxDemand(trainingCtx(), { loads: p.loads, supplyPhases: 1 });
    expect((r.outputs as MdOutput).maxDemandA).toBeCloseTo(96.96, 2);
    expect(r.ok).toBe(true);
  });

  it('pool and spa example: 23.15 A at 75 %', () => {
    const r = runMaxDemand(trainingCtx(), {
      supplyPhases: 1,
      checkSupplyLimit: false,
      loads: [
        { id: 'a', kind: 'pool', description: 'Pool pump', quantity: 1, powerW: 1100, phase: 'L1' },
        { id: 'b', kind: 'pool', description: 'Pool heater', quantity: 1, powerW: 3000, phase: 'L1' },
        { id: 'c', kind: 'spa', description: 'Spa heater', quantity: 1, powerW: 3000, phase: 'L1' },
      ],
    });
    expect((r.outputs as MdOutput).maxDemandA).toBeCloseTo(23.15, 2);
  });

  it('points rule boundaries: exactly 20 points is the first allowance only', () => {
    const r = runMaxDemand(trainingCtx(), {
      supplyPhases: 1,
      checkSupplyLimit: false,
      loads: [{ id: 'a', kind: 'lighting', description: '', quantity: 20, phase: 'L1' }],
    });
    expect((r.outputs as MdOutput).maxDemandA).toBe(2);
  });

  it('returns incomplete (ok = null) and a missing-data flag when Table C1 is not entered', () => {
    const r = runMaxDemand(emptyCtx(), { loads: exampleHouse().loads, supplyPhases: 1 });
    expect(r.ok).toBeNull();
    expect(r.flags[0].code).toBe('missing-data');
  });

  it('records every table lookup with its status', () => {
    const r = runMaxDemand(trainingCtx(), { loads: exampleHouse().loads, supplyPhases: 1 });
    expect(r.lookups.length).toBeGreaterThan(0);
    expect(r.lookups.every((l) => l.status === 'training')).toBe(true);
  });
});

describe('calc.cooking', () => {
  it('separate oven 3.6 kW + cooktop 7.4 kW: 47.83 A connected, 23.91 A allowance', () => {
    const r = runCooking(trainingCtx(), [
      { kind: 'oven', powerW: 3600, quantity: 1 },
      { kind: 'cooktop', powerW: 7400, quantity: 1 },
    ]);
    expect(r.outputs.iConnA).toBeCloseTo(47.83, 2);
    expect(r.outputs.allowanceA).toBeCloseTo(23.91, 2);
    expect(r.outputs.rowUsed).toBe('cooking_separate');
  });

  it('13 kW range: 28.26 A', () => {
    const r = runCooking(trainingCtx(), [{ kind: 'range', powerW: 13000, quantity: 1 }]);
    expect(r.outputs.allowanceA).toBeCloseTo(28.26, 2);
  });

  it('small appliance takes the fixed minimum', () => {
    const r = runCooking(trainingCtx(), [{ kind: 'oven', powerW: 2400, quantity: 1 }]);
    expect(r.outputs.allowanceA).toBe(15);
  });
});
