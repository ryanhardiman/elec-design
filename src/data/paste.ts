// Parse a block copied from Excel / Google Sheets (tab separated) into table rows.
import type { Cell, Row, TableDef } from './types';

export interface PasteIssue {
  row: number; // 1-based row in the pasted block
  column: string;
  message: string;
}

export interface PasteResult {
  rows: Row[];
  issues: PasteIssue[];
  /** Pasted rows that did not match a template row (by key columns). */
  unmatched: number;
}

function parseNumber(raw: string): number | null | 'bad' {
  const t = raw.trim().replace(/,/g, '').replace(/\s/g, '');
  if (t === '' || t === '-' || t === '–' || t === '—') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : 'bad';
}

/**
 * Columns in the paste must be in the order of the table definition.
 * A header row is skipped if its first cell is not a number where a number is expected.
 * If the table has key columns, pasted rows are matched to template rows by key; otherwise rows are taken as-is.
 */
export function parsePaste(def: TableDef, text: string): PasteResult {
  const lines = text.replace(/\r/g, '').split('\n').filter((l) => l.trim() !== '');
  const issues: PasteIssue[] = [];
  const parsed: Row[] = [];
  lines.forEach((line, i) => {
    const cells = line.split('\t');
    const first = def.columns[0];
    if (i === 0 && first.type === 'number' && parseNumber(cells[0] ?? '') === 'bad') return; // header
    if (i === 0 && first.type === 'string' && cells[0]?.trim().toLowerCase() === first.label.toLowerCase()) return;
    const row: Row = {};
    def.columns.forEach((col, c) => {
      const raw = (cells[c] ?? '').trim();
      let v: Cell = null;
      if (col.type === 'number') {
        const n = parseNumber(raw);
        if (n === 'bad') issues.push({ row: i + 1, column: col.label, message: `"${raw}" is not a number` });
        else v = n;
      } else {
        v = raw === '' ? null : raw;
        if (v !== null && col.options && !col.options.includes(v)) {
          issues.push({ row: i + 1, column: col.label, message: `"${raw}" should be one of: ${col.options.join(', ')}` });
        }
      }
      row[col.id] = v;
    });
    parsed.push(row);
  });

  const keyCols = def.columns.filter((c) => c.key);
  if (keyCols.length === 0) return { rows: parsed, issues, unmatched: 0 };

  let unmatched = 0;
  const rows = def.templateRows.map((tpl) => ({ ...tpl }));
  for (const p of parsed) {
    const idx = rows.findIndex((r) => keyCols.every((k) => String(r[k.id] ?? '') === String(p[k.id] ?? '')));
    if (idx === -1) {
      unmatched++;
      continue;
    }
    for (const col of def.columns) if (!col.key) rows[idx][col.id] = p[col.id];
  }
  return { rows, issues, unmatched };
}

/** Tab-separated template for the user to fill in a spreadsheet. */
export function templateTsv(def: TableDef): string {
  const header = def.columns.map((c) => (c.unit ? `${c.label} (${c.unit})` : c.label)).join('\t');
  const body = def.templateRows.map((r) => def.columns.map((c) => (r[c.id] ?? '') as string).join('\t'));
  return [header, ...body].join('\n');
}

/** Count of value cells still empty. */
export function emptyCells(def: TableDef, rows: Row[]): number {
  let n = 0;
  for (const r of rows) for (const c of def.columns) if (!c.key && c.id !== 'note' && c.id !== 'ref' && r[c.id] == null) n++;
  return n;
}
