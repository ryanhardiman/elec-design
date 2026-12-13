import { NCC_CONTROLS, NCC_ZONES } from '../../../data/catalogue';
import type { LightingZone, Luminaire } from '../../../engine/project';
import { newId } from '../../../engine/project';
import { ResultView } from '../../components/ResultView';
import { Button, Card, Field, NumberInput, RefLink, Select, TextInput } from '../../components/ui';
import type { ProjectProps } from './ProjectLayout';

export function Lighting({ project: p, update, design, applyFix }: ProjectProps) {
  const lighting = p.lighting ?? { zones: [], luminaires: [] };
  const save = (l: typeof lighting) => update({ ...p, lighting: l });
  const setZone = (z: LightingZone) => save({ ...lighting, zones: lighting.zones.map((x) => (x.id === z.id ? z : x)) });
  const setLum = (l: Luminaire) => save({ ...lighting, luminaires: lighting.luminaires.map((x) => (x.id === l.id ? l : x)) });
  const res = design.steps.find((s) => s.id === 'ncc')!.items[0];

  return (
    <div className="space-y-4">
      <Card
        title="Zones and floor areas"
        actions={
          <Button small onClick={() => save({ ...lighting, zones: [...lighting.zones, { id: newId('z'), name: 'New zone', kind: 'interior', areaM2: 0 }] })}>
            Add zone
          </Button>
        }
      >
        <p className="mb-2 text-xs text-slate-600">
          Interior, verandah/alfresco and garage areas are checked separately. Don't count the garage in the interior area. <RefLink calcId="calc.ncc-lighting">How it works</RefLink>
        </p>
        <ul className="space-y-2">
          {lighting.zones.map((z) => (
            <li key={z.id} className="grid grid-cols-2 items-end gap-2 sm:grid-cols-[1fr_1fr_8rem_auto]">
              <Field label="Name">
                <TextInput value={z.name} onChange={(v) => setZone({ ...z, name: v })} />
              </Field>
              <Field label="Zone">
                <Select value={z.kind} onChange={(v) => setZone({ ...z, kind: v })} options={NCC_ZONES.map((k) => ({ value: k.id, label: k.name }))} />
              </Field>
              <Field label="Area (m²)">
                <NumberInput value={z.areaM2} onChange={(v) => setZone({ ...z, areaM2: v ?? 0 })} />
              </Field>
              <Button small kind="danger" onClick={() => save({ zones: lighting.zones.filter((x) => x.id !== z.id), luminaires: lighting.luminaires.filter((l) => l.zoneId !== z.id) })}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      </Card>

      <Card
        title="Luminaire schedule"
        actions={
          lighting.zones.length > 0 && (
            <Button small onClick={() => save({ ...lighting, luminaires: [...lighting.luminaires, { id: newId('lu'), zoneId: lighting.zones[0].id, description: 'LED downlight', qty: 1, watts: 8 }] })}>
              Add luminaire
            </Button>
          )
        }
      >
        {!lighting.zones.length && <p className="text-sm text-slate-500">Add a zone first.</p>}
        <ul className="space-y-2">
          {lighting.luminaires.map((l) => (
            <li key={l.id} className="grid grid-cols-2 items-end gap-2 border-b border-slate-100 pb-2 sm:grid-cols-[1.5fr_1fr_5rem_6rem_1fr_auto]">
              <Field label="Description">
                <TextInput value={l.description} onChange={(v) => setLum({ ...l, description: v })} />
              </Field>
              <Field label="Zone">
                <Select value={l.zoneId} onChange={(v) => setLum({ ...l, zoneId: v })} options={lighting.zones.map((z) => ({ value: z.id, label: z.name }))} />
              </Field>
              <Field label="Qty">
                <NumberInput value={l.qty} onChange={(v) => setLum({ ...l, qty: v ?? 0 })} />
              </Field>
              <Field label="W each" hint="incl. driver">
                <NumberInput value={l.watts} onChange={(v) => setLum({ ...l, watts: v ?? 0 })} />
              </Field>
              <Field label="Control">
                <Select value={l.control ?? ''} onChange={(v) => setLum({ ...l, control: v || undefined })} options={[{ value: '', label: 'None' }, ...NCC_CONTROLS.map((c) => ({ value: c.id, label: c.name }))]} />
              </Field>
              <Button small kind="danger" onClick={() => save({ ...lighting, luminaires: lighting.luminaires.filter((x) => x.id !== l.id) })}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      </Card>
      {res && <ResultView result={res.result} title="Step 11 – NCC lighting power density" onFix={applyFix} />}
    </div>
  );
}
