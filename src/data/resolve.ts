import type { TableData, TableDef } from './types';
import { TABLE_DEFS } from './tables';
import { TRAINING_PACK } from './training/trainingPack';

export type DataMode = 'licensed' | 'training';

export interface ResolvedTable {
  def: TableDef;
  /** null = no values available (placeholder). */
  data: TableData | null;
}

export interface DataProvider {
  mode: DataMode;
  get(key: string): ResolvedTable | undefined;
  all(): ResolvedTable[];
}

/**
 * Resolution order (licensed mode): user-entered (pasted) → bundled private pack → placeholder.
 * Training mode ignores real data and uses only the training pack.
 */
export function createDataProvider(opts: {
  mode: DataMode;
  userTables?: TableData[];
  bundledTables?: TableData[];
  defs?: TableDef[];
}): DataProvider {
  const defs = opts.defs ?? TABLE_DEFS;
  const byKey = new Map<string, ResolvedTable>();
  for (const def of defs) {
    let data: TableData | null = null;
    if (opts.mode === 'training') {
      data = TRAINING_PACK.find((t) => t.key === def.key) ?? null;
    } else {
      data =
        opts.userTables?.find((t) => t.key === def.key && t.status !== 'placeholder') ??
        opts.bundledTables?.find((t) => t.key === def.key && t.status !== 'placeholder') ??
        null;
    }
    byKey.set(def.key, { def, data });
  }
  return {
    mode: opts.mode,
    get: (key) => byKey.get(key),
    all: () => [...byKey.values()],
  };
}

/** Summary used by the data checklist screen. */
export function dataStatusSummary(p: DataProvider) {
  const all = p.all();
  const required = all.filter((t) => !t.def.optional);
  return {
    total: all.length,
    placeholder: required.filter((t) => !t.data).length,
    entered: all.filter((t) => t.data?.status === 'entered').length,
    verified: all.filter((t) => t.data?.status === 'verified').length,
    training: all.filter((t) => t.data?.status === 'training').length,
  };
}
