import type { TableData } from '../data/types';
import type { Project } from '../engine/project';

export function download(filename: string, text: string, type = 'application/json') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slug(s: string) {
  return s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'project';
}

export function exportProject(p: Project) {
  download(`${slug(p.name)}.elecdesign.json`, JSON.stringify({ kind: 'au-elec-design/project', version: 1, project: p }, null, 2));
}

export function parseProjectFile(text: string): Project {
  const j = JSON.parse(text);
  const p = j?.kind === 'au-elec-design/project' ? j.project : j;
  if (!p || p.schemaVersion !== 1 || !Array.isArray(p.loads) || !Array.isArray(p.circuits)) {
    throw new Error('This file is not a project exported from this app.');
  }
  return p as Project;
}

export function exportTables(tables: TableData[], name = 'standards-data') {
  download(`${name}.json`, JSON.stringify(tables, null, 2));
}

export function parseTablesFile(text: string): TableData[] {
  const j = JSON.parse(text);
  const arr = Array.isArray(j) ? j : [j];
  for (const t of arr) {
    if (typeof t?.key !== 'string' || !Array.isArray(t?.rows)) throw new Error('This file is not a Standards data export.');
  }
  return arr as TableData[];
}

export function readFile(file: File): Promise<string> {
  return file.text();
}
