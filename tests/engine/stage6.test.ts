import { describe, expect, it } from 'vitest';
import { JURISDICTIONS, distributorName, jurisdiction } from '../../src/data/jurisdictions';
import { STANDARDS, TABLE_DEFS } from '../../src/data/tables';
import { createDataProvider } from '../../src/data/resolve';
import { TRAINING_PACK } from '../../src/data/training/trainingPack';
import { exampleHouse } from '../../src/engine/examples/exampleHouse';
import { runDesign } from '../../src/engine/pipeline';
import type { Project } from '../../src/engine/project';
import { reportDisclaimer } from '../../src/report/pdf';

const nswHouse = (): Project => {
  const p = exampleHouse();
  return { ...p, site: { ...p.site, state: 'NSW' }, distributorId: 'ausgrid' };
};

const allRefs = (p: Project, mode: 'training' | 'licensed', userTables = TRAINING_PACK) => {
  const d = runDesign(p, createDataProvider({ mode, userTables }));
  return { d, refs: d.steps.flatMap((s) => s.items.flatMap((i) => i.result.references.map((r) => `${r.standard} ${r.ref}`))) };
};

describe('jurisdictions', () => {
  it('every state has its rules table and one table per distributor', () => {
    for (const j of JURISDICTIONS) {
      expect(STANDARDS.some((s) => s.id === `${j.id}_SIR`)).toBe(true);
      const rules = TABLE_DEFS.find((t) => t.key === `${j.id}.RULES`);
      expect(rules).toBeDefined();
      expect(!!rules!.optional).toBe(j.status === 'template');
      for (const dn of j.distributors) expect(TABLE_DEFS.some((t) => t.key === `${j.id}.DNSP.${dn.id}`)).toBe(true);
    }
  });

  it('distributor ids are unique within a state and names resolve', () => {
    for (const j of JURISDICTIONS) expect(new Set(j.distributors.map((d) => d.id)).size).toBe(j.distributors.length);
    expect(distributorName('VIC', 'powercor')).toBe('Powercor');
    expect(distributorName('NSW', 'ausgrid')).toBe('Ausgrid');
    expect(jurisdiction('XX').id).toBe('VIC');
  });

  it('no NSW rule values are bundled except the training pack', () => {
    const nsw = TABLE_DEFS.find((t) => t.key === 'NSW.RULES')!;
    expect(nsw.templateRows.every((r) => r.value === null)).toBe(true);
  });

  it('references name the state’s own rules and placeholders are all replaced', () => {
    const vic = allRefs(exampleHouse(), 'training').refs.join('\n');
    const nsw = allRefs(nswHouse(), 'training').refs.join('\n');
    expect(vic).toContain(jurisdiction('VIC').sirShort);
    expect(nsw).toContain(jurisdiction('NSW').sirShort);
    expect(nsw).not.toContain(jurisdiction('VIC').sirShort);
    expect(vic + nsw).not.toMatch(/\{(SIR|REGULATOR|CERTIFICATE)\}/);
  });

  it('an NSW project runs in training mode with the same results as VIC', () => {
    const a = allRefs(exampleHouse(), 'training').d.summary;
    const b = allRefs(nswHouse(), 'training').d.summary;
    expect(b.maxDemandA).toBeCloseTo(a.maxDemandA!, 6);
    expect(b.fails).toBe(a.fails);
  });

  it('licensed NSW project with no NSW rules entered: supply checks are incomplete, not guessed', () => {
    // Give every table except the NSW rules (simulates a user who has entered the national tables only).
    const user = TRAINING_PACK.filter((t) => !t.key.startsWith('NSW.'));
    const { d } = allRefs(nswHouse(), 'licensed', user);
    expect(d.summary.incomplete).toBeGreaterThan(0);
    const vicSame = allRefs(exampleHouse(), 'licensed', user).d.summary;
    expect(vicSame.incomplete).toBeLessThan(d.summary.incomplete);
  });

  it('report disclaimer names the state’s rules', () => {
    expect(reportDisclaimer('NSW')).toContain(jurisdiction('NSW').sirName);
    expect(reportDisclaimer('VIC')).toContain('Victorian');
  });
});
