import type { ReactNode } from 'react';
import type { BatterySystem, PvSystem } from '../../../engine/project';
import { ResultView } from '../../components/ResultView';
import { Button, Card, Field, NumberInput, RefLink, Select, TextInput } from '../../components/ui';
import type { ProjectProps } from './ProjectLayout';

export const NEW_PV: PvSystem = {
  module: { name: '', pmaxW: 440, vocV: 48, vmpV: 40.5, iscA: 11.5, impA: 10.9, betaVocPct: -0.26 },
  site: { tMinC: -2, tCellMaxC: 70 },
  inverter: { name: '', acKw: 5, maxDcV: 600, mpptMinV: 120, mpptCount: 2, phases: 1 },
  mppts: [{ strings: 1, modulesPerString: 8 }],
  dcCable: { sizeMm2: 4, lengthM: 20 },
};

export const NEW_BATTERY: BatterySystem = {
  name: '',
  energyKwh: 10,
  dod: 0.95,
  pMaxW: 5000,
  vMinV: 48,
  efficiency: 0.96,
  dcDevice: { dcRated: true },
  chargeFromGrid: false,
  checks: { location: false, clearances: false, isolation: false, signage: false },
};

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{children}</div>;
}

const Sub = ({ children }: { children: ReactNode }) => <div className="mb-1 mt-4 text-sm font-semibold text-slate-700">{children}</div>;

export function Solar({ project: p, update, design, applyFix }: ProjectProps) {
  const items = design.steps.find((s) => s.id === 'pv')!.items;
  const res = (id: string) => items.find((i) => i.id === id);
  const pv = p.pv;
  const bat = p.battery;
  const setPv = (x: PvSystem) => update({ ...p, pv: x });
  const setBat = (x: BatterySystem) => update({ ...p, battery: x });
  const num = (label: string, value: number | undefined, set: (v: number | undefined) => void, hint?: string) => (
    <Field label={label} hint={hint}>
      <NumberInput value={value} onChange={set} />
    </Field>
  );
  const hw = items.filter((i) => i.id.startsWith('hw-'));

  return (
    <div className="space-y-4">
      <Card
        title="Solar PV"
        actions={
          pv ? (
            <Button small kind="danger" onClick={() => confirm('Remove the PV system from this project?') && update({ ...p, pv: undefined })}>
              Remove
            </Button>
          ) : (
            <Button onClick={() => setPv(structuredClone(NEW_PV))}>Add PV system</Button>
          )
        }
      >
        {!pv && <p className="text-sm text-slate-600">No PV system in this project.</p>}
        {pv && (
          <>
            <p className="text-xs text-slate-600">
              Module and inverter values come from the datasheets. Use the site’s record low temperature (Bureau of Meteorology). <RefLink calcId="calc.pv">How it works</RefLink>
            </p>
            <Sub>Module</Sub>
            <Grid>
              <Field label="Module">
                <TextInput value={pv.module.name} onChange={(v) => setPv({ ...pv, module: { ...pv.module, name: v } })} />
              </Field>
              {num('P_max (W)', pv.module.pmaxW, (v) => setPv({ ...pv, module: { ...pv.module, pmaxW: v ?? 0 } }))}
              {num('V_oc (V)', pv.module.vocV, (v) => setPv({ ...pv, module: { ...pv.module, vocV: v ?? 0 } }))}
              {num('V_mp (V)', pv.module.vmpV, (v) => setPv({ ...pv, module: { ...pv.module, vmpV: v ?? 0 } }))}
              {num('I_sc (A)', pv.module.iscA, (v) => setPv({ ...pv, module: { ...pv.module, iscA: v ?? 0 } }))}
              {num('I_mp (A)', pv.module.impA, (v) => setPv({ ...pv, module: { ...pv.module, impA: v ?? 0 } }))}
              {num('β V_oc (%/°C)', pv.module.betaVocPct, (v) => setPv({ ...pv, module: { ...pv.module, betaVocPct: v ?? 0 } }), 'negative, e.g. −0.26')}
              {num('β V_mp (%/°C)', pv.module.betaVmpPct, (v) => setPv({ ...pv, module: { ...pv.module, betaVmpPct: v } }), 'blank = use β V_oc')}
            </Grid>
            <Sub>Site</Sub>
            <Grid>
              {num('T_min (°C)', pv.site.tMinC, (v) => setPv({ ...pv, site: { ...pv.site, tMinC: v ?? 0 } }), 'record low')}
              {num('T_cell,max (°C)', pv.site.tCellMaxC, (v) => setPv({ ...pv, site: { ...pv.site, tCellMaxC: v ?? 0 } }))}
            </Grid>
            <Sub>Inverter</Sub>
            <Grid>
              <Field label="Inverter">
                <TextInput value={pv.inverter.name} onChange={(v) => setPv({ ...pv, inverter: { ...pv.inverter, name: v } })} />
              </Field>
              {num('AC rating (kW)', pv.inverter.acKw, (v) => setPv({ ...pv, inverter: { ...pv.inverter, acKw: v ?? 0 } }))}
              <Field label="Phases">
                <Select value={pv.inverter.phases} onChange={(v) => setPv({ ...pv, inverter: { ...pv.inverter, phases: v } })} options={[{ value: 1 as const, label: 'Single phase' }, { value: 3 as const, label: 'Three phase' }]} />
              </Field>
              {num('Max DC voltage (V)', pv.inverter.maxDcV, (v) => setPv({ ...pv, inverter: { ...pv.inverter, maxDcV: v ?? 0 } }))}
              {num('MPPT min (V)', pv.inverter.mpptMinV, (v) => setPv({ ...pv, inverter: { ...pv.inverter, mpptMinV: v ?? 0 } }))}
              {num('MPPT max (V)', pv.inverter.mpptMaxV, (v) => setPv({ ...pv, inverter: { ...pv.inverter, mpptMaxV: v } }), 'optional')}
              {num('MPPT inputs', pv.inverter.mpptCount, (v) => setPv({ ...pv, inverter: { ...pv.inverter, mpptCount: v ?? 1 } }))}
              {num('Max input current per MPPT (A)', pv.inverter.maxInputA, (v) => setPv({ ...pv, inverter: { ...pv.inverter, maxInputA: v } }), 'optional')}
            </Grid>
            <Sub>Strings</Sub>
            <ul className="space-y-2">
              {pv.mppts.map((m, i) => (
                <li key={i} className="grid grid-cols-[4rem_1fr_1fr_auto] items-end gap-2">
                  <span className="pb-2 text-sm">MPPT {i + 1}</span>
                  {num('Modules per string', m.modulesPerString, (v) => setPv({ ...pv, mppts: pv.mppts.map((x, j) => (j === i ? { ...x, modulesPerString: v ?? 0 } : x)) }))}
                  {num('Strings in parallel', m.strings, (v) => setPv({ ...pv, mppts: pv.mppts.map((x, j) => (j === i ? { ...x, strings: v ?? 1 } : x)) }))}
                  <Button small kind="danger" onClick={() => setPv({ ...pv, mppts: pv.mppts.filter((_, j) => j !== i) })}>
                    ×
                  </Button>
                </li>
              ))}
            </ul>
            {pv.mppts.length < pv.inverter.mpptCount && (
              <div className="mt-2">
                <Button small onClick={() => setPv({ ...pv, mppts: [...pv.mppts, { strings: 1, modulesPerString: pv.mppts[0]?.modulesPerString ?? 8 }] })}>
                  Add MPPT
                </Button>
              </div>
            )}
            <Sub>Cables and export</Sub>
            <Grid>
              {num('PV cable size (mm²)', pv.dcCable.sizeMm2, (v) => setPv({ ...pv, dcCable: { ...pv.dcCable, sizeMm2: v ?? 4 } }))}
              {num('PV cable length (m)', pv.dcCable.lengthM, (v) => setPv({ ...pv, dcCable: { ...pv.dcCable, lengthM: v ?? 0 } }), 'one way')}
              {num('PV cable derated I_z (A)', pv.dcCable.izA, (v) => setPv({ ...pv, dcCable: { ...pv.dcCable, izA: v } }), 'manufacturer / AS/NZS 5033')}
              <Field label="Inverter AC circuit">
                <Select
                  value={pv.acCircuitId ?? ''}
                  onChange={(v) => setPv({ ...pv, acCircuitId: v || undefined })}
                  options={[{ value: '', label: 'Not selected' }, ...p.circuits.map((c) => ({ value: c.id, label: `${c.number} ${c.description}` }))]}
                />
              </Field>
              {num('Export limit set (kW)', pv.exportLimitKw, (v) => setPv({ ...pv, exportLimitKw: v }), 'blank = not limited')}
            </Grid>
            {res('pv') && (
              <div className="mt-3">
                <ResultView result={res('pv')!.result} title="Step 12 – solar PV" onFix={applyFix} />
              </div>
            )}
          </>
        )}
      </Card>

      <Card
        title="Battery"
        actions={
          bat ? (
            <Button small kind="danger" onClick={() => confirm('Remove the battery from this project?') && update({ ...p, battery: undefined })}>
              Remove
            </Button>
          ) : (
            <Button onClick={() => setBat(structuredClone(NEW_BATTERY))}>Add battery</Button>
          )
        }
      >
        {!bat && <p className="text-sm text-slate-600">No battery in this project.</p>}
        {bat && (
          <>
            <p className="text-xs text-slate-600">
              From the battery datasheet and installation instructions. <RefLink calcId="calc.battery">How it works</RefLink>
            </p>
            <Grid>
              <Field label="Battery">
                <TextInput value={bat.name} onChange={(v) => setBat({ ...bat, name: v })} />
              </Field>
              {num('Energy (kWh)', bat.energyKwh, (v) => setBat({ ...bat, energyKwh: v ?? 0 }))}
              {num('Usable fraction (DoD)', bat.dod, (v) => setBat({ ...bat, dod: v ?? 1 }), '0–1')}
              {num('Max discharge (W)', bat.pMaxW, (v) => setBat({ ...bat, pMaxW: v ?? 0 }))}
              {num('Minimum voltage (V)', bat.vMinV, (v) => setBat({ ...bat, vMinV: v ?? 0 }))}
              {num('Efficiency', bat.efficiency, (v) => setBat({ ...bat, efficiency: v ?? 1 }), '0–1')}
              {num('Current factor k', bat.kBatt, (v) => setBat({ ...bat, kBatt: v }), 'blank = table value')}
              {num('DC cable derated I_z (A)', bat.cableIzA, (v) => setBat({ ...bat, cableIzA: v }))}
              {num('DC device rating (A)', bat.dcDevice.ratingA, (v) => setBat({ ...bat, dcDevice: { ...bat.dcDevice, ratingA: v } }))}
              {num('DC device breaking (kA)', bat.dcDevice.breakingkA, (v) => setBat({ ...bat, dcDevice: { ...bat.dcDevice, breakingkA: v } }))}
              <Field label="DC device is DC rated">
                <Select value={bat.dcDevice.dcRated ? 'yes' : 'no'} onChange={(v) => setBat({ ...bat, dcDevice: { ...bat.dcDevice, dcRated: v === 'yes' } })} options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} />
              </Field>
              {num('Battery DC fault current (kA)', bat.iscKa, (v) => setBat({ ...bat, iscKa: v }), 'manufacturer')}
              {num('Backup load (W)', bat.backupW, (v) => setBat({ ...bat, backupW: v }))}
              <Field label="Charges from grid">
                <Select value={bat.chargeFromGrid ? 'yes' : 'no'} onChange={(v) => setBat({ ...bat, chargeFromGrid: v === 'yes' })} options={[{ value: 'no', label: 'No – PV only' }, { value: 'yes', label: 'Yes' }]} />
              </Field>
            </Grid>
            <Sub>Installation checks</Sub>
            <div className="grid gap-1 text-sm sm:grid-cols-2">
              {(
                [
                  ['location', 'Location checked (AS/NZS 5139)'],
                  ['clearances', 'Clearances and barriers checked'],
                  ['isolation', 'DC isolation and protection checked'],
                  ['signage', 'Signage and labels'],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="flex items-center gap-2">
                  <input type="checkbox" checked={bat.checks[k]} onChange={(e) => setBat({ ...bat, checks: { ...bat.checks, [k]: e.target.checked } })} />
                  {label}
                </label>
              ))}
            </div>
            {res('battery') && (
              <div className="mt-3">
                <ResultView result={res('battery')!.result} title="Step 12 – battery" onFix={applyFix} />
              </div>
            )}
          </>
        )}
      </Card>

      <Card title="Hot water">
        <p className="mb-2 text-xs text-slate-600">Water heaters come from the Loads tab (set any boost element and controlled load there).</p>
        {!hw.length && <p className="text-sm text-slate-600">No water heater loads.</p>}
        <div className="space-y-2">
          {hw.map((i) => (
            <ResultView key={i.id} result={i.result} title={`Step 12 – ${i.label}`} onFix={applyFix} />
          ))}
        </div>
      </Card>
    </div>
  );
}
