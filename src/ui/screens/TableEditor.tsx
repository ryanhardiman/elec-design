import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { emptyCells, parsePaste, templateTsv } from '../../data/paste';
import type { PasteResult } from '../../data/paste';
import { tableDef } from '../../data/tables';
import type { Cell, Row, TableData } from '../../data/types';
import { db } from '../../store/db';
import { useDataProvider, useSettings } from '../../store/hooks';
import { download, exportTables } from '../../store/io';
import { Button, Card, Field, StatusBadge, TextInput } from '../components/ui';

export function TableEditor() {
  const { key = '' } = useParams();
  const def = tableDef(decodeURIComponent(key));
  const data = useDataProvider('licensed');
  const settings = useSettings();
  const current = def ? data.get(def.key)?.data ?? null : null;

  const [rows, setRows] = useState<Row[]>([]);
  const [edition, setEdition] = useState('');
  const [notes, setNotes] = useState('');
  const [paste, setPaste] = useState('');
  const [preview, setPreview] = useState<PasteResult | null>(null);
  const [dirty, setDirty] = useState(false);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!def || dirty) return;
    setRows(structuredClone(current?.rows ?? def.templateRows));
    setEdition(current?.edition ?? '');
    setNotes(current?.notes ?? '');
  }, [def, current, dirty]);

  if (!def) return <p>Unknown table. <Link to="/data" className="underline">Back</Link></p>;

  const setCell = (i: number, col: string, raw: string, type: 'number' | 'string') => {
    const v: Cell = raw === '' ? null : type === 'number' ? Number(raw) : raw;
    setRows(rows.map((r, j) => (j === i ? { ...r, [col]: v } : r)));
    setDirty(true);
  };

  const save = async (status: 'entered' | 'verified') => {
    if (!edition.trim()) return setMsg('Enter the edition the values came from (e.g. "2017 + A2") before saving.');
    const now = new Date().toISOString();
    const t: TableData = {
      key: def.key,
      edition: edition.trim(),
      rows,
      status,
      origin: 'user',
      notes,
      enteredBy: current?.enteredBy ?? settings.userName,
      enteredAt: current?.enteredAt ?? now,
      ...(status === 'verified' ? { verifiedBy: settings.userName || 'unknown', verifiedAt: now } : {}),
      history: current?.history ?? [],
    };
    // Keep the previous edition when a new one is saved.
    if (current && current.origin === 'user' && current.edition !== t.edition) {
      t.history = [{ edition: current.edition, rows: current.rows, status: current.status, savedAt: current.enteredAt ?? now }, ...(current.history ?? [])].slice(0, 5);
      t.enteredBy = settings.userName;
      t.enteredAt = now;
      delete t.verifiedBy;
      delete t.verifiedAt;
      if (status !== 'verified') t.status = 'entered';
    }
    if (dirty && status === 'entered') {
      t.enteredBy = settings.userName;
      t.enteredAt = now;
    }
    await db.stdTables.put(t);
    setDirty(false);
    setMsg(status === 'verified' ? 'Saved and marked verified.' : 'Saved. Mark it verified once you have checked it against the Standard.');
  };

  const empty = emptyCells(def, rows);

  return (
    <div className="space-y-4">
      <Link to="/data" className="text-sm text-blue-800 underline">
        ← Standards data
      </Link>
      <Card title={def.title} actions={<StatusBadge status={current?.status ?? 'placeholder'} />}>
        <p className="text-sm text-slate-700">{def.description}</p>
        <p className="mt-1 text-xs text-slate-500">
          Source: {def.source}. Table numbers can change between editions.{def.entryNotes ? ` ${def.entryNotes}` : ''}
        </p>
        {current && (
          <p className="mt-1 text-xs text-slate-500">
            Edition {current.edition} · {current.origin === 'bundled' ? 'built in' : 'entered on this device'}
            {current.enteredAt && ` · entered ${new Date(current.enteredAt).toLocaleDateString('en-AU')}${current.enteredBy ? ` by ${current.enteredBy}` : ''}`}
            {current.verifiedAt && ` · verified ${new Date(current.verifiedAt).toLocaleDateString('en-AU')} by ${current.verifiedBy}`}
          </p>
        )}
      </Card>

      <Card
        title="1. Paste from a spreadsheet"
        actions={
          <Button small onClick={() => download(`${def.key}-template.tsv`, templateTsv(def), 'text/tab-separated-values')}>
            Download blank template
          </Button>
        }
      >
        <p className="mb-2 text-xs text-slate-600">
          Columns in this order: {def.columns.map((c) => c.label + (c.unit ? ` (${c.unit})` : '')).join(' · ')}. A header row is fine – it is skipped.
        </p>
        <textarea
          className="h-32 w-full rounded-md border border-slate-300 p-2 font-mono text-xs"
          placeholder="Copy the cells in Excel or Google Sheets and paste here"
          value={paste}
          onChange={(e) => {
            setPaste(e.target.value);
            setPreview(e.target.value.trim() ? parsePaste(def, e.target.value) : null);
          }}
        />
        {preview && (
          <div className="mt-2 space-y-1 text-sm">
            <div>
              {preview.rows.length} rows read · {emptyCells(def, preview.rows)} cells still blank · {preview.unmatched} rows not matched
            </div>
            {preview.issues.map((i, j) => (
              <div key={j} className="text-red-700">
                Row {i.row}, {i.column}: {i.message}
              </div>
            ))}
            <Button
              kind="primary"
              small
              onClick={() => {
                setRows(preview.rows);
                setDirty(true);
                setPaste('');
                setPreview(null);
              }}
            >
              Use these values
            </Button>
          </div>
        )}
      </Card>

      <Card title="2. Check the values">
        <div className="overflow-x-auto">
          <table className="text-xs">
            <thead>
              <tr>
                {def.columns.map((c) => (
                  <th key={c.id} className="whitespace-nowrap border border-slate-200 bg-slate-50 px-2 py-1 text-left font-medium">
                    {c.label}
                    {c.unit ? ` (${c.unit})` : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {def.columns.map((c) => (
                    <td key={c.id} className={`border border-slate-200 p-0 ${c.key ? 'bg-slate-50 px-2 font-medium' : ''}`}>
                      {c.key ? (
                        String(r[c.id] ?? '')
                      ) : (
                        <input
                          className={`w-full min-w-20 px-1 py-0.5 ${r[c.id] == null && c.id !== 'note' && c.id !== 'ref' ? 'bg-amber-50' : ''}`}
                          value={r[c.id] == null ? '' : String(r[c.id])}
                          onChange={(e) => setCell(i, c.id, e.target.value, c.type)}
                        />
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-1 text-xs text-slate-500">{empty} value cells blank (shaded). Leave a cell blank where the Standard gives no value.</p>
      </Card>

      <Card title="3. Record the source and save">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Edition the values came from" hint='e.g. "AS/NZS 3008.1.1:2017 + A2"'>
            <TextInput
              value={edition}
              onChange={(v) => {
                setEdition(v);
                setDirty(true);
              }}
            />
          </Field>
          <Field label="Notes">
            <TextInput
              value={notes}
              onChange={(v) => {
                setNotes(v);
                setDirty(true);
              }}
            />
          </Field>
        </div>
        {msg && <p className="mt-2 text-sm text-blue-800">{msg}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button kind="primary" onClick={() => save('entered')}>
            Save
          </Button>
          <Button onClick={() => save('verified')}>Save and mark verified</Button>
          {current?.origin === 'user' && <Button onClick={() => exportTables([current], def.key)}>Export this table</Button>}
          {current && (
            <Button
              onClick={() => {
                const next = prompt(`New edition replacing "${current.edition}" (e.g. "2025"). The current values are copied as a starting point – update the ones that changed, then save and verify.`);
                if (!next?.trim()) return;
                setRows(structuredClone(current.rows));
                setEdition(next.trim());
                setDirty(true);
                setMsg(`Started edition "${next.trim()}" from ${current.edition}. Update changed values, then save. Projects using this table will show a re-check notice.`);
              }}
            >
              Start a new edition
            </Button>
          )}
          {current?.origin === 'user' && (
            <Button
              kind="danger"
              onClick={async () => {
                if (!confirm('Delete the values entered on this device for this table?')) return;
                await db.stdTables.delete(def.key);
                setDirty(false);
              }}
            >
              Delete entered values
            </Button>
          )}
        </div>
        {current?.history && current.history.length > 0 && (
          <p className="mt-2 text-xs text-slate-500">Earlier editions kept: {current.history.map((h) => `${h.edition} (${h.status}, ${new Date(h.savedAt).toLocaleDateString('en-AU')})`).join(' · ')}</p>
        )}
        <p className="mt-2 text-xs text-slate-500">
          Saved as entered by {settings.userName || 'you (add your name in Settings)'}. Values must come from your own licensed copy of the Standard.
        </p>
      </Card>
    </div>
  );
}
