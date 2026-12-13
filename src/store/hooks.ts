import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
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

/**
 * The project being edited. Edits are applied to an in-memory copy straight away and saved in the background,
 * so quick successive edits never start from a copy the database has not caught up with yet.
 */
export function useProject(id: string | undefined): [Project | undefined, (p: Project) => void] {
  const stored = useLiveQuery(() => (id ? db.projects.get(id) : undefined), [id]);
  const [local, setLocal] = useState<{ id: string; p: Project } | null>(null);
  const p = local && local.id === id ? local.p : stored;
  const update = (next: Project) => {
    if (!id) return;
    setLocal({ id, p: next });
    void saveProject(next);
  };
  return [p, update];
}
