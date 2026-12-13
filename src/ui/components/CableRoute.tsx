import { CABLE_TYPES, GROUPING_ARRANGEMENTS, INSTALL_METHODS, INSULATION_CONDITIONS, cableType } from '../../data/catalogue';
import type { CableSpec, Route } from '../../engine/project';
import { Field, NumberInput, Select } from './ui';

export function CableEditor({ cable, onChange }: { cable: CableSpec; onChange: (c: CableSpec) => void }) {
  const ct = cableType(cable.typeId) ?? CABLE_TYPES[0];
  return (
    <>
      <Field label="Cable type">
        <Select
          value={cable.typeId}
          onChange={(v) => {
            const sizes = cableType(v)!.sizes;
            onChange({ ...cable, typeId: v, sizeMm2: sizes.includes(cable.sizeMm2) ? cable.sizeMm2 : sizes[0] });
          }}
          options={CABLE_TYPES.map((c) => ({ value: c.id, label: c.name }))}
        />
      </Field>
      <Field label="Size (mm²)">
        <Select value={cable.sizeMm2} onChange={(v) => onChange({ ...cable, sizeMm2: v })} options={ct.sizes.map((s) => ({ value: s, label: String(s) }))} />
      </Field>
      <Field label="Earth size (mm²)" hint={ct.form === 'multicore' ? 'Blank = cable’s integral earth' : 'Blank = Table 5.1 minimum'}>
        <NumberInput value={cable.earthMm2} onChange={(v) => onChange({ ...cable, earthMm2: v })} />
      </Field>
    </>
  );
}

export function RouteEditor({ route, onChange }: { route: Route; onChange: (r: Route) => void }) {
  return (
    <>
      <Field label="Route length (m)">
        <NumberInput value={route.lengthM} min={0} onChange={(v) => onChange({ ...route, lengthM: v ?? 0 })} />
      </Field>
      <Field label="Installation method">
        <Select value={route.method} onChange={(v) => onChange({ ...route, method: v })} options={INSTALL_METHODS.map((m) => ({ value: m.id, label: m.name }))} />
      </Field>
      <Field label="Ambient (°C)" hint="Worst part of the route, e.g. roof space in summer">
        <NumberInput value={route.ambientC} onChange={(v) => onChange({ ...route, ambientC: v ?? 40 })} />
      </Field>
      <Field label="Circuits grouped">
        <NumberInput value={route.grouping.circuits} min={1} step="1" onChange={(v) => onChange({ ...route, grouping: { ...route.grouping, circuits: v ?? 1 } })} />
      </Field>
      <Field label="Grouping arrangement">
        <Select value={route.grouping.arrangement} onChange={(v) => onChange({ ...route, grouping: { ...route.grouping, arrangement: v } })} options={GROUPING_ARRANGEMENTS.map((g) => ({ value: g.id, label: g.name }))} />
      </Field>
      <Field label="Thermal insulation">
        <Select value={route.insulation} onChange={(v) => onChange({ ...route, insulation: v })} options={INSULATION_CONDITIONS.map((g) => ({ value: g.id, label: g.name }))} />
      </Field>
    </>
  );
}
