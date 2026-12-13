import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import type { DataStatus } from '../../data/types';

export function Card({ title, children, actions, className = '' }: { title?: ReactNode; children: ReactNode; actions?: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-slate-200 bg-white p-4 shadow-sm ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-base font-semibold text-slate-800">{title}</h2>}
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

type BtnProps = { children: ReactNode; onClick?: () => void; kind?: 'primary' | 'secondary' | 'danger' | 'ghost'; type?: 'button' | 'submit'; disabled?: boolean; title?: string; small?: boolean };
export function Button({ children, onClick, kind = 'secondary', type = 'button', disabled, title, small }: BtnProps) {
  const styles = {
    primary: 'bg-blue-800 text-white hover:bg-blue-900',
    secondary: 'bg-white text-slate-800 border border-slate-300 hover:bg-slate-100',
    danger: 'bg-white text-red-700 border border-red-300 hover:bg-red-50',
    ghost: 'text-blue-800 hover:bg-blue-50',
  }[kind];
  return (
    <button type={type} title={title} disabled={disabled} onClick={onClick} className={`rounded-md ${small ? 'px-2 py-1 text-xs' : 'px-3 py-2 text-sm'} font-medium disabled:opacity-50 ${styles}`}>
      {children}
    </button>
  );
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

const inputCls = 'w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm focus:border-blue-600 focus:outline-none';

export function TextInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
  return <input className={inputCls} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}

export function NumberInput({ value, onChange, step = 'any', min, placeholder }: { value: number | undefined; onChange: (v: number | undefined) => void; step?: string; min?: number; placeholder?: string }) {
  return (
    <input
      className={inputCls}
      type="number"
      inputMode="decimal"
      step={step}
      min={min}
      placeholder={placeholder}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
    />
  );
}

export function Select<T extends string | number>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <select
      className={inputCls}
      value={String(value)}
      onChange={(e) => {
        const o = options.find((x) => String(x.value) === e.target.value);
        if (o) onChange(o.value);
      }}
    >
      {options.map((o) => (
        <option key={String(o.value)} value={String(o.value)}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function StatusBadge({ status }: { status: DataStatus }) {
  const s = {
    placeholder: ['bg-slate-200 text-slate-700', 'Not entered'],
    entered: ['bg-amber-100 text-amber-800', 'Entered – not verified'],
    verified: ['bg-green-100 text-green-800', 'Verified'],
    training: ['bg-yellow-200 text-yellow-900', 'Training values'],
  }[status];
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ${s[0]}`}>{s[1]}</span>;
}

export function OkBadge({ ok }: { ok: boolean | null }) {
  if (ok === null) return <span className="rounded bg-slate-200 px-2 py-0.5 text-xs font-semibold text-slate-700">INCOMPLETE</span>;
  return ok ? (
    <span className="rounded bg-green-100 px-2 py-0.5 text-xs font-semibold text-green-800">PASS</span>
  ) : (
    <span className="rounded bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">FAIL</span>
  );
}

export function TrainingBanner() {
  return (
    <div className="border-y-2 border-yellow-500 bg-yellow-100 px-4 py-2 text-center text-sm font-semibold text-yellow-900">
      TRAINING DATA – illustrative values, not from any Standard. NOT FOR DESIGN.
    </div>
  );
}

export function RefLink({ calcId, children }: { calcId: string; children?: ReactNode }) {
  return (
    <Link to={`/library/${calcId}`} className="text-sm text-blue-800 underline">
      {children ?? 'Reference'}
    </Link>
  );
}

export const DISCLAIMER =
  'This app is a design aid. It does not replace the electrician’s own judgement, the published Australian/New Zealand Standards, the National Construction Code, the Service & Installation Rules of the relevant state or distributor requirements. Results depend on the table values entered: check that they come from the current edition of each Standard before relying on them. The person certifying the installation remains responsible for compliance.';
