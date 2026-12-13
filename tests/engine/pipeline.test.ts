import { describe, expect, it } from 'vitest';
import { createDataProvider } from '../../src/data/resolve';
import { exampleHouse } from '../../src/engine/examples/exampleHouse';
import { runDesign } from '../../src/engine/pipeline';
import { applyPatch } from '../../src/engine/project';

// Full worked design: docs/calculations-reference.md §4
const training = createDataProvider({ mode: 'training' });

function item(d: ReturnType<typeof runDesign>, step: string, id: string) {
  return d.steps.find((s) => s.id === step)!.items.find((i) => i.id === id)!.result;
}

describe('design pipeline – example house', () => {
  it('unmanaged EV: MD fails and consumer mains capacity fails', () => {
    const d = runDesign(exampleHouse(), training);
    expect(d.summary.maxDemandA).toBeCloseTo(112.96, 2);
    expect(item(d, 'md', 'md').ok).toBe(false);
    expect(item(d, 'mains', 'cm').ok).toBe(false);
    expect(d.summary.trainingData).toBe(true);
  });

  it('applying the DLM fix then flows through to mains, cables and voltage drop', () => {
    let p = exampleHouse();
    const d0 = runDesign(p, training);
    const fix = item(d0, 'md', 'md').flags.find((f) => f.code === 'md-exceeds-single-phase')!.fixes![0];
    p = applyPatch(p, fix.patch!);
    const d = runDesign(p, training);
    expect(d.summary.maxDemandA).toBeCloseTo(96.96, 2);
    expect(item(d, 'mains', 'cm').ok).toBe(true);
    expect(item(d, 'mains', 'sm1').ok).toBe(true);

    // Step 4: kitchen GPO through batts fails with a reroute fix
    const c4 = item(d, 'cables', 'c4');
    expect(c4.ok).toBe(false);
    const reroute = c4.flags[0].fixes!.find((f) => f.label.startsWith('Reroute'))!;
    expect(reroute.patch!.changes).toEqual({ 'route.insulation': 'none' });

    // Step 5 running totals
    expect(d.circuits.c4.vdV).toBeCloseTo(8.39, 2);
    expect(d.circuits.c4.runningPct).toBeCloseTo(3.94, 2);
    expect(d.circuits.c11.runningPct).toBeCloseTo(1.66, 2);
    expect(d.circuits.c12.runningPct).toBeCloseTo(1.78, 2);
    expect(d.circuits.g1.runningPct).toBeCloseTo(2.18, 2);
    // GPO exceeds its 2.5 % share: warning, not failure
    const vd4 = item(d, 'vd', 'c4');
    expect(vd4.ok).toBe(true);
    expect(vd4.flags.some((f) => f.code === 'vd-share' && f.severity === 'warn')).toBe(true);

    p = applyPatch(p, reroute.patch!);
    expect(item(runDesign(p, training), 'cables', 'c4').ok).toBe(true);
  });

  it('with no data entered every step is incomplete, nothing crashes', () => {
    const d = runDesign(exampleHouse(), createDataProvider({ mode: 'licensed' }));
    // The hot-water circuit check uses no Standards tables, so it can still complete.
    const results = d.steps.flatMap((s) => s.items.map((i) => i.result)).filter((r) => r.calcId !== 'calc.hot-water');
    expect(results.length).toBeGreaterThan(0);
    expect(results.every((r) => r.ok === null)).toBe(true);
  });
});
