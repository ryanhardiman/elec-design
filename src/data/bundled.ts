// Loads the private bundled data pack: JSON files in src/data/private/ (git-ignored).
// Each file is a TableData object, or an array of them, exported from the Standards data screen.
import type { TableData } from './types';

const modules = import.meta.glob('./private/*.json', { eager: true, import: 'default' }) as Record<string, TableData | TableData[]>;

export const BUNDLED_TABLES: TableData[] = Object.values(modules)
  .flatMap((m) => (Array.isArray(m) ? m : [m]))
  .map((t) => ({ ...t, origin: 'bundled' as const }));
