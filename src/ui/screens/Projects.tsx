import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { dataStatusSummary } from '../../data/resolve';
import { exampleHouse } from '../../engine/examples/exampleHouse';
import { newId, newProject } from '../../engine/project';
import { db, saveProject } from '../../store/db';
import { useDataProvider } from '../../store/hooks';
import { exportProject, parseProjectFile } from '../../store/io';
import { Button, Card } from '../components/ui';

export function Projects() {
  const projects = useLiveQuery(() => db.projects.orderBy('updatedAt').reverse().toArray(), []) ?? [];
  const nav = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  const status = dataStatusSummary(useDataProvider('licensed'));

  const create = async () => {
    const p = newProject();
    await saveProject(p);
    nav(`/p/${p.id}/setup`);
  };
  const example = async () => {
    const p = { ...exampleHouse(), id: newId('prj') };
    await saveProject(p);
    nav(`/p/${p.id}/design`);
  };
  const importFile = async (f: File) => {
    try {
      const p = parseProjectFile(await f.text());
      const exists = await db.projects.get(p.id);
      await saveProject(exists ? { ...p, id: newId('prj'), name: `${p.name} (imported)` } : p);
      setErr('');
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const filtered = projects.filter((p) => `${p.name} ${p.client.name} ${p.site.address} ${p.site.suburb}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="space-y-4">
      {status.placeholder > 0 && (
        <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
          <b>{status.placeholder} Standards tables have not been entered yet.</b> Designs stay incomplete until they are.{' '}
          <Link to="/data" className="text-blue-800 underline">
            See what's needed
          </Link>{' '}
          – or open the example project, which uses training values.
        </div>
      )}
      <Card
        title="Projects"
        actions={
          <>
            <Button kind="primary" onClick={create}>
              New project
            </Button>
            <Button onClick={example}>Open example house</Button>
            <Button onClick={() => fileRef.current?.click()}>Import</Button>
            <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])} />
          </>
        }
      >
        {err && <div className="mb-2 text-sm text-red-700">{err}</div>}
        <input className="mb-3 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" placeholder="Search by name, client or address" value={q} onChange={(e) => setQ(e.target.value)} />
        {filtered.length === 0 ? (
          <p className="text-sm text-slate-600">No projects yet. Create one, or open the example house to see how it works.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {filtered.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link to={`/p/${p.id}/setup`} className="min-w-0 flex-1">
                  <div className="font-medium text-blue-900">{p.name}</div>
                  <div className="text-xs text-slate-500">
                    {[p.client.name, p.site.address, p.site.suburb].filter(Boolean).join(' · ') || 'No client/address yet'} · {p.supply.phases === 1 ? 'Single' : 'Three'} phase · updated{' '}
                    {new Date(p.updatedAt).toLocaleDateString('en-AU')}
                    {p.dataMode === 'training' && <span className="ml-2 rounded bg-yellow-200 px-1 text-yellow-900">training data</span>}
                  </div>
                </Link>
                <div className="flex gap-1">
                  <Button small onClick={() => exportProject(p)}>
                    Export
                  </Button>
                  <Button small onClick={() => saveProject({ ...structuredClone(p), id: newId('prj'), name: `${p.name} (copy)` })}>
                    Duplicate
                  </Button>
                  <Button
                    small
                    kind="danger"
                    onClick={() => {
                      if (confirm(`Delete "${p.name}"? Export it first if you want to keep a copy.`)) void db.projects.delete(p.id);
                    }}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <p className="text-xs text-slate-500">
        Projects are saved on this device only. Use Export to keep a record or a reusable template, and Import to load one.
      </p>
    </div>
  );
}
