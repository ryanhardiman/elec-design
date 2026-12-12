import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { BUNDLED_TABLES } from '../data/bundled';
import { createDataProvider } from '../data/resolve';
import type { DataMode, DataProvider } from '../data/resolve';
import type { Project } from '../engine/project';
import { DEFAULT_SETTINGS, db, saveProject } from './db';

export function useSettings() {
  const s = useLiveQuery(() => db.settings.get('settings'), []);
  return s ?? DEFAULT_SETTINGS;
}

export function useUserTables() {
  return useLiveQuery(() => db.stdTables.toArray(), []) ?? [];
}

export function useDataProvider(mode: DataMode): DataProvider {
  const user = useUserTables();
  return useMemo(() => createDataProvider({ mode, userTables: user, bundledTables: BUNDLED_TABLES }), [mode, user]);
}

export function useProject(id: string | undefined): [Project | undefined, (p: Project) => void] {
  const p = useLiveQuery(() => (id ? db.projects.get(id) : undefined), [id]);
  return [p, (next: Project) => void saveProject(next)];
}
