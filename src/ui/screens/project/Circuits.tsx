import { DEVICE_RATINGS_A, RCD_TYPES } from '../../../data/catalogue';
import type { Circuit } from '../../../engine/project';
import { DEFAULT_ROUTE, loadKind, newId } from '../../../engine/project';
import { CableEditor, RouteEditor } from '../../components/CableRoute';
import { ResultView } from '../../components/ResultView';
import { Button, Card, Field, NumberInput, Select, TextInput } from '../../components/ui';
import type { ProjectProps } from './ProjectLayout';

function CircuitCard({ c, props }: { c: Circuit; props: ProjectProps }) {
  const { project: p, update, design, applyFix } = props;
  const set = (next: Circuit) => update({ ...p, circuits: p.circuits.map((x) => (x.id === c.id ? next : x)) });
  const loads = p.loads.filter((l) => l.circuitId === c.id);
  const unassigned = p.loads.filter((l) => !l.circuitId);
  const cableRes = design.steps.find((s) => s.id === 'cables')!.items.find((i) => i.id === c.id);
  const vdRes = design.steps.find((s) => s.id === 'vd')!.items.find((i) => i.id === c.id);
  const efliRes = design.steps.find((s) => s.id === 'efli')!.items.find((i) => i.id === c.id);
  const out = design.circuits[c.id];

  return (
    <details className="rounded-lg border border-slate-200 bg-white">
      <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-3 py-2">
        <span>
          <b>{c.number}</b> {c.description}{' '}
          <span className="text-xs text-slate-500">
            · {c.device.ratingA} A {c.device.curve} · {c.cable.sizeMm2} mm² · {c.route.lengthM} m
          </span>
        </span>
        <span className="flex gap-1 text-xs">
          {[cableRes?.result, vdRes?.result, efliRes?.result].map((r, i) =>
            r ? (
              <span key={i} className={`rounded px-1.5 py-0.5 font-semibold ${r.ok === false ? 'bg-red-600 text-white' : r.ok === null ? 'bg-slate-200' : r.flags.some((f) => f.severity === 'warn') ? 'bg-amber-100 text-amber-800' : 'bg-green-100 text-green-800'}`}>
                {['Cable', 'VD', 'Z_s'][i]} {r.ok === false ? '✗' : r.ok === null ? '?' : '✓'}
              </span>
            ) : null,
          )}
          {out?.rcd && <span className={`rounded px-1.5 py-0.5 ${out.rcd === 'none' ? 'bg-slate-200' : 'bg-blue-50 text-blue-900'}`}>RCD {out.rcd === 'none' ? '—' : '✓'}</span>}
          {out?.runningPct != null && <span className="rounded bg-slate-100 px-1.5 py-0.5">{out.runningPct.toFixed(2)} %</span>}
        </span>
      </summary>
      <div className="space-y-3 border-t border-slate-100 p-3">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Field label="Number">
            <TextInput value={c.number} onChange={(v) => set({ ...c, number: v })} />
          </Field>
          <Field label="Description">
            <TextInput value={c.description} onChange={(v) => set({ ...c, description: v })} />
          </Field>
          <Field label="Board">
            <Select value={c.boardId} onChange={(v) => set({ ...c, boardId: v })} options={p.boards.map((b) => ({ value: b.id, label: b.name }))} />
          </Field>
          {p.supply.phases === 3 && (
            <Field label="Phase">
              <Select value={c.phase} onChange={(v) => update({ ...p, circuits: p.circuits.map((x) => (x.id === c.id ? { ...c, phase: v } : x)), loads: p.loads.map((l) => (l.circuitId === c.id && l.phase !== '3P' ? { ...l, phase: v } : l)) })} options={(['L1', 'L2', 'L3'] as const).map((x) => ({ value: x, label: x }))} />
            </Field>
          )}
          <Field label="Device">
            <Select value={c.device.type} onChange={(v) => set({ ...c, device: { ...c.device, type: v } })} options={(['RCBO', 'MCB', 'fuse'] as const).map((x) => ({ value: x, label: x }))} />
          </Field>
          <Field label="Curve">
            <Select value={c.device.curve} onChange={(v) => set({ ...c, device: { ...c.device, curve: v } })} options={(['B', 'C', 'D'] as const).map((x) => ({ value: x, label: x }))} />
          </Field>
          <Field label="Rating I_N (A)">
            <Select value={c.device.ratingA} onChange={(v) => set({ ...c, device: { ...c.device, ratingA: v } })} options={DEVICE_RATINGS_A.map((x) => ({ value: x as number, label: `${x} A` }))} />
          </Field>
          <Field label="Short-circuit rating (kA)" hint="Blank = 6 kA assumed">
            <NumberInput value={c.device.breakingkA} onChange={(v) => set({ ...c, device: { ...c.device, breakingkA: v } })} />
          </Field>
          <Field label="Let-through I²t (A²s)" hint="Optional, from the manufacturer">
            <NumberInput value={c.device.letThroughA2s} onChange={(v) => set({ ...c, device: { ...c.device, letThroughA2s: v } })} />
          </Field>
          {c.device.type === 'RCBO' ? (
            <>
              <Field label="RCBO I_Δn (mA)">
                <NumberInput value={c.device.idnmA} onChange={(v) => set({ ...c, device: { ...c.device, idnmA: v } })} />
              </Field>
              <Field label="RCD type">
                <Select
                  value={c.device.rcdType ?? ''}
                  onChange={(v) => set({ ...c, device: { ...c.device, rcdType: (v || undefined) as Circuit['device']['rcdType'] } })}
                  options={[{ value: '', label: 'Not stated' }, ...RCD_TYPES.map((t) => ({ value: t, label: `Type ${t}` }))]}
                />
              </Field>
            </>
          ) : (
            <Field label="Protected by RCD" hint="Add RCDs on the Boards tab">
              <Select
                value={c.rcdId ?? ''}
                onChange={(v) => set({ ...c, rcdId: v || undefined })}
                options={[{ value: '', label: 'None' }, ...(p.rcds ?? []).filter((r) => r.boardId === c.boardId).map((r) => ({ value: r.id, label: `${r.name} (${r.idnmA} mA)` }))]}
              />
            </Field>
          )}
          <CableEditor cable={c.cable} onChange={(cable) => set({ ...c, cable })} />
          <RouteEditor route={c.route} onChange={(route) => set({ ...c, route })} />
          <Field label="Design current override (A)" hint={`Calculated: ${out?.designA?.toFixed(2) ?? '—'} A`}>
            <NumberInput value={c.designCurrentOverrideA} onChange={(v) => set({ ...c, designCurrentOverrideA: v })} />
          </Field>
          <Field label="VD load model">
            <Select
              value={c.loadModel ?? ''}
              onChange={(v) => set({ ...c, loadModel: (v || undefined) as Circuit['loadModel'] })}
              options={[
                { value: '', label: 'Project default' },
                { value: 'end', label: 'Load at end' },
                { value: 'distributed', label: 'Distributed' },
              ]}
            />
          </Field>
        </div>

        <div className="text-sm">
          <div className="mb-1 font-medium">Loads on this circuit</div>
          {loads.length === 0 && <p className="text-xs text-slate-500">None assigned.</p>}
          <ul className="flex flex-wrap gap-1">
            {loads.map((l) => (
              <li key={l.id} className="flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs">
                {l.description || loadKind(l.kind).name} × {l.quantity}
                <button className="text-red-700" title="Unassign" onClick={() => update({ ...p, loads: p.loads.map((x) => (x.id === l.id ? { ...x, circuitId: undefined } : x)) })}>
                  ×
                </button>
              </li>
            ))}
          </ul>
          {unassigned.length > 0 && (
            <div className="mt-2 max-w-sm">
              <Select
                value=""
                onChange={(v) => v && update({ ...p, loads: p.loads.map((x) => (x.id === v ? { ...x, circuitId: c.id } : x)) })}
                options={[{ value: '', label: '+ Assign an unassigned load…' }, ...unassigned.map((l) => ({ value: l.id, label: `${l.description || loadKind(l.kind).name} × ${l.quantity}` }))]}
              />
            </div>
          )}
        </div>

        {cableRes && <ResultView result={cableRes.result} title="Step 4 – cable sizing" onFix={applyFix} />}
        {vdRes && <ResultView result={vdRes.result} title="Step 5 – voltage drop" onFix={applyFix} />}
        {efliRes && <ResultView result={efliRes.result} title="Step 6 – earth fault loop impedance" onFix={applyFix} />}

        <div className="flex gap-2">
          <Button small onClick={() => update({ ...p, circuits: [...p.circuits, { ...structuredClone(c), id: newId('c'), number: `${c.number}a`, description: `${c.description} (copy)` }] })}>
            Duplicate
          </Button>
          <Button
            small
            kind="danger"
            onClick={() => confirm(`Delete circuit ${c.number}?`) && update({ ...p, circuits: p.circuits.filter((x) => x.id !== c.id), loads: p.loads.map((l) => (l.circuitId === c.id ? { ...l, circuitId: undefined } : l)) })}
          >
            Delete
          </Button>
        </div>
      </div>
    </details>
  );
}

export function Circuits(props: ProjectProps) {
  const { project: p, update } = props;
  const add = (boardId: string) => {
    const n = p.circuits.filter((c) => c.boardId === boardId).length + 1;
    const c: Circuit = {
      id: newId('c'),
      boardId,
      number: boardId === 'msb' ? String(n) : `${p.boards.find((b) => b.id === boardId)?.name.replace(/\W/g, '').slice(-1) ?? 'S'}${n}`,
      description: 'New circuit',
      device: { type: 'RCBO', curve: 'C', ratingA: 20, idnmA: 30 },
      cable: { typeId: 'TPS_V90', sizeMm2: 2.5 },
      route: { ...DEFAULT_ROUTE },
      phase: 'L1',
    };
    update({ ...p, circuits: [...p.circuits, c] });
  };
  return (
    <div className="space-y-4">
      {p.boards.map((b) => (
        <Card key={b.id} title={`${b.name} circuits`} actions={<Button onClick={() => add(b.id)}>Add circuit</Button>}>
          <div className="space-y-2">
            {p.circuits
              .filter((c) => c.boardId === b.id)
              .map((c) => (
                <CircuitCard key={c.id} c={c} props={props} />
              ))}
          </div>
        </Card>
      ))}
    </div>
  );
}
