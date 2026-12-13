import { useState } from 'react';
import { CONDUIT_NOMINAL_MM, CONDUIT_TYPES } from '../../../data/catalogue';
import type { Conduit } from '../../../engine/project';
import { newId } from '../../../engine/project';
import { ResultView } from '../../components/ResultView';
import { Button, Card, Field, NumberInput, RefLink, Select, TextInput } from '../../components/ui';
import type { ProjectProps } from './ProjectLayout';

function ConduitCard({ cd, props }: { cd: Conduit; props: ProjectProps }) {
  const { project: p, update, design, applyFix } = props;
  const conduits = p.conduits ?? [];
  const set = (next: Conduit) => update({ ...p, conduits: conduits.map((x) => (x.id === cd.id ? next : x)) });
  const [extra, setExtra] = useState<{ label: string; odMm?: number; qty?: number }>({ label: '' });
  const res = design.steps.find((s) => s.id === 'conduit')!.items.find((i) => i.id === cd.id);
  const options = [
    ...p.sections.map((s) => ({ value: `section:${s.id}`, label: s.name })),
    ...p.circuits.map((c) => ({ value: `circuit:${c.id}`, label: `${c.number} ${c.description}` })),
  ].filter((o) => !cd.contents.some((x) => `${x.kind}:${x.id}` === o.value));
  const nameOf = (x: Conduit['contents'][number]) =>
    x.kind === 'section' ? (p.sections.find((s) => s.id === x.id)?.name ?? '(deleted)') : (() => { const c = p.circuits.find((c) => c.id === x.id); return c ? `${c.number} ${c.description}` : '(deleted)'; })();

  return (
    <Card title={cd.name} actions={<Button small kind="danger" onClick={() => update({ ...p, conduits: conduits.filter((x) => x.id !== cd.id) })}>Remove</Button>}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Name">
          <TextInput value={cd.name} onChange={(v) => set({ ...cd, name: v })} />
        </Field>
        <Field label="Conduit type">
          <Select value={cd.typeId} onChange={(v) => set({ ...cd, typeId: v })} options={CONDUIT_TYPES.map((t) => ({ value: t.id, label: t.name }))} />
        </Field>
        <Field label="Nominal size">
          <Select value={cd.nominalMm} onChange={(v) => set({ ...cd, nominalMm: v })} options={CONDUIT_NOMINAL_MM.map((n) => ({ value: n as number, label: `${n} mm` }))} />
        </Field>
      </div>
      <div className="mt-3 text-sm">
        <div className="mb-1 font-medium">Cables in this conduit</div>
        <ul className="mb-2 flex flex-wrap gap-1">
          {cd.contents.map((x, i) => (
            <li key={i} className="flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs">
              {nameOf(x)}
              <button className="text-red-700" onClick={() => set({ ...cd, contents: cd.contents.filter((_, j) => j !== i) })}>
                ×
              </button>
            </li>
          ))}
          {cd.extras.map((x, i) => (
            <li key={`e${i}`} className="flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-xs">
              {x.qty} × {x.label} ({x.odMm} mm)
              <button className="text-red-700" onClick={() => set({ ...cd, extras: cd.extras.filter((_, j) => j !== i) })}>
                ×
              </button>
            </li>
          ))}
        </ul>
        {options.length > 0 && (
          <div className="max-w-sm">
            <Select
              value=""
              onChange={(v) => {
                if (!v) return;
                const [kind, id] = v.split(':') as ['circuit' | 'section', string];
                set({ ...cd, contents: [...cd.contents, { kind, id }] });
              }}
              options={[{ value: '', label: '+ Add a circuit or mains/submain…' }, ...options]}
            />
          </div>
        )}
        <div className="mt-2 grid max-w-xl grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_6rem_5rem_auto]">
          <Field label="Other cable">
            <TextInput value={extra.label} placeholder="e.g. Data cable" onChange={(v) => setExtra({ ...extra, label: v })} />
          </Field>
          <Field label="OD (mm)">
            <NumberInput value={extra.odMm} onChange={(v) => setExtra({ ...extra, odMm: v })} />
          </Field>
          <Field label="Qty">
            <NumberInput value={extra.qty} onChange={(v) => setExtra({ ...extra, qty: v })} />
          </Field>
          <Button
            onClick={() => {
              if (!extra.label.trim() || !extra.odMm) return;
              set({ ...cd, extras: [...cd.extras, { label: extra.label.trim(), odMm: extra.odMm, qty: extra.qty ?? 1 }] });
              setExtra({ label: '' });
            }}
          >
            Add
          </Button>
        </div>
      </div>
      {res && (
        <div className="mt-3">
          <ResultView result={res.result} title="Step 10 – conduit fill" onFix={applyFix} />
        </div>
      )}
    </Card>
  );
}

export function Conduits(props: ProjectProps) {
  const { project: p, update } = props;
  const conduits = p.conduits ?? [];
  const add = () =>
    update({ ...p, conduits: [...conduits, { id: newId('cd'), name: `Conduit ${conduits.length + 1}`, typeId: 'rigid_md', nominalMm: 25, contents: [], extras: [] }] });
  return (
    <div className="space-y-4">
      <Card title="Conduit fill" actions={<Button onClick={add}>Add conduit</Button>}>
        <p className="text-sm text-slate-600">
          Add each conduit run and the cables in it. Single-core circuits count each core and the earth. Circuits sharing a conduit are checked against their grouping. <RefLink calcId="calc.conduit">How it works</RefLink>
        </p>
      </Card>
      {conduits.map((cd) => (
        <ConduitCard key={cd.id} cd={cd} props={props} />
      ))}
    </div>
  );
}
