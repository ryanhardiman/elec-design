import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createDataProvider } from '../../src/data/resolve';
import { exampleHouse } from '../../src/engine/examples/exampleHouse';
import { runDesign } from '../../src/engine/pipeline';
import { buildReport, stepStatus, tablesUsed } from '../../src/report/pdf';

const data = createDataProvider({ mode: 'training' });
const details = { userName: 'Test Designer', company: 'Test Electrical', licenceNo: 'A12345', recNo: '99999' };
const font = (f: string) => readFileSync(`node_modules/dejavu-fonts-ttf/ttf/${f}`).toString('base64');

describe('PDF report', () => {
  const p = exampleHouse();
  const d = runDesign(p, data);

  it('lists the tables used with edition and status', () => {
    const t = tablesUsed(d, data);
    expect(t.some((x) => x.key === 'AS3000.TC1' && x.status === 'training')).toBe(true);
    expect(t.some((x) => x.key === 'MFR.CONDUIT_ID')).toBe(true);
  });

  it('step status labels', () => {
    expect(stepStatus(d.steps.find((s) => s.id === 'phase')!).label).toBe('Nothing to check'); // single-phase supply
    expect(stepStatus({ ...d.steps[0], available: false }).label).toBe('Not in this version');
    expect(stepStatus(d.steps.find((s) => s.id === 'pfc')!).label).toBe('FAIL');
  });

  it('builds with the embedded font, including full working', () => {
    const doc = buildReport(p, d, data, details, { working: true, generatedAt: new Date('2026-12-13') }, { regular: font('DejaVuSansCondensed.ttf'), bold: font('DejaVuSansCondensed-Bold.ttf') });
    expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(5);
    const out = doc.output();
    expect(out.startsWith('%PDF')).toBe(true);
  });

  it('includes completion test results when recorded', () => {
    const p2 = exampleHouse();
    p2.tests = { date: '2026-12-01', tester: 'T', zExtMeasOhm: 0.3, mecOhm: 0.1, circuits: { c4: { rpheOhm: 0.36, irMOhm: 200, rcdTripMs: 22, polarityOk: true, connectionsOk: true } } };
    const withTests = buildReport(p2, runDesign(p2, data), data, details, { working: false, generatedAt: new Date('2026-12-13') }).output().length;
    const without = buildReport(p, d, data, details, { working: false, generatedAt: new Date('2026-12-13') }).output().length;
    expect(withTests).toBeGreaterThan(without);
  });

  it('builds without fonts (Helvetica fallback)', () => {
    const doc = buildReport(p, d, data, { ...details, company: '' }, { working: false });
    expect(doc.output().startsWith('%PDF')).toBe(true);
  });
});
