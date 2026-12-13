// Snapshot of a design (results, key numbers and the data used) and the differences after data changes.
import { hashRows } from '../data/fingerprint';
import type { DataProvider } from '../data/resolve';
import type { DesignResult } from './pipeline';
import type { DesignSnapshot, Project } from './project';

function usedKeys(design: DesignResult): string[] {
  return [...new Set(design.steps.flatMap((s) => s.items.flatMap((i) => i.result.lookups.map((l) => l.key))))].sort();
}

/** Tables that a project's calculations look at (looked up or tried). Includes empty tables so entering them later is noticed. */
function relevantKeys(design: DesignResult, data: DataProvider): string[] {
  const calcIds = new Set(design.steps.flatMap((s) => s.items.map((i) => i.result.calcId)));
  const byUse = data
    .all()
    .filter((t) => t.def.usedBy.some((u) => calcIds.has(u)))
    .map((t) => t.def.key);
  return [...new Set([...usedKeys(design), ...byUse])].sort();
}

export function takeSnapshot(project: Project, design: DesignResult, data: DataProvider, at = new Date().toISOString()): DesignSnapshot {
  const tables: DesignSnapshot['tables'] = {};
  for (const key of relevantKeys(design, data)) {
    const t = data.get(key);
    tables[key] = { edition: t?.data?.edition ?? null, status: t?.data?.status ?? 'placeholder', hash: t?.data ? hashRows(t.data.rows) : '' };
  }
  const results: DesignSnapshot['results'] = {};
  for (const s of design.steps) for (const i of s.items) results[`${s.id}/${i.id}`] = { label: `Step ${s.n} – ${i.label}`, ok: i.result.ok };
  const numbers: DesignSnapshot['numbers'] = { md: { label: 'Maximum demand (A)', value: design.summary.maxDemandA } };
  const name = (id: string) => {
    const c = project.circuits.find((x) => x.id === id);
    return c ? `${c.number} ${c.description}` : id;
  };
  for (const [id, o] of Object.entries(design.circuits)) {
    numbers[`${id}:izA`] = { label: `${name(id)} – I_z (A)`, value: o.izA };
    numbers[`${id}:runningPct`] = { label: `${name(id)} – total VD (%)`, value: o.runningPct };
    numbers[`${id}:zsOhm`] = { label: `${name(id)} – Z_s (Ω)`, value: o.zsOhm ?? null };
    numbers[`${id}:zsMaxOhm`] = { label: `${name(id)} – Z_s max (Ω)`, value: o.zsMaxOhm ?? null };
  }
  for (const [id, o] of Object.entries(design.boards)) {
    numbers[`board:${id}:ipfA`] = { label: `${project.boards.find((b) => b.id === id)?.name ?? id} – fault current (A)`, value: o.ipfA };
  }
  return { at, mode: data.mode, tables, results, numbers };
}

export interface RecheckDiff {
  tables: { key: string; title: string; change: 'entered' | 'removed' | 'edition' | 'values' | 'status'; before: string; after: string }[];
  results: { key: string; label: string; before: boolean | null | undefined; after: boolean | null | undefined }[];
  numbers: { key: string; label: string; before: number | null; after: number | null }[];
  /** Data or results changed since the snapshot. */
  changed: boolean;
}

const okText = (v: boolean | null | undefined) => (v === true ? 'PASS' : v === false ? 'FAIL' : v === null ? 'INCOMPLETE' : '—');
export { okText };

export function diffSnapshot(before: DesignSnapshot, project: Project, design: DesignResult, data: DataProvider): RecheckDiff {
  const now = takeSnapshot(project, design, data, before.at);
  const tables: RecheckDiff['tables'] = [];
  for (const key of [...new Set([...Object.keys(before.tables), ...Object.keys(now.tables)])].sort()) {
    const a = before.tables[key];
    const b = now.tables[key];
    const title = data.get(key)?.def.title ?? key;
    const desc = (x?: { edition: string | null; status: string }) => (x && x.edition ? `${x.edition} (${x.status})` : 'not entered');
    if (!a || !b) continue;
    if (!a.hash && b.hash) tables.push({ key, title, change: 'entered', before: desc(a), after: desc(b) });
    else if (a.hash && !b.hash) tables.push({ key, title, change: 'removed', before: desc(a), after: desc(b) });
    else if (a.edition !== b.edition) tables.push({ key, title, change: 'edition', before: desc(a), after: desc(b) });
    else if (a.hash !== b.hash) tables.push({ key, title, change: 'values', before: desc(a), after: desc(b) });
    else if (a.status !== b.status) tables.push({ key, title, change: 'status', before: desc(a), after: desc(b) });
  }
  const results: RecheckDiff['results'] = [];
  for (const key of [...new Set([...Object.keys(before.results), ...Object.keys(now.results)])]) {
    const a = before.results[key]?.ok;
    const b = now.results[key]?.ok;
    if (a !== b) results.push({ key, label: (now.results[key] ?? before.results[key]).label, before: a, after: b });
  }
  const numbers: RecheckDiff['numbers'] = [];
  for (const key of Object.keys(now.numbers)) {
    const a = before.numbers[key]?.value ?? null;
    const b = now.numbers[key].value;
    const differ = a == null || b == null ? a !== b : Math.abs(a - b) > Math.max(1e-6, 0.005 * Math.abs(a));
    if (differ) numbers.push({ key, label: now.numbers[key].label, before: a, after: b });
  }
  return { tables, results, numbers, changed: tables.length > 0 || results.length > 0 || numbers.length > 0 || before.mode !== now.mode };
}
