import { Link, useParams } from 'react-router-dom';
import { ResultView } from '../../components/ResultView';
import { Card, RefLink } from '../../components/ui';
import type { ProjectProps } from './ProjectLayout';

function stepStatus(items: ProjectProps['design']['steps'][number]['items']) {
  if (!items.length) return 'empty';
  const rs = items.map((i) => i.result);
  if (rs.some((r) => r.ok === false)) return 'fail';
  if (rs.some((r) => r.ok === null)) return 'incomplete';
  if (rs.some((r) => r.flags.some((f) => f.severity === 'warn'))) return 'warn';
  return 'pass';
}

const DOT: Record<string, string> = {
  fail: 'bg-red-600',
  incomplete: 'bg-slate-400',
  warn: 'bg-amber-500',
  pass: 'bg-green-600',
  empty: 'bg-slate-200',
};

export function Design({ project, design, applyFix }: ProjectProps) {
  const { step } = useParams();
  const current = design.steps.find((s) => s.id === step) ?? design.steps[0];
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <nav className="no-print min-w-0">
        <ol className="flex gap-1 overflow-x-auto lg:flex-col">
          {design.steps.map((s) => {
            const st = s.available ? stepStatus(s.items) : 'empty';
            return (
              <li key={s.id}>
                <Link
                  to={`/p/${project.id}/design/${s.id}`}
                  className={`flex items-center gap-2 whitespace-nowrap rounded-md px-2 py-1.5 text-sm ${s.id === current.id ? 'bg-blue-100 font-semibold text-blue-900' : 'hover:bg-slate-100'} ${s.available ? '' : 'text-slate-400'}`}
                >
                  <span className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${DOT[st]}`} />
                  {s.n}. {s.title}
                </Link>
              </li>
            );
          })}
        </ol>
      </nav>
      <div className="min-w-0 space-y-3">
        <Card title={`Step ${current.n} – ${current.title}`} actions={<RefLink calcId={current.calcRef}>Reference: how this is calculated</RefLink>}>
          {!current.available ? (
            <p className="text-sm text-slate-600">This step is part of a later build stage and is not available yet.</p>
          ) : current.items.length === 0 ? (
            <p className="text-sm text-slate-600">Nothing to calculate yet – add loads, boards and circuits.</p>
          ) : (
            <div className="space-y-2">
              {current.items.map((i) => (
                <ResultView key={i.id} result={i.result} title={i.label} onFix={applyFix} defaultOpen={current.items.length === 1} />
              ))}
            </div>
          )}
        </Card>
        <p className="text-xs text-slate-500">Each result shows its working, the table values used (with their edition and status) and the clause references. Suggested fixes can be applied with one tap and everything downstream recalculates.</p>
      </div>
    </div>
  );
}
