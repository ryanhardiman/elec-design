// Behaviour needed for AS/NZS 3008.1.1:2017 data: direct ratings in thermal insulation, grouping columns the
// Standard does not print, and blank ambient columns. All numbers here are made up (no Standard values).
import { describe, expect, it } from 'vitest';
import { runCcc } from '../../src/engine/calcs/ccc';
import { createDataProvider } from '../../src/data/resolve';
import { TRAINING_PACK } from '../../src/data/training/trainingPack';
import type { TableData } from '../../src/data/types';

const t = (key: string, rows: TableData['rows']): TableData => ({ key, edition: 'test', rows, status: 'entered', origin: 'user' });
const base = TRAINING_PACK.map((x) => ({ ...x, status: 'entered' as const }));
const ctxWith = (over: TableData[]) => {
  const keys = new Set(over.map((o) => o.key));
  return { data: createDataProvider({ mode: 'licensed', userTables: [...base.filter((b) => !keys.has(b.key)), ...over] }), state: 'VIC' as const };
};
const input = { cableTypeId: 'TPS_V90', sizeMm2: 2.5, method: 'unenclosed_touching', ambientC: 40, grouping: { arrangement: 'bunched', circuits: 1 }, insulation: 'none' as const };

describe('AS3008 data handling', () => {
  it('a direct rating in thermal insulation replaces I_t; k_i = 1', () => {
    const ctx = ctxWith([t('AS3008.INSUL.TPS_V90', [{ size_mm2: 2.5, partial_unenclosed: 20, complete_unenclosed: 13, partial_enclosed: 19, complete_enclosed: 12 }]), t('AS3008.INSULATION', [])]);
    const r = runCcc(ctx, { ...input, insulation: 'complete' });
    expect(r.outputs.ratingA).toBe(13);
    expect(r.outputs.ki).toBe(1);
    const enc = runCcc(ctx, { ...input, method: 'enclosed_air', insulation: 'partial' });
    expect(enc.outputs.ratingA).toBe(19);
  });

  it('falls back to the insulation factor; incomplete when neither is entered', () => {
    const withFactor = runCcc(ctxWith([]), { ...input, insulation: 'partial' });
    expect(withFactor.ok).not.toBeNull();
    expect(withFactor.outputs.ki).toBeLessThan(1);
    const none = runCcc(ctxWith([t('AS3008.INSULATION', [{ condition: 'partial', factor: null }])]), { ...input, insulation: 'partial' });
    expect(none.ok).toBeNull();
  });

  it('a grouping column the Standard does not print uses the next larger count', () => {
    const row: Record<string, number | string | null> = { arrangement: 'bunched' };
    for (let i = 1; i <= 20; i++) row[`n${i}`] = i === 11 || i === 13 ? null : +(1 - i * 0.02).toFixed(2);
    const ctx = ctxWith([t('AS3008.GROUPING', [row])]);
    expect(runCcc(ctx, { ...input, grouping: { arrangement: 'bunched', circuits: 11 } }).outputs.kg).toBe(row.n12);
    expect(runCcc(ctx, { ...input, grouping: { arrangement: 'bunched', circuits: 25 } }).outputs.kg).toBe(row.n20);
    expect(runCcc(ctx, { ...input, grouping: { arrangement: 'bunched', circuits: 10 } }).outputs.kg).toBe(row.n10);
  });

  it('a blank ambient column uses the next hotter column', () => {
    const ctx = ctxWith([t('AS3008.AMBIENT_AIR', [{ conductor_c: 75, t10: null, t15: 1.3, t20: 1.2, t25: 1.1, t30: 1.05, t35: 1.02, t40: 1, t45: 0.9, t50: 0.8, t55: 0.7, t60: 0.6 }])]);
    expect(runCcc(ctx, { ...input, ambientC: 8 }).outputs.kTheta).toBe(1.3);
  });
});
