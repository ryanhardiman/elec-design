import { STANDARDS } from '../../../data/tables';
import { JURISDICTIONS, jurisdiction, type StateId } from '../../../data/jurisdictions';
import { Card, Field, NumberInput, Select, TextInput } from '../../components/ui';
import type { ProjectProps } from './ProjectLayout';

export function Setup({ project: p, update }: ProjectProps) {
  const set = (patch: Partial<typeof p>) => update({ ...p, ...patch });
  const j = jurisdiction(p.site.state);
  const setState = (state: StateId) => {
    const next = jurisdiction(state);
    const keep = next.distributors.some((d) => d.id === p.distributorId);
    update({ ...p, site: { ...p.site, state }, distributorId: keep ? p.distributorId : next.distributors[0].id });
  };
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Project and client">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Project name">
            <TextInput value={p.name} onChange={(v) => set({ name: v })} />
          </Field>
          <Field label="Client name">
            <TextInput value={p.client.name} onChange={(v) => set({ client: { ...p.client, name: v } })} />
          </Field>
          <Field label="Client contact">
            <TextInput value={p.client.contact ?? ''} onChange={(v) => set({ client: { ...p.client, contact: v } })} />
          </Field>
          <Field label="Street address">
            <TextInput value={p.site.address} onChange={(v) => set({ site: { ...p.site, address: v } })} />
          </Field>
          <Field label="Suburb">
            <TextInput value={p.site.suburb} onChange={(v) => set({ site: { ...p.site, suburb: v } })} />
          </Field>
          <Field label="Postcode">
            <TextInput value={p.site.postcode} onChange={(v) => set({ site: { ...p.site, postcode: v } })} />
          </Field>
        </div>
      </Card>

      <Card title="Supply">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="State">
            <Select value={p.site.state} onChange={setState} options={JURISDICTIONS.map((x) => ({ value: x.id, label: x.status === 'template' ? `${x.name} (template)` : x.name }))} />
          </Field>
          <Field label="Distributor">
            <Select value={p.distributorId} onChange={(v) => set({ distributorId: v })} options={j.distributors.map((d) => ({ value: d.id, label: d.name }))} />
          </Field>
          {j.status === 'template' && (
            <p className="rounded bg-amber-50 p-2 text-sm text-amber-900 sm:col-span-2">
              {j.name} is a template: its rule and distributor tables start empty and its state-specific requirements have not been reviewed. Supply checks show as incomplete until you enter values from the current {j.sirName}.
            </p>
          )}
          <Field label="Supply type">
            <Select value={p.supply.phases} onChange={(v) => set({ supply: { ...p.supply, phases: v } })} options={[{ value: 1, label: 'Single phase' }, { value: 3, label: 'Three phase' }]} />
          </Field>
          <Field label="Service">
            <Select
              value={p.supply.service}
              onChange={(v) => set({ supply: { ...p.supply, service: v, pointOfSupply: v === 'overhead' ? 'attachment' : 'pit' } })}
              options={[
                { value: 'overhead', label: 'Overhead' },
                { value: 'underground', label: 'Underground' },
              ]}
            />
          </Field>
          <Field label="Point of supply">
            <Select
              value={p.supply.pointOfSupply}
              onChange={(v) => set({ supply: { ...p.supply, pointOfSupply: v } })}
              options={[
                { value: 'attachment', label: 'Point of attachment on the building' },
                { value: 'pit', label: 'Distributor pit' },
                { value: 'pole', label: 'Pole' },
                { value: 'other', label: 'Other' },
              ]}
            />
          </Field>
          <Field label="Main switchboard">
            <Select
              value={p.supply.msbLocation}
              onChange={(v) => set({ supply: { ...p.supply, msbLocation: v } })}
              options={[
                { value: 'external_wall_meter_panel', label: 'Meter panel / MSB on external wall' },
                { value: 'other', label: 'Other location' },
              ]}
            />
          </Field>
        </div>
        <h3 className="mb-2 mt-4 text-sm font-semibold">Site values from the distributor (blank = distributor default from Standards data)</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Fault level at point of supply (kA)">
            <NumberInput value={p.supply.faultLevelkA} onChange={(v) => set({ supply: { ...p.supply, faultLevelkA: v } })} />
          </Field>
          <Field label="Source X/R ratio" hint="Blank and no distributor value = treated as purely reactive (conservative)">
            <NumberInput value={p.supply.xOverR} onChange={(v) => set({ supply: { ...p.supply, xOverR: v } })} />
          </Field>
          <Field label="External loop impedance Z_ext (Ω)" hint="Declared by the distributor or measured">
            <NumberInput value={p.supply.zExtOhm} onChange={(v) => set({ supply: { ...p.supply, zExtOhm: v } })} />
          </Field>
          <Field label="Service fuse (A)">
            <NumberInput value={p.supply.serviceFuseA} onChange={(v) => set({ supply: { ...p.supply, serviceFuseA: v } })} />
          </Field>
        </div>
      </Card>

      <Card title="Design settings">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="VD share – consumer mains (%)">
            <NumberInput value={p.settings.vdSplit.mains} onChange={(v) => set({ settings: { ...p.settings, vdSplit: { ...p.settings.vdSplit, mains: v ?? 0 } } })} />
          </Field>
          <Field label="VD share – submains (%)">
            <NumberInput value={p.settings.vdSplit.submains} onChange={(v) => set({ settings: { ...p.settings, vdSplit: { ...p.settings.vdSplit, submains: v ?? 0 } } })} />
          </Field>
          <Field label="VD share – final subcircuits (%)">
            <NumberInput value={p.settings.vdSplit.final} onChange={(v) => set({ settings: { ...p.settings, vdSplit: { ...p.settings.vdSplit, final: v ?? 0 } } })} />
          </Field>
          <Field label="Socket-outlet circuit VD" hint="Conservative = full current at the far end">
            <Select
              value={p.settings.socketLoadModel}
              onChange={(v) => set({ settings: { ...p.settings, socketLoadModel: v } })}
              options={[
                { value: 'end', label: 'Conservative (load at end)' },
                { value: 'distributed', label: 'Distributed (I at L/2)' },
              ]}
            />
          </Field>
          <Field label="VD method">
            <Select
              value={p.settings.vdMethod}
              onChange={(v) => set({ settings: { ...p.settings, vdMethod: v } })}
              options={[
                { value: 'table', label: 'Table (mV/A.m)' },
                { value: 'formula', label: 'Formula (R, X)' },
              ]}
            />
          </Field>
          <Field label="Data used" hint="Training values are illustrative only">
            <Select
              value={p.dataMode}
              onChange={(v) => set({ dataMode: v })}
              options={[
                { value: 'licensed', label: 'Entered Standards data' },
                { value: 'training', label: 'Training values – NOT FOR DESIGN' },
              ]}
            />
          </Field>
        </div>
        <p className="mt-2 text-xs text-slate-500">The split is a design choice. Going over a share gives a warning; going over the total limit is a failure.</p>
      </Card>

      <Card title="Editions used">
        <div className="grid gap-3 sm:grid-cols-2">
          {STANDARDS.filter((s) => s.id !== 'DNSP').map((s) => (
            <Field key={s.id} label={s.name}>
              <TextInput value={p.editions[s.id] ?? ''} placeholder={s.defaultEdition} onChange={(v) => set({ editions: { ...p.editions, [s.id]: v } })} />
            </Field>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-500">Recorded on the report so the design can be re-checked when a Standard is updated.</p>
      </Card>

      <Card title="Notes" className="lg:col-span-2">
        <textarea className="h-24 w-full rounded-md border border-slate-300 p-2 text-sm" value={p.notes} onChange={(e) => set({ notes: e.target.value })} />
      </Card>
    </div>
  );
}
