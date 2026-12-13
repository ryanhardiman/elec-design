import { useState } from 'react';
import type { MdOutput } from '../../../engine/calcs/md';
import type { Load, LoadKind, LoadPhase } from '../../../engine/project';
import { LOAD_KINDS, applianceCurrent, loadKind, newId } from '../../../engine/project';
import { ResultView } from '../../components/ResultView';
import { Button, Card, Field, NumberInput, Select, TextInput } from '../../components/ui';
import type { ProjectProps } from './ProjectLayout';

const PRESETS: { label: string; load: Partial<Load> & { kind: LoadKind } }[] = [
  { label: 'Lighting points', load: { kind: 'lighting', quantity: 10, description: 'Lighting points' } },
  { label: '10 A GPOs', load: { kind: 'socket10', quantity: 10, description: 'Double GPOs' } },
  { label: 'Oven 3.6 kW', load: { kind: 'oven', powerW: 3600, description: 'Oven' } },
  { label: 'Cooktop 7.4 kW', load: { kind: 'cooktop', powerW: 7400, description: 'Induction cooktop' } },
  { label: 'Heat pump HWS 1 kW', load: { kind: 'hws_heatpump', powerW: 1000, description: 'Heat pump water heater' } },
  { label: 'Ducted AC 5 kW input', load: { kind: 'ac', powerW: 5000, description: 'Ducted reverse cycle' } },
  { label: 'Split AC 1.5 kW input', load: { kind: 'ac', powerW: 1500, description: 'Split system' } },
  { label: 'EV charger 7.4 kW', load: { kind: 'ev', powerW: 7400, currentA: 32, description: 'EV charger' } },
  { label: 'Pool pump 1.1 kW', load: { kind: 'pool', powerW: 1100, description: 'Pool pump' } },
];

function LoadRow({ l, onChange, onDelete, props }: { l: Load; onChange: (l: Load) => void; onDelete: () => void; props: ProjectProps }) {
  const p = props.project;
  const k = loadKind(l.kind);
  const phaseOpts: { value: LoadPhase; label: string }[] =
    p.supply.phases === 3
      ? [
          { value: 'L1', label: 'L1' },
          { value: 'L2', label: 'L2' },
          { value: 'L3', label: 'L3' },
          { value: '3P', label: '3 phase' },
        ]
      : [{ value: 'L1', label: 'Single phase' }];
  return (
    <div className="grid grid-cols-2 gap-2 border-t border-slate-100 py-3 sm:grid-cols-4 lg:grid-cols-8">
      <Field label="Type">
        <Select value={l.kind} onChange={(v) => onChange({ ...l, kind: v })} options={LOAD_KINDS.map((x) => ({ value: x.id, label: x.name }))} />
      </Field>
      <div className="col-span-2 sm:col-span-1 lg:col-span-2">
        <Field label="Description">
          <TextInput value={l.description} onChange={(v) => onChange({ ...l, description: v })} />
        </Field>
      </div>
      <Field label="Room">
        <Select value={l.roomId ?? ''} onChange={(v) => onChange({ ...l, roomId: v || undefined })} options={[{ value: '', label: '—' }, ...p.rooms.map((r) => ({ value: r.id, label: r.name }))]} />
      </Field>
      <Field label={k.points ? 'Points' : 'Quantity'}>
        <NumberInput value={l.quantity} min={0} onChange={(v) => onChange({ ...l, quantity: v ?? 0 })} />
      </Field>
      {!k.points && (
        <>
          <Field label="Power each (W)">
            <NumberInput value={l.powerW} onChange={(v) => onChange({ ...l, powerW: v })} />
          </Field>
          <Field label="Current each (A)" hint={l.currentA == null ? `calc: ${applianceCurrent(l).toFixed(2)} A` : 'overrides power'}>
            <NumberInput value={l.currentA} onChange={(v) => onChange({ ...l, currentA: v })} />
          </Field>
        </>
      )}
      <Field label="Phase">
        <Select value={l.phase} onChange={(v) => onChange({ ...l, phase: v })} options={phaseOpts} />
      </Field>
      <Field label="Circuit">
        <Select
          value={l.circuitId ?? ''}
          onChange={(v) => onChange({ ...l, circuitId: v || undefined })}
          options={[{ value: '', label: 'Not assigned' }, ...p.circuits.map((c) => ({ value: c.id, label: `${c.number} ${c.description}` }))]}
        />
      </Field>
      {l.kind === 'ev' && (
        <Field label="DLM allowance (A)" hint="Only if load management is commissioned">
          <NumberInput value={l.dlmAllowanceA} onChange={(v) => onChange({ ...l, dlmAllowanceA: v })} />
        </Field>
      )}
      {(l.kind === 'hws_storage' || l.kind === 'hws_heatpump' || l.kind === 'hws_instant') && (
        <>
          <Field label="Boost element (W)" hint="Blank if none">
            <NumberInput value={l.boostW} onChange={(v) => onChange({ ...l, boostW: v })} />
          </Field>
          <Field label="Boost runs with main?">
            <Select value={l.boostSimultaneous ? 'yes' : 'no'} onChange={(v) => onChange({ ...l, boostSimultaneous: v === 'yes' })} options={[{ value: 'no', label: 'No – one or the other' }, { value: 'yes', label: 'Yes – together' }]} />
          </Field>
          <Field label="Controlled load (off-peak)">
            <Select value={l.controlledLoad ? 'yes' : 'no'} onChange={(v) => onChange({ ...l, controlledLoad: v === 'yes' })} options={[{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }]} />
          </Field>
        </>
      )}
      <div className="flex items-end">
        <Button small kind="danger" onClick={onDelete}>
          Remove
        </Button>
      </div>
    </div>
  );
}

export function Loads(props: ProjectProps) {
  const { project: p, update, design, applyFix } = props;
  const [view, setView] = useState<'room' | 'group'>('room');
  const [roomName, setRoomName] = useState('');

  const add = (partial: Partial<Load> & { kind: LoadKind }, roomId?: string) =>
    update({ ...p, loads: [...p.loads, { id: newId('ld'), description: '', quantity: 1, phase: 'L1', roomId, ...partial }] });
  const change = (l: Load) => update({ ...p, loads: p.loads.map((x) => (x.id === l.id ? l : x)) });
  const remove = (id: string) => update({ ...p, loads: p.loads.filter((x) => x.id !== id) });

  const mdItem = design.steps[0].items[0];
  const md = mdItem.result.outputs as MdOutput;

  const groups: { id: string | undefined; name: string }[] = [...p.rooms.map((r) => ({ id: r.id as string | undefined, name: r.name })), { id: undefined, name: 'No room / whole house' }];

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Button kind={view === 'room' ? 'primary' : 'secondary'} onClick={() => setView('room')}>
          By room
        </Button>
        <Button kind={view === 'group' ? 'primary' : 'secondary'} onClick={() => setView('group')}>
          By load group
        </Button>
      </div>

      {view === 'room' ? (
        <>
          <Card title="Quick add">
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((pr) => (
                <Button key={pr.label} small onClick={() => add(pr.load)}>
                  + {pr.label}
                </Button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input className="flex-1 rounded-md border border-slate-300 px-2 py-1.5 text-sm" placeholder="New room name, e.g. Kitchen" value={roomName} onChange={(e) => setRoomName(e.target.value)} />
              <Button
                onClick={() => {
                  if (!roomName.trim()) return;
                  update({ ...p, rooms: [...p.rooms, { id: newId('rm'), name: roomName.trim() }] });
                  setRoomName('');
                }}
              >
                Add room
              </Button>
            </div>
          </Card>
          {groups.map((g) => {
            const ls = p.loads.filter((l) => (l.roomId ?? undefined) === g.id);
            if (!g.id && !ls.length && p.rooms.length) return null;
            return (
              <Card
                key={g.id ?? 'none'}
                title={`${g.name} (${ls.length})`}
                actions={
                  <>
                    <Button small onClick={() => add({ kind: 'lighting', quantity: 1, description: 'Lighting' }, g.id)}>
                      + Light
                    </Button>
                    <Button small onClick={() => add({ kind: 'socket10', quantity: 1, description: 'GPO' }, g.id)}>
                      + GPO
                    </Button>
                    <Button small onClick={() => add({ kind: 'other_fixed', description: 'Appliance' }, g.id)}>
                      + Appliance
                    </Button>
                    {g.id && (
                      <Button small kind="danger" onClick={() => update({ ...p, rooms: p.rooms.filter((r) => r.id !== g.id), loads: p.loads.map((l) => (l.roomId === g.id ? { ...l, roomId: undefined } : l)) })}>
                        Remove room
                      </Button>
                    )}
                  </>
                }
              >
                {ls.length === 0 ? <p className="text-sm text-slate-500">No loads.</p> : ls.map((l) => <LoadRow key={l.id} l={l} props={props} onChange={change} onDelete={() => remove(l.id)} />)}
              </Card>
            );
          })}
        </>
      ) : (
        <Card title="Load groups (Appendix C)">
          {md.phases.length === 0 ? (
            <p className="text-sm text-slate-600">Maximum demand could not be calculated yet – see the working below.</p>
          ) : (
            md.phases.map((ph) => (
              <div key={ph.phase} className="mb-4 overflow-x-auto">
                {p.supply.phases === 3 && <h3 className="mb-1 font-semibold">Phase {ph.phase}</h3>}
                <table className="w-full text-left text-sm">
                  <thead className="text-xs text-slate-500">
                    <tr>
                      <th className="py-1">Group</th>
                      <th>Loads</th>
                      <th className="text-right">Points</th>
                      <th className="text-right">Connected (A)</th>
                      <th className="text-right">Allowance (A)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ph.groups.map((g, i) => (
                      <tr key={i} className="border-t border-slate-100 align-top">
                        <td className="py-1 pr-2">{g.groupName}</td>
                        <td className="pr-2 text-xs text-slate-600">{g.loads.join(', ')}</td>
                        <td className="text-right">{g.points || ''}</td>
                        <td className="text-right font-mono">{g.iConnA.toFixed(2)}</td>
                        <td className="text-right font-mono">{g.allowanceA.toFixed(2)}</td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-slate-300 font-semibold">
                      <td colSpan={4} className="py-1">
                        Maximum demand
                      </td>
                      <td className="text-right font-mono">{ph.totalA.toFixed(2)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ))
          )}
          <ResultView result={mdItem.result} onFix={applyFix} title="Working – maximum demand" />
        </Card>
      )}
      {props.design.steps
        .find((st) => st.id === 'phase')!
        .items.map((i) => (
          <ResultView key={i.id} result={i.result} onFix={applyFix} title="Step 13 – phase balance" />
        ))}
    </div>
  );
}
