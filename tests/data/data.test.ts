import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TABLE_DEFS } from '../../src/data/tables';
import { TRAINING_PACK } from '../../src/data/training/trainingPack';
import { emptyCells, parsePaste, templateTsv } from '../../src/data/paste';

describe('table definitions', () => {
  it('keys are unique', () => {
    const keys = TABLE_DEFS.map((t) => t.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it('templates ship with no values (placeholders only)', () => {
    for (const def of TABLE_DEFS) {
      for (const row of def.templateRows) {
        for (const col of def.columns) {
          if (!col.key) expect(row[col.id], `${def.key} ${col.id}`).toBeNull();
        }
      }
    }
  });
  it('every training table matches a definition and is marked training', () => {
    for (const t of TRAINING_PACK) {
      expect(TABLE_DEFS.some((d) => d.key === t.key), t.key).toBe(true);
      expect(t.status).toBe('training');
    }
  });
});

describe('spreadsheet paste', () => {
  const def = TABLE_DEFS.find((t) => t.key === 'AS3008.VC.TPS_V90')!;
  it('parses tab-separated rows, skips a header and matches rows by key', () => {
    const text = 'Size\tV_c 1ph\tV_c 3ph\n2.5\t11.1\t9.9\n4\t7,0\t6.0\n';
    const r = parsePaste(def, text);
    expect(r.rows.find((x) => x.size_mm2 === 2.5)!.vc_1ph).toBe(11.1);
    expect(r.issues).toHaveLength(0);
    expect(emptyCells(def, r.rows)).toBeGreaterThan(0);
  });
  it('reports non-numbers and unmatched rows', () => {
    const r = parsePaste(def, '2.5\tabc\t1\n3\t1\t1');
    expect(r.issues[0].message).toContain('abc');
    expect(r.unmatched).toBe(1);
  });
  it('template has a header and one line per template row', () => {
    expect(templateTsv(def).split('\n')).toHaveLength(def.templateRows.length + 1);
  });
});

describe('architecture boundary', () => {
  it('the engine never imports UI, storage or browser code', () => {
    const walk = (d: string): string[] => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
    for (const f of walk(join(__dirname, '../../src/engine'))) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/from ['"].*\/(ui|store)\//);
      expect(src, f).not.toMatch(/from ['"](react|dexie)/);
    }
  });
});
