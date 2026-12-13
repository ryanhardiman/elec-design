import { useState } from 'react';
import type { Rcd, Section } from '../../../engine/project';
import { RCD_TYPES } from '../../../data/catalogue';
import { DEFAULT_ROUTE, newId } from '../../../engine/project';
import { CableEditor, RouteEditor } from '../../components/CableRoute';
import { ResultView } from '../../components/ResultView';
import { Button, Card, Field, NumberInput, Select, TextInput } from '../../components/ui';
import type { ProjectProps } from './ProjectLayout';

export function Boards({ project: p, update, design, applyFix }: ProjectProps) {
  const [name, setName] = useState('');
  const setSection = (s: Section) => update({ ...p, sections: p.sections.map((x) => (x.id === s.id ? s : x)) });
  const addBoard = () => {
    if (!name.trim()) return;
    const id = newId('db');
    update({
      ...p,
      boards: [...p.boards, { id, name: name.trim(), location: '' }],
      sections: [
        ...p.sections,
        { id: newId('sm'), kind: 'submain', name: `Submain to ${name.trim()}`, fromBoardId: 'msb', toBoardId: id, cable: { typeId: 'MC_X90', sizeMm2: 10 }, route: { ...DEFAULT_ROUTE, method: 'enclosed_air', lengthM: 15 }, deviceRatingA: 40 },
      ],
    });
    setName('');
  };
  const removeBoard = (id: string) => {
    if (p.circuits.some((c) => c.boardId === id)) return alert('Move or delete the circuits on this board first.');
    update({ ...p, boards: p.boards.filter((b) => b.id !== id), sections: p.sections.filter((s) => s.toBoardId !== id) });
  };
  const mainsItems = design.steps.find((s) => s.id === 'mains')!.items;
  const stepItems = (id: string) => design.steps.find((s) => s.id === id)!.items;
  const ms = p.mainSwitch ?? { ratingA: 100, shortCircuitkA: 6 };
  const earthing = p.earthing ?? { bondedParts: [] };
  const [part, setPart] = useState('');
  const rcds = p.rcds ?? [];
  const setRcd = (r: Rcd) => update({ ...p, rcds: rcds.map((x) => (x.id === r.id ? r : x)) });

  return (
    <div className="space-y-4">
      <Card title="Switchboards">
        <ul className="mb-3 divide-y divide-slate-100 text-sm">
          {p.boards.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center gap-2 py-2">
              <div className="w-28">
                <TextInput value={b.name} onChange={(v) => update({ ...p, boards: p.boards.map((x) => (x.id === b.id ? { ...x, name: v } : x)) })} />
              </div>
              <div className="min-w-40 flex-1">
                <TextInput value={b.location} placeholder="Location" onChange={(v) => update({ ...p, boards: p.boards.map((x) => (x.id === b.id ? { ...x, location: v } : x)) })} />
              </div>
              <span className="text-xs text-slate-500">{p.circuits.filter((c) => c.boardId === b.id).length} circuits</span>
              {b.id !== 'msb' && (
                <Button small kind="danger" onClick={() => removeBoard(b.id)}>
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
        <div className="flex gap-2">
          <input className="flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm" placeholder="New sub-board name, e.g. DB-G" value={name} onChange={(e) => setName(e.target.value)} />
          <Button onClick={addBoard}>Add sub-board</Button>
        </div>
      </Card>

      {p.sections.map((s) => (
        <Card key={s.id} title={s.name}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            <Field label="Name">
              <TextInput value={s.name} onChange={(v) => setSection({ ...s, name: v })} />
            </Field>
            <CableEditor cable={s.cable} onChange={(c) => setSection({ ...s, cable: c })} />
            <RouteEditor route={s.route} onChange={(r) => setSection({ ...s, route: r })} />
            {s.kind === 'submain' && (
              <Field label="Protective device (A)">
                <NumberInput value={s.deviceRatingA} onChange={(v) => setSection({ ...s, deviceRatingA: v })} />
              </Field>
            )}
            <Field label="Design current override (A)" hint={s.kind === 'consumer_mains' ? 'Blank = maximum demand' : 'Blank = MD of loads on the sub-board'}>
              <NumberInput value={s.designCurrentOverrideA} onChange={(v) => setSection({ ...s, designCurrentOverrideA: v })} />
            </Field>
          </div>
          <div className="mt-3 space-y-2">
            {mainsItems
              .filter((i) => i.id === s.id || i.id === `${s.id}-md`)
              .map((i) => (
                <ResultView key={i.id} result={i.result} title={i.label} onFix={applyFix} />
              ))}
          </div>
        </Card>
      ))}
      <Card title="Main switch">
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <Field label="Rating (A)">
            <NumberInput value={ms.ratingA} onChange={(v) => update({ ...p, mainSwitch: { ...ms, ratingA: v ?? 0 } })} />
          </Field>
          <Field label="Short-circuit rating (kA)">
            <NumberInput value={ms.shortCircuitkA} onChange={(v) => update({ ...p, mainSwitch: { ...ms, shortCircuitkA: v } })} />
          </Field>
        </div>
        <div className="mt-3 space-y-2">
          {stepItems('protection').map((i) => (
            <ResultView key={i.id} result={i.result} title={`Step 3 – ${i.label}`} onFix={applyFix} />
          ))}
        </div>
      </Card>

      <Card title="Shared RCDs" actions={<Button small onClick={() => update({ ...p, rcds: [...rcds, { id: newId('rcd'), boardId: 'msb', name: `RCD${rcds.length + 1}`, ratingA: 40, idnmA: 30, type: 'A' }] })}>Add RCD</Button>}>
        <p className="mb-2 text-xs text-slate-600">Only needed for MCB circuits. RCBO circuits carry their own RCD. Assign MCB circuits to an RCD on the Circuits tab.</p>
        <ul className="space-y-2">
          {rcds.map((r) => (
            <li key={r.id} className="grid grid-cols-2 items-end gap-2 rounded border border-slate-100 p-2 sm:grid-cols-6">
              <Field label="Name">
                <TextInput value={r.name} onChange={(v) => setRcd({ ...r, name: v })} />
              </Field>
              <Field label="Board">
                <Select value={r.boardId} onChange={(v) => setRcd({ ...r, boardId: v })} options={p.boards.map((b) => ({ value: b.id, label: b.name }))} />
              </Field>
              <Field label="Rating (A)">
                <NumberInput value={r.ratingA} onChange={(v) => setRcd({ ...r, ratingA: v ?? 0 })} />
              </Field>
              <Field label="I_Δn (mA)">
                <NumberInput value={r.idnmA} onChange={(v) => setRcd({ ...r, idnmA: v ?? 0 })} />
              </Field>
              <Field label="Type">
                <Select value={r.type} onChange={(v) => setRcd({ ...r, type: v })} options={RCD_TYPES.map((t) => ({ value: t, label: `Type ${t}` }))} />
              </Field>
              <div className="flex items-center gap-2 pb-1 text-xs text-slate-500">
                {p.circuits.filter((c) => c.rcdId === r.id && c.device.type !== 'RCBO').length} circuits
                <Button small kind="danger" onClick={() => update({ ...p, rcds: rcds.filter((x) => x.id !== r.id), circuits: p.circuits.map((c) => (c.rcdId === r.id ? { ...c, rcdId: undefined } : c)) })}>
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3 space-y-2">
          {stepItems('rcd').map((i) => (
            <ResultView key={i.id} result={i.result} title={`Step 9 – ${i.label}`} onFix={applyFix} />
          ))}
        </div>
      </Card>

      <Card title="Fault current at each board">
        <div className="space-y-2">
          {stepItems('pfc').map((i) => (
            <ResultView key={i.id} result={i.result} title={`Step 7 – ${i.label}${design.boards[i.id]?.ipfA != null ? ` (${(design.boards[i.id].ipfA! / 1000).toFixed(2)} kA)` : ''}`} onFix={applyFix} />
          ))}
        </div>
      </Card>

      <Card title="Earthing and bonding">
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          <Field label="Main earthing conductor (mm²)" hint="Blank = required size">
            <NumberInput value={earthing.mecMm2} onChange={(v) => update({ ...p, earthing: { ...earthing, mecMm2: v } })} />
          </Field>
          <Field label="Bonding conductor (mm²)" hint="Blank = minimum size">
            <NumberInput value={earthing.bondMm2} onChange={(v) => update({ ...p, earthing: { ...earthing, bondMm2: v } })} />
          </Field>
        </div>
        <div className="mt-3 text-sm">
          <div className="mb-1 font-medium">Parts to bond</div>
          <ul className="mb-2 flex flex-wrap gap-1">
            {(earthing.bondedParts ?? []).map((x, i) => (
              <li key={i} className="flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs">
                {x}
                <button className="text-red-700" onClick={() => update({ ...p, earthing: { ...earthing, bondedParts: (earthing.bondedParts ?? []).filter((_, j) => j !== i) } })}>
                  ×
                </button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2 sm:max-w-md">
            <input className="flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm" placeholder="e.g. Metallic water pipe" value={part} onChange={(e) => setPart(e.target.value)} />
            <Button
              onClick={() => {
                if (!part.trim()) return;
                update({ ...p, earthing: { ...earthing, bondedParts: [...(earthing.bondedParts ?? []), part.trim()] } });
                setPart('');
              }}
            >
              Add
            </Button>
          </div>
        </div>
        <div className="mt-3 space-y-2">
          {stepItems('earthing').map((i) => (
            <ResultView key={i.id} result={i.result} title={`Step 8 – ${i.label}`} onFix={applyFix} />
          ))}
        </div>
      </Card>
    </div>
  );
}
