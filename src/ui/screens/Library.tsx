import { useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Link, useParams } from 'react-router-dom';
import { TABLE_DEFS } from '../../data/tables';
import { useDataProvider } from '../../store/hooks';
import { REFERENCE, refEntry } from '../reference';
import { Card, StatusBadge } from '../components/ui';
import { QUICK_CALC_IDS } from './QuickCalcs';

function Md({ text }: { text: string }) {
  return (
    <div className="prose-ref text-sm">
      <Markdown remarkPlugins={[remarkGfm]}>{text}</Markdown>
    </div>
  );
}

export function Library() {
  const { calcId } = useParams();
  const [q, setQ] = useState('');
  const data = useDataProvider('licensed');

  if (calcId === 'full-design' || calcId === 'about') {
    return (
      <Card title={calcId === 'about' ? 'About this reference' : 'Full worked design'} actions={<Link to="/library" className="text-sm text-blue-800 underline">All entries</Link>}>
        <Md text={calcId === 'about' ? REFERENCE.intro : REFERENCE.fullDesign} />
      </Card>
    );
  }

  if (calcId) {
    const e = refEntry(calcId);
    if (!e) return <p>Not found. <Link to="/library" className="underline">Back to library</Link></p>;
    const tables = TABLE_DEFS.filter((t) => t.usedBy.includes(calcId));
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap gap-3 text-sm">
          <Link to="/library" className="text-blue-800 underline">← All entries</Link>
          {QUICK_CALC_IDS.includes(calcId) && <Link to={`/calc/${calcId}`} className="text-blue-800 underline">Open quick calculator</Link>}
        </div>
        <Card>
          <Md text={e.body} />
        </Card>
        {tables.length > 0 && (
          <Card title="Data this calculation uses">
            <ul className="space-y-1 text-sm">
              {tables.map((t) => {
                const d = data.get(t.key)?.data;
                return (
                  <li key={t.key} className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={d?.status ?? 'placeholder'} />
                    <Link to={`/data/${encodeURIComponent(t.key)}`} className="text-blue-800 underline">{t.title}</Link>
                    <span className="text-xs text-slate-500">{t.source}{d ? ` · edition ${d.edition}` : ''}</span>
                  </li>
                );
              })}
            </ul>
          </Card>
        )}
      </div>
    );
  }

  const list = REFERENCE.entries.filter((e) => `${e.title} ${e.body}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Card title="Reference library">
      <input className="mb-3 w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" placeholder="Search, e.g. voltage drop, RCD, derating" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul className="divide-y divide-slate-100">
        {list.map((e) => (
          <li key={e.id} className="py-2">
            <Link to={`/library/${e.id}`} className="font-medium text-blue-900">{e.title}</Link>
            <div className="text-xs text-slate-500">{e.id}</div>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-4 text-sm">
        <Link to="/quick-reference" className="text-blue-800 underline">Quick-reference sheet</Link>
        <Link to="/library/full-design" className="text-blue-800 underline">Full worked design</Link>
        <Link to="/library/about" className="text-blue-800 underline">About, markers and editions</Link>
      </div>
    </Card>
  );
}
