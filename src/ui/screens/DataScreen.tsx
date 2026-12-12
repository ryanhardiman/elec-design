import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { STANDARDS } from '../../data/tables';
import { dataStatusSummary } from '../../data/resolve';
import { db } from '../../store/db';
import { useDataProvider, useUserTables } from '../../store/hooks';
import { exportTables, parseTablesFile } from '../../store/io';
import { Button, Card, StatusBadge } from '../components/ui';

export function DataScreen() {
  const data = useDataProvider('licensed');
  const user = useUserTables();
  const s = dataStatusSummary(data);
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const all = data.all();
  const todo = all.filter((t) => !t.def.optional && (!t.data || t.data.status === 'entered'));

  const importFile = async (f: File) => {
    try {
      const tables = parseTablesFile(await f.text());
      await db.stdTables.bulkPut(tables.map((t) => ({ ...t, origin: 'user' as const, status: t.status === 'training' ? 'placeholder' : t.status })));
      setMsg(`Imported ${tables.length} tables.`);
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <Card
        title="Standards data"
        actions={
          <>
            <Button onClick={() => exportTables(user)} disabled={!user.length}>
              Export entered data
            </Button>
            <Button onClick={() => fileRef.current?.click()}>Import</Button>
            <input ref={fileRef} type="file" accept=".json" className="hidden" onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
          </>
        }
      >
        <p className="text-sm text-slate-700">
          Table values come from your own licensed copies of the Standards. Paste each table from a spreadsheet, record the edition it came from, and mark it verified once checked. Every
          calculation shows which edition and status of data it used.
        </p>
        <div className="mt-3 flex flex-wrap gap-3 text-sm">
          <span>
            <b>{s.placeholder}</b> required tables not entered
          </span>
          <span>
            <b>{s.entered}</b> entered, not verified
          </span>
          <span>
            <b>{s.verified}</b> verified
          </span>
        </div>
        {msg && <p className="mt-2 text-sm text-blue-800">{msg}</p>}
        <p className="mt-2 text-xs text-slate-500">
          Entered data is stored on this device. To build it into the app, export it and place the file in <code>src/data/private/</code> (never published). Before sharing a hosted
          version with other people, get a distribution licence from Standards Australia.
        </p>
      </Card>

      {todo.length > 0 && (
        <Card title={`Checklist – still to do (${todo.length})`}>
          <ul className="space-y-1 text-sm">
            {todo.map((t) => (
              <li key={t.def.key} className="flex flex-wrap items-center gap-2">
                <StatusBadge status={t.data?.status ?? 'placeholder'} />
                <Link to={`/data/${encodeURIComponent(t.def.key)}`} className="text-blue-800 underline">
                  {t.def.title}
                </Link>
                <span className="text-xs text-slate-500">
                  {t.def.source} · used by {t.def.usedBy.join(', ')}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {STANDARDS.map((std) => {
        const ts = all.filter((t) => t.def.standardId === std.id);
        if (!ts.length) return null;
        return (
          <Card key={std.id} title={std.name}>
            <ul className="divide-y divide-slate-100 text-sm">
              {ts.map((t) => (
                <li key={t.def.key} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <Link to={`/data/${encodeURIComponent(t.def.key)}`} className="font-medium text-blue-900">
                      {t.def.title}
                    </Link>
                    {t.def.optional && <span className="ml-2 text-xs text-slate-500">(optional)</span>}
                    <div className="text-xs text-slate-500">
                      {t.def.source}
                      {t.data && ` · edition ${t.data.edition} · ${t.data.origin === 'bundled' ? 'built in' : 'entered on this device'}`}
                      {t.def.dependsOn.includes('distributor') && ' · distributor dependent'}
                    </div>
                  </div>
                  <StatusBadge status={t.data?.status ?? 'placeholder'} />
                </li>
              ))}
            </ul>
          </Card>
        );
      })}
    </div>
  );
}
