import Dexie, { type Table } from 'dexie';
import type { TableData } from '../data/types';
import type { Project } from '../engine/project';

export interface AppSettings {
  id: 'settings';
  userName: string;
  company: string;
  logoDataUrl?: string;
  licenceNo: string;
  recNo: string;
  disclaimerAcceptedAt?: string;
}

export const DEFAULT_SETTINGS: AppSettings = { id: 'settings', userName: '', company: '', licenceNo: '', recNo: '' };

class AppDb extends Dexie {
  projects!: Table<Project, string>;
  stdTables!: Table<TableData, string>;
  settings!: Table<AppSettings, string>;
  constructor() {
    super('au-elec-design');
    this.version(1).stores({ projects: 'id, name, updatedAt', stdTables: 'key', settings: 'id' });
  }
}

export const db = new AppDb();

export async function saveProject(p: Project) {
  await db.projects.put({ ...p, updatedAt: new Date().toISOString() });
}
