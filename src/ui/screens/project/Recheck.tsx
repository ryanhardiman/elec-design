import { okText, takeSnapshot } from '../../../engine/recheck';
import { Button, Card } from '../../components/ui';
import type { ProjectProps } from './ProjectLayout';

const CHANGE: Record<string, string> = {
  entered: 'newly entered',
  removed: 'removed',
  edition: 'new edition',
  values: 'values changed',
  status: 'status changed',
};

const tone = (v: boolean | null | undefined) => (v === false ? 'text-red-700 font-semibold' : v === true ? 'text-green-700' : 'text-slate-500');

export function Recheck({ project: p, update, design, data, recheck }: ProjectProps) {
  const accept = () => update({ ...p, lastCheck: takeSnapshot(p, design, data) });
  const s = design.summary;
  return (
    <div className="space-y-4">
      <Card title="Re-check after Standards data changes">
        <p className="mb-3 text-sm text-slate-600">
          When you accept a design, the app saves its results and the edition and values of every table it used. If you later enter a new edition, correct a value,
          or switch from training data, this page shows what changed – tables first, then the checks and numbers affected – so the design can be reviewed before it
          is reissued.
        </p>
        {!p.lastCheck && <p className="mb-3 rounded bg-slate-50 p-2 text-sm">This design has not been accepted yet.</p>}
        {p.lastCheck && !recheck?.changed && (
          <p className="mb-3 rounded bg-green-50 p-2 text-sm text-green-800">No changes since the design was accepted on {new Date(p.lastCheck.at).toLocaleString('en-AU')}.</p>
        )}
        <p className="mb-3 text-sm">
          Current results: {s.fails} failing, {s.warns} warnings, {s.incomplete} incomplete.
        </p>
        <Button kind="primary" onClick={accept}>
          {p.lastCheck ? 'Accept the current results' : 'Accept this design'}
        </Button>
      </Card>

      {recheck?.changed && (
        <>
          {p.lastCheck!.mode !== data.mode && (
            <Card title="Data source">
              <p className="text-sm">
                Changed from <b>{p.lastCheck!.mode}</b> to <b>{data.mode}</b> data.
              </p>
            </Card>
          )}
          <Card title={`Tables changed (${recheck.tables.length})`}>
            {!recheck.tables.length && <p className="text-sm text-slate-500">None.</p>}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <tbody>
                  {recheck.tables.map((t) => (
                    <tr key={t.key} className="border-t border-slate-100">
                      <td className="py-1 pr-3">
                        {t.title} <span className="text-xs text-slate-500">({t.key})</span>
                      </td>
                      <td className="pr-3 font-medium">{CHANGE[t.change]}</td>
                      <td className="pr-3 text-xs text-slate-600">
                        {t.before} → {t.after}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card title={`Check results changed (${recheck.results.length})`}>
            {!recheck.results.length && <p className="text-sm text-slate-500">None.</p>}
            <ul className="divide-y divide-slate-100 text-sm">
              {recheck.results.map((r) => (
                <li key={r.key} className="flex flex-wrap justify-between gap-2 py-1">
                  <span>{r.label}</span>
                  <span>
                    <span className={tone(r.before)}>{okText(r.before)}</span> → <span className={tone(r.after)}>{okText(r.after)}</span>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title={`Values changed (${recheck.numbers.length})`}>
            {!recheck.numbers.length && <p className="text-sm text-slate-500">None.</p>}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <tbody>
                  {recheck.numbers.map((n) => (
                    <tr key={n.key} className="border-t border-slate-100">
                      <td className="py-1 pr-3">{n.label}</td>
                      <td className="pr-3 text-right font-mono">{n.before == null ? '—' : n.before.toFixed(3)}</td>
                      <td className="pr-3">→</td>
                      <td className="text-right font-mono">{n.after == null ? '—' : n.after.toFixed(3)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
