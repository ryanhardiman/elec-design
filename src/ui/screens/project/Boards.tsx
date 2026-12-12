import { useState } from 'react';
import type { Section } from '../../../engine/project';
import { DEFAULT_ROUTE, newId } from '../../../engine/project';
import { CableEditor, RouteEditor } from '../../components/CableRoute';
import { ResultView } from '../../components/ResultView';
import { Button, Card, Field, NumberInput, TextInput } from '../../components/ui';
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
    </div>
  );
}
