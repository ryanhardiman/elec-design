import { Link } from 'react-router-dom';
import type { CalcResult, Fix } from '../../engine/types';
import { Button, OkBadge, RefLink, StatusBadge } from './ui';

function fmtVal(v: number | string | undefined) {
  if (v === undefined) return '';
  if (typeof v === 'number') return Number.isInteger(v) ? String(v) : v.toFixed(Math.abs(v) < 10 ? 3 : 2).replace(/\.?0+$/, '');
  return v;
}

export function ResultView({ result, title, onFix, defaultOpen = false }: { result: CalcResult; title?: string; onFix?: (f: Fix) => void; defaultOpen?: boolean }) {
  const fails = result.flags.filter((f) => f.severity === 'fail');
  return (
    <details open={defaultOpen || result.ok === false} className="rounded-lg border border-slate-200 bg-white">
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-3 py-2">
        <span className="font-medium">{title ?? result.title}</span>
        <span className="flex items-center gap-2">
          {result.flags.some((f) => f.severity === 'warn') && <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">WARNING</span>}
          <OkBadge ok={result.ok} />
        </span>
      </summary>
      <div className="space-y-3 border-t border-slate-100 px-3 py-3 text-sm">
        {result.flags.length > 0 && (
          <ul className="space-y-2">
            {result.flags.map((f, i) => (
              <li
                key={i}
                className={`rounded-md border-l-4 p-2 ${f.severity === 'fail' ? 'border-red-600 bg-red-50' : f.severity === 'warn' ? 'border-amber-500 bg-amber-50' : 'border-blue-400 bg-blue-50'}`}
              >
                <div className={f.severity === 'fail' ? 'font-semibold text-red-800' : ''}>{f.message}</div>
                {f.why && <div className="mt-1 text-xs text-slate-600">Why: {f.why}</div>}
                {f.fixes && f.fixes.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="text-xs text-slate-600">Suggested fix:</span>
                    {f.fixes.map((fx, j) =>
                      (fx.patch || fx.patches) && onFix ? (
                        <Button key={j} small kind="primary" onClick={() => onFix(fx)}>
                          {fx.label}
                        </Button>
                      ) : f.code === 'missing-data' ? (
                        <Link key={j} to="/data" className="text-xs text-blue-800 underline">
                          {fx.label}
                        </Link>
                      ) : (
                        <span key={j} className="rounded bg-white px-2 py-0.5 text-xs ring-1 ring-slate-300">
                          {fx.label}
                        </span>
                      ),
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}

        {result.working.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="text-slate-500">
                <tr>
                  <th className="py-1 pr-2 font-medium">Step</th>
                  <th className="py-1 pr-2 font-medium">Working</th>
                  <th className="py-1 text-right font-medium">Result</th>
                </tr>
              </thead>
              <tbody>
                {result.working.map((w, i) => (
                  <tr key={i} className="border-t border-slate-100 align-top">
                    <td className="py-1 pr-2 font-medium text-slate-700">{w.label}</td>
                    <td className="py-1 pr-2">
                      {w.formula && <div className="font-mono text-slate-800">{w.formula}</div>}
                      {w.substitution && <div className="font-mono text-slate-600">{w.substitution}</div>}
                      {w.note && <div className="text-slate-500">{w.note}</div>}
                    </td>
                    <td className={`whitespace-nowrap py-1 text-right font-mono ${w.value === 'FAIL' || w.value === 'OVER' ? 'font-bold text-red-700' : ''}`}>
                      {fmtVal(w.value)} {w.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {result.lookups.length > 0 && (
          <details className="text-xs">
            <summary className="cursor-pointer text-slate-600">Table values used ({result.lookups.length})</summary>
            <ul className="mt-1 space-y-1">
              {result.lookups.map((l, i) => (
                <li key={i} className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={l.status} />
                  <span>
                    {l.title} – {l.description}: <b>{l.value ?? '—'}</b>
                  </span>
                  <span className="text-slate-500">
                    ({l.source}; edition: {l.edition ?? 'not entered'})
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
          {result.references.map((r, i) => (
            <span key={i}>
              {r.standard} {r.ref}
            </span>
          ))}
          <RefLink calcId={result.calcId}>Open reference</RefLink>
        </div>
        {fails.length === 0 && result.ok === null && <div className="text-xs text-slate-500">Complete the missing data to finish this calculation.</div>}
      </div>
    </details>
  );
}
