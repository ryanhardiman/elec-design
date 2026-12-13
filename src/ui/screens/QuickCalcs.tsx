import { useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { DataMode } from '../../data/resolve';
import { runCcc } from '../../engine/calcs/ccc';
import type { CccInput } from '../../engine/calcs/ccc';
import { runEv } from '../../engine/calcs/ev';
import { runCooking, runMaxDemand } from '../../engine/calcs/md';
import { runVd } from '../../engine/calcs/vd';
import type { VdInput } from '../../engine/calcs/vd';
import type { Load } from '../../engine/project';
import type { CalcContext, CalcResult } from '../../engine/types';
import { JURISDICTIONS, jurisdiction, type StateId } from '../../data/jurisdictions';
import { useDataProvider } from '../../store/hooks';
import { CableEditor, RouteEditor } from '../components/CableRoute';
import { ResultView } from '../components/ResultView';
import { Card, Field, NumberInput, Select, TrainingBanner } from '../components/ui';
import { DEFAULT_ROUTE } from '../../engine/project';
import { runEfli } from '../../engine/calcs/efli';
import { runPfc } from '../../engine/calcs/pfc';
import { runBonding, runEarthing } from '../../engine/calcs/earthing';
import { runMainSwitch } from '../../engine/calcs/protection';
import { CABLE_TYPES, CONDUIT_NOMINAL_MM, CONDUIT_TYPES, cableType } from '../../data/catalogue';
import { runRcd } from '../../engine/calcs/rcd';
import type { RcdCircuit } from '../../engine/calcs/rcd';
import { runConduit } from '../../engine/calcs/conduit';
import { runNccLighting } from '../../engine/calcs/ncc';
import { runPv } from '../../engine/calcs/pv';
import { runBattery } from '../../engine/calcs/battery';
import { runHotWater } from '../../engine/calcs/hotwater';
import { runPhaseCurrents } from '../../engine/calcs/phase';
import { runVerifyCircuit } from '../../engine/calcs/verification';
import { NEW_BATTERY, NEW_PV } from './project/Solar';

export const QUICK_CALC_IDS = ['calc.md', 'calc.cooking', 'calc.ccc', 'calc.vd', 'calc.ev', 'calc.protection', 'calc.efli', 'calc.pfc', 'calc.earthing', 'calc.bonding', 'calc.rcd', 'calc.conduit', 'calc.ncc-lighting', 'calc.pv', 'calc.battery', 'calc.hot-water', 'calc.phase-balance', 'calc.verification'];

const TITLES: Record<string, string> = {
  'calc.md': 'Maximum demand',
  'calc.cooking': 'Oven, cooktop and range demand',
  'calc.ccc': 'Cable capacity with derating',
  'calc.vd': 'Voltage drop',
  'calc.ev': 'EV charger load',
  'calc.protection': 'Main switch rating',
  'calc.efli': 'Earth fault loop impedance and max length',
  'calc.pfc': 'Prospective fault current',
  'calc.earthing': 'Earthing conductor sizes',
  'calc.bonding': 'Equipotential bonding',
  'calc.rcd': 'RCDs – circuits per RCD',
  'calc.conduit': 'Conduit fill',
  'calc.ncc-lighting': 'NCC lighting power density',
  'calc.pv': 'Solar PV – string voltage, ratio, voltage rise',
  'calc.battery': 'Battery DC current and backup time',
  'calc.hot-water': 'Water heater circuit',
  'calc.phase-balance': 'Phase balance and neutral current',
  'calc.verification': 'Test results – R_phe, hot Z_s, IR, RCD',
};

function Grid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{children}</div>;
}

function MdCalc({ ctx }: { ctx: CalcContext }) {
  const [v, setV] = useState({ lights: 40, gpo: 50, gpo15: 0, oven: 3600, cooktop: 7400, range: 0, ac: 5000, hws: 1000, pool: 0, ev: 0, dlm: undefined as number | undefined });
  const n = (k: keyof typeof v, label: string) => (
    <Field label={label}>
      <NumberInput value={v[k]} onChange={(x) => setV({ ...v, [k]: x ?? (k === 'dlm' ? undefined : 0) })} />
    </Field>
  );
  const L = (kind: Load['kind'], quantity: number, powerW?: number, extra: Partial<Load> = {}): Load[] =>
    quantity > 0 && (powerW === undefined || powerW > 0) ? [{ id: kind, kind, description: kind, quantity, powerW, phase: 'L1', ...extra }] : [];
  const loads = [
    ...L('lighting', v.lights),
    ...L('socket10', v.gpo),
    ...L('socket15', v.gpo15),
    ...L('oven', 1, v.oven),
    ...L('cooktop', 1, v.cooktop),
    ...L('range', 1, v.range),
    ...L('ac', 1, v.ac),
    ...L('hws_storage', 1, v.hws),
    ...L('pool', 1, v.pool),
    ...L('ev', 1, v.ev, { dlmAllowanceA: v.dlm }),
  ];
  return (
    <Res r={runMaxDemand(ctx, { loads, supplyPhases: 1 })}>
      <Grid>
        {n('lights', 'Lighting points')}
        {n('gpo', '10 A socket-outlet points')}
        {n('gpo15', '15 A outlets (count)')}
        {n('oven', 'Oven (W)')}
        {n('cooktop', 'Cooktop (W)')}
        {n('range', 'Range (W)')}
        {n('ac', 'Air conditioning total input (W)')}
        {n('hws', 'Water heater (W)')}
        {n('pool', 'Pool/spa total (W)')}
        {n('ev', 'EV charger (W)')}
        {n('dlm', 'EV managed allowance (A)')}
      </Grid>
    </Res>
  );
}

function CookingCalc({ ctx }: { ctx: CalcContext }) {
  const [v, setV] = useState({ oven: 3600, cooktop: 7400, range: 0 });
  const apps = [
    ...(v.oven ? [{ kind: 'oven' as const, powerW: v.oven, quantity: 1 }] : []),
    ...(v.cooktop ? [{ kind: 'cooktop' as const, powerW: v.cooktop, quantity: 1 }] : []),
    ...(v.range ? [{ kind: 'range' as const, powerW: v.range, quantity: 1 }] : []),
  ];
  return (
    <Res r={runCooking(ctx, apps)}>
      <Grid>
        {(['oven', 'cooktop', 'range'] as const).map((k) => (
          <Field key={k} label={`${k[0].toUpperCase()}${k.slice(1)} (W)`}>
            <NumberInput value={v[k]} onChange={(x) => setV({ ...v, [k]: x ?? 0 })} />
          </Field>
        ))}
      </Grid>
    </Res>
  );
}

function CccCalc({ ctx }: { ctx: CalcContext }) {
  const [cable, setCable] = useState({ typeId: 'TPS_V90', sizeMm2: 2.5 });
  const [route, setRoute] = useState({ ...DEFAULT_ROUTE });
  const [req, setReq] = useState<number | undefined>(20);
  const input: CccInput = { cableTypeId: cable.typeId, sizeMm2: cable.sizeMm2, method: route.method, ambientC: route.ambientC, grouping: route.grouping, insulation: route.insulation };
  return (
    <Res r={runCcc(ctx, input, req)}>
      <Grid>
        <CableEditor cable={cable} onChange={setCable} />
        <RouteEditor route={route} onChange={setRoute} />
        <Field label="Required (I_N) (A)">
          <NumberInput value={req} onChange={setReq} />
        </Field>
      </Grid>
    </Res>
  );
}

function VdCalc({ ctx }: { ctx: CalcContext }) {
  const [cable, setCable] = useState({ typeId: 'TPS_V90', sizeMm2: 2.5 });
  const [v, setV] = useState<Omit<VdInput, 'cableTypeId' | 'sizeMm2'>>({ currentA: 20, lengthM: 25, phases: 1, method: 'table', loadModel: 'end' });
  const [allow, setAllow] = useState<number | undefined>(2.5);
  return (
    <Res r={runVd(ctx, { ...v, cableTypeId: cable.typeId, sizeMm2: cable.sizeMm2 }, allow)}>
      <Grid>
        <CableEditor cable={cable} onChange={setCable} />
        <Field label="Current (A)">
          <NumberInput value={v.currentA} onChange={(x) => setV({ ...v, currentA: x ?? 0 })} />
        </Field>
        <Field label="Route length (m)">
          <NumberInput value={v.lengthM} onChange={(x) => setV({ ...v, lengthM: x ?? 0 })} />
        </Field>
        <Field label="Phases">
          <Select value={v.phases} onChange={(x) => setV({ ...v, phases: x })} options={[{ value: 1, label: 'Single' }, { value: 3, label: 'Three' }]} />
        </Field>
        <Field label="Method">
          <Select value={v.method} onChange={(x) => setV({ ...v, method: x })} options={[{ value: 'table', label: 'Table (mV/A.m)' }, { value: 'formula', label: 'Formula (R, X)' }]} />
        </Field>
        <Field label="Load model">
          <Select value={v.loadModel ?? 'end'} onChange={(x) => setV({ ...v, loadModel: x })} options={[{ value: 'end', label: 'Load at end' }, { value: 'distributed', label: 'Distributed' }]} />
        </Field>
        <Field label="Power factor">
          <NumberInput value={v.powerFactor ?? 1} onChange={(x) => setV({ ...v, powerFactor: x })} />
        </Field>
        <Field label="Allowance (%)">
          <NumberInput value={allow} onChange={setAllow} />
        </Field>
      </Grid>
    </Res>
  );
}

function EvCalc({ ctx }: { ctx: CalcContext }) {
  const [v, setV] = useState<{ powerW: number; phases: 1 | 3; md?: number; managed?: number }>({ powerW: 7400, phases: 1 });
  return (
    <Res r={runEv(ctx, { powerW: v.powerW, phases: v.phases, mdWithoutEvA: v.md, managedAllowanceA: v.managed })}>
      <Grid>
        <Field label="Charger power (W)">
          <NumberInput value={v.powerW} onChange={(x) => setV({ ...v, powerW: x ?? 0 })} />
        </Field>
        <Field label="Phases">
          <Select value={v.phases} onChange={(x) => setV({ ...v, phases: x })} options={[{ value: 1, label: 'Single' }, { value: 3, label: 'Three' }]} />
        </Field>
        <Field label="MD without EV (A)">
          <NumberInput value={v.md} onChange={(x) => setV({ ...v, md: x })} />
        </Field>
        <Field label="Managed allowance (A)">
          <NumberInput value={v.managed} onChange={(x) => setV({ ...v, managed: x })} />
        </Field>
      </Grid>
    </Res>
  );
}

function ProtectionCalc({ ctx }: { ctx: CalcContext }) {
  const [v, setV] = useState<{ md?: number; ms?: number; fuse?: number }>({ md: 80, ms: 100 });
  return (
    <Res r={runMainSwitch(ctx, { maxDemandA: v.md ?? null, mainSwitchA: v.ms ?? 0, serviceFuseA: v.fuse })}>
      <Grid>
        <Field label="Maximum demand (A)">
          <NumberInput value={v.md} onChange={(x) => setV({ ...v, md: x })} />
        </Field>
        <Field label="Main switch (A)">
          <NumberInput value={v.ms} onChange={(x) => setV({ ...v, ms: x })} />
        </Field>
        <Field label="Service fuse (A)" hint="Blank = distributor value">
          <NumberInput value={v.fuse} onChange={(x) => setV({ ...v, fuse: x })} />
        </Field>
      </Grid>
    </Res>
  );
}

function EfliCalc({ ctx }: { ctx: CalcContext }) {
  const [v, setV] = useState<{ curve: 'B' | 'C' | 'D'; rating: number; type: string; ph: number; pe: number; L: number; zext?: number; up?: number }>({
    curve: 'C',
    rating: 20,
    type: 'TPS_V90',
    ph: 2.5,
    pe: 2.5,
    L: 25,
  });
  const r = runEfli(ctx, {
    device: { type: 'MCB', curve: v.curve, ratingA: v.rating },
    cableTypeId: v.type,
    phaseMm2: v.ph,
    earthMm2: v.pe,
    lengthM: v.L,
    zExtOhm: v.zext ?? null,
    upstream: v.up ? [{ name: 'Upstream (mains/submains)', ohm: v.up }] : [],
  });
  return (
    <Res r={r}>
      <Grid>
        <Field label="Curve">
          <Select value={v.curve} onChange={(x) => setV({ ...v, curve: x })} options={(['B', 'C', 'D'] as const).map((x) => ({ value: x, label: x }))} />
        </Field>
        <Field label="Rating (A)">
          <NumberInput value={v.rating} onChange={(x) => setV({ ...v, rating: x ?? 0 })} />
        </Field>
        <Field label="Cable type">
          <Select value={v.type} onChange={(x) => setV({ ...v, type: x })} options={CABLE_TYPES.map((c) => ({ value: c.id, label: c.name }))} />
        </Field>
        <Field label="Active (mm²)">
          <NumberInput value={v.ph} onChange={(x) => setV({ ...v, ph: x ?? 0 })} />
        </Field>
        <Field label="Earth (mm²)">
          <NumberInput value={v.pe} onChange={(x) => setV({ ...v, pe: x ?? 0 })} />
        </Field>
        <Field label="Length (m)">
          <NumberInput value={v.L} onChange={(x) => setV({ ...v, L: x ?? 0 })} />
        </Field>
        <Field label="Z_ext (Ω)" hint="Blank = length method only">
          <NumberInput value={v.zext} onChange={(x) => setV({ ...v, zext: x })} />
        </Field>
        <Field label="Upstream loop (Ω)" hint="Mains + submains, if any">
          <NumberInput value={v.up} onChange={(x) => setV({ ...v, up: x })} />
        </Field>
      </Grid>
    </Res>
  );
}

function PfcCalc({ ctx }: { ctx: CalcContext }) {
  const [v, setV] = useState<{ fl?: number; xr?: number; size: number; L: number; kA?: number; type: string; csize: number; i2t?: number }>({ fl: 10, xr: 1, size: 25, L: 4, kA: 6, type: 'TPS_V90', csize: 2.5 });
  const r = runPfc(ctx, {
    location: 'Board',
    faultLevelkA: v.fl ?? null,
    xOverR: v.xr ?? null,
    path: v.L > 0 ? [{ name: 'Consumer mains', sizeMm2: v.size, lengthM: v.L }] : [],
    devices: v.kA != null ? [{ label: 'Device', breakingkA: v.kA }] : [],
    cables: cableType(v.type) ? [{ label: 'Cable', cableTypeId: v.type, sizeMm2: v.csize, letThroughA2s: v.i2t }] : [],
  });
  return (
    <Res r={r}>
      <Grid>
        <Field label="Fault level at point of supply (kA)">
          <NumberInput value={v.fl} onChange={(x) => setV({ ...v, fl: x })} />
        </Field>
        <Field label="Source X/R">
          <NumberInput value={v.xr} onChange={(x) => setV({ ...v, xr: x })} />
        </Field>
        <Field label="Consumer mains size (mm²)">
          <NumberInput value={v.size} onChange={(x) => setV({ ...v, size: x ?? 0 })} />
        </Field>
        <Field label="Consumer mains length (m)">
          <NumberInput value={v.L} onChange={(x) => setV({ ...v, L: x ?? 0 })} />
        </Field>
        <Field label="Device rating (kA)">
          <NumberInput value={v.kA} onChange={(x) => setV({ ...v, kA: x })} />
        </Field>
        <Field label="Final cable type">
          <Select value={v.type} onChange={(x) => setV({ ...v, type: x })} options={CABLE_TYPES.map((c) => ({ value: c.id, label: c.name }))} />
        </Field>
        <Field label="Final cable size (mm²)">
          <NumberInput value={v.csize} onChange={(x) => setV({ ...v, csize: x ?? 0 })} />
        </Field>
        <Field label="Device let-through (A²s)">
          <NumberInput value={v.i2t} onChange={(x) => setV({ ...v, i2t: x })} />
        </Field>
      </Grid>
    </Res>
  );
}

function EarthingCalc({ ctx }: { ctx: CalcContext }) {
  const [v, setV] = useState<{ cm: number; mec?: number; active: number; pe: number }>({ cm: 25, active: 10, pe: 4 });
  return (
    <Res r={runEarthing(ctx, { consumerMainsMm2: v.cm, mecMm2: v.mec, items: [{ label: 'Circuit / submain', activeMm2: v.active, earthMm2: v.pe, how: 'entered' }] })}>
      <Grid>
        <Field label="Consumer mains active (mm²)">
          <NumberInput value={v.cm} onChange={(x) => setV({ ...v, cm: x ?? 0 })} />
        </Field>
        <Field label="Main earthing conductor (mm²)" hint="Blank = required size">
          <NumberInput value={v.mec} onChange={(x) => setV({ ...v, mec: x })} />
        </Field>
        <Field label="Circuit active (mm²)">
          <NumberInput value={v.active} onChange={(x) => setV({ ...v, active: x ?? 0 })} />
        </Field>
        <Field label="Circuit earth (mm²)">
          <NumberInput value={v.pe} onChange={(x) => setV({ ...v, pe: x ?? 0 })} />
        </Field>
      </Grid>
    </Res>
  );
}

function BondingCalc({ ctx }: { ctx: CalcContext }) {
  const [size, setSize] = useState<number | undefined>(4);
  return (
    <Res r={runBonding(ctx, { bondMm2: size, parts: [] })}>
      <Grid>
        <Field label="Bonding conductor (mm²)">
          <NumberInput value={size} onChange={setSize} />
        </Field>
      </Grid>
    </Res>
  );
}

function RcdCalc({ ctx }: { ctx: CalcContext }) {
  const [v, setV] = useState({ lighting: 3, other: 9, rcds: 4 });
  const nR = Math.max(0, v.rcds);
  const rcds = Array.from({ length: nR }, (_, i) => ({ id: `r${i + 1}`, name: `RCD${i + 1}`, boardId: 'b', ratingA: 63, idnmA: 30, type: 'A' as const, demandA: null }));
  const circuits: RcdCircuit[] = [];
  let k = 0;
  const next = () => (nR ? rcds[k++ % nR].id : undefined);
  for (let i = 0; i < v.lighting; i++) circuits.push({ id: `L${i + 1}`, label: `Lighting ${i + 1}`, boardId: 'b', category: 'lighting', deviceType: 'MCB', rcdId: next() });
  for (let i = 0; i < v.other; i++) circuits.push({ id: `P${i + 1}`, label: `Circuit ${i + 1}`, boardId: 'b', category: 'socket', deviceType: 'MCB', rcdId: next() });
  return (
    <Res r={runRcd(ctx, { circuits, rcds })}>
      <p className="mb-2 text-xs text-slate-600">MCB circuits are shared out over the RCDs in turn, lighting first. For RCBOs on every circuit, set RCDs to the number of circuits.</p>
      <Grid>
        <Field label="Lighting circuits">
          <NumberInput value={v.lighting} onChange={(x) => setV({ ...v, lighting: x ?? 0 })} />
        </Field>
        <Field label="Other final subcircuits">
          <NumberInput value={v.other} onChange={(x) => setV({ ...v, other: x ?? 0 })} />
        </Field>
        <Field label="Shared RCDs">
          <NumberInput value={v.rcds} onChange={(x) => setV({ ...v, rcds: x ?? 0 })} />
        </Field>
      </Grid>
    </Res>
  );
}

function ConduitCalc({ ctx }: { ctx: CalcContext }) {
  const [typeId, setType] = useState('rigid_md');
  const [nominal, setNominal] = useState(32);
  const [lines, setLines] = useState([{ cableTypeId: '1C_X90', sizeMm2: 25, count: 2 }, { cableTypeId: 'TPS_V90', sizeMm2: 2.5, count: 0 }]);
  const [extra, setExtra] = useState({ odMm: 0, qty: 0 });
  const setLine = (i: number, l: (typeof lines)[number]) => setLines(lines.map((x, j) => (j === i ? l : x)));
  const r = runConduit(ctx, {
    name: `${nominal} mm`,
    typeId,
    nominalMm: nominal,
    cables: lines.filter((l) => l.count > 0).map((l) => ({ label: `${cableType(l.cableTypeId)?.name} ${l.sizeMm2} mm²`, ...l })),
    extras: extra.qty > 0 && extra.odMm > 0 ? [{ label: 'Other cable', ...extra }] : [],
  });
  return (
    <Res r={r}>
      <Grid>
        <Field label="Conduit">
          <Select value={typeId} onChange={setType} options={CONDUIT_TYPES.map((t) => ({ value: t.id, label: t.name }))} />
        </Field>
        <Field label="Nominal size">
          <Select value={nominal} onChange={setNominal} options={CONDUIT_NOMINAL_MM.map((n) => ({ value: n as number, label: `${n} mm` }))} />
        </Field>
      </Grid>
      {lines.map((l, i) => (
        <div key={i} className="mt-3">
          <Grid>
            <Field label={`Cable ${i + 1}`}>
              <Select value={l.cableTypeId} onChange={(t) => setLine(i, { ...l, cableTypeId: t, sizeMm2: cableType(t)!.sizes[0] })} options={CABLE_TYPES.map((c) => ({ value: c.id, label: c.name }))} />
            </Field>
            <Field label="Size">
              <Select
                value={l.sizeMm2}
                onChange={(x) => setLine(i, { ...l, sizeMm2: x })}
                options={(cableType(l.cableTypeId)?.form === 'single' ? [1.5, 2.5, ...cableType(l.cableTypeId)!.sizes.filter((x) => x > 2.5)] : cableType(l.cableTypeId)!.sizes).map((x) => ({ value: x, label: `${x} mm²` }))}
              />
            </Field>
            <Field label="Number of cables" hint={cableType(l.cableTypeId)?.form === 'single' ? 'Count every core, incl. earth' : undefined}>
              <NumberInput value={l.count} onChange={(x) => setLine(i, { ...l, count: x ?? 0 })} />
            </Field>
          </Grid>
        </div>
      ))}
      <div className="mt-3">
        <Grid>
          <Field label="Other cable OD (mm)">
            <NumberInput value={extra.odMm} onChange={(x) => setExtra({ ...extra, odMm: x ?? 0 })} />
          </Field>
          <Field label="Other cables (qty)">
            <NumberInput value={extra.qty} onChange={(x) => setExtra({ ...extra, qty: x ?? 0 })} />
          </Field>
        </Grid>
      </div>
    </Res>
  );
}

function NccCalc({ ctx }: { ctx: CalcContext }) {
  const [v, setV] = useState({ ia: 240, iw: 448, oa: 20, ow: 32, ga: 40, gw: 40 });
  const n = (k: keyof typeof v, label: string) => (
    <Field label={label}>
      <NumberInput value={v[k]} onChange={(x) => setV({ ...v, [k]: x ?? 0 })} />
    </Field>
  );
  const zones = [
    { id: 'i', name: 'Interior', kind: 'interior' as const, areaM2: v.ia },
    { id: 'o', name: 'Verandah/alfresco', kind: 'outdoor' as const, areaM2: v.oa },
    { id: 'g', name: 'Garage', kind: 'class10a' as const, areaM2: v.ga },
  ].filter((z) => z.areaM2 > 0);
  const luminaires = [
    { id: 'li', zoneId: 'i', description: 'Interior', qty: 1, watts: v.iw },
    { id: 'lo', zoneId: 'o', description: 'Outdoor', qty: 1, watts: v.ow },
    { id: 'lg', zoneId: 'g', description: 'Garage', qty: 1, watts: v.gw },
  ];
  return (
    <Res r={runNccLighting(ctx, { zones, luminaires: luminaires.filter((l) => zones.some((z) => z.id === l.zoneId)) })}>
      <Grid>
        {n('ia', 'Interior area (m²)')}
        {n('iw', 'Interior lamp power (W)')}
        {n('oa', 'Verandah/alfresco area (m²)')}
        {n('ow', 'Verandah/alfresco power (W)')}
        {n('ga', 'Garage area (m²)')}
        {n('gw', 'Garage power (W)')}
      </Grid>
    </Res>
  );
}

function PvCalc({ ctx }: { ctx: CalcContext }) {
  const [v, setV] = useState({
    pmax: NEW_PV.module.pmaxW,
    voc: NEW_PV.module.vocV,
    vmp: NEW_PV.module.vmpV,
    isc: NEW_PV.module.iscA,
    imp: NEW_PV.module.impA,
    beta: NEW_PV.module.betaVocPct,
    tmin: -2,
    tcell: 70,
    n: 15,
    strings: 1,
    acKw: 5,
    maxDc: 600,
    mpptMin: 120,
    dcMm2: 4,
    dcL: 20,
    acMm2: 6,
    acL: 12,
    cmMm2: 25,
    cmL: 4,
  });
  const n = (k: keyof typeof v, label: string) => (
    <Field label={label}>
      <NumberInput value={v[k]} onChange={(x) => setV({ ...v, [k]: x ?? 0 })} />
    </Field>
  );
  const r = runPv(ctx, {
    pv: {
      ...NEW_PV,
      module: { name: '', pmaxW: v.pmax, vocV: v.voc, vmpV: v.vmp, iscA: v.isc, impA: v.imp, betaVocPct: v.beta },
      site: { tMinC: v.tmin, tCellMaxC: v.tcell },
      inverter: { ...NEW_PV.inverter, acKw: v.acKw, maxDcV: v.maxDc, mpptMinV: v.mpptMin, mpptCount: 1 },
      mppts: [{ strings: v.strings, modulesPerString: v.n }],
      dcCable: { sizeMm2: v.dcMm2, lengthM: v.dcL },
    },
    acPath: [
      { name: 'Inverter circuit', sizeMm2: v.acMm2, lengthM: v.acL, ratingTempC: 75 },
      { name: 'Consumer mains', sizeMm2: v.cmMm2, lengthM: v.cmL, ratingTempC: 90 },
    ],
  });
  return (
    <Res r={r}>
      <Grid>
        {n('pmax', 'Module P_max (W)')}
        {n('voc', 'V_oc (V)')}
        {n('vmp', 'V_mp (V)')}
        {n('isc', 'I_sc (A)')}
        {n('imp', 'I_mp (A)')}
        {n('beta', 'β V_oc (%/°C)')}
        {n('tmin', 'T_min (°C)')}
        {n('tcell', 'T_cell,max (°C)')}
        {n('n', 'Modules per string')}
        {n('strings', 'Strings in parallel')}
        {n('acKw', 'Inverter AC (kW)')}
        {n('maxDc', 'Inverter max DC (V)')}
        {n('mpptMin', 'MPPT min (V)')}
        {n('dcMm2', 'PV cable (mm²)')}
        {n('dcL', 'PV cable length (m)')}
        {n('acMm2', 'Inverter circuit TPS (mm²)')}
        {n('acL', 'Inverter circuit length (m)')}
        {n('cmMm2', 'Consumer mains X-90 (mm²)')}
        {n('cmL', 'Consumer mains length (m)')}
      </Grid>
    </Res>
  );
}

function BatteryCalc({ ctx }: { ctx: CalcContext }) {
  const [v, setV] = useState({ energyKwh: 10, dod: 0.95, pMaxW: 5000, vMinV: 48, efficiency: 0.96, backupW: 1500 });
  const n = (k: keyof typeof v, label: string) => (
    <Field label={label}>
      <NumberInput value={v[k]} onChange={(x) => setV({ ...v, [k]: x ?? 0 })} />
    </Field>
  );
  const r = runBattery(ctx, { ...NEW_BATTERY, ...v, dcDevice: { dcRated: true }, checks: { location: true, clearances: true, isolation: true, signage: true } }, false);
  r.flags = r.flags.filter((f) => !['bat-no-device', 'bat-no-iz', 'bat-no-isc', 'bat-pv-only'].includes(f.code));
  return (
    <Res r={r}>
      <Grid>
        {n('energyKwh', 'Energy (kWh)')}
        {n('dod', 'Usable fraction')}
        {n('pMaxW', 'Max discharge (W)')}
        {n('vMinV', 'Minimum voltage (V)')}
        {n('efficiency', 'Efficiency')}
        {n('backupW', 'Backup load (W)')}
      </Grid>
    </Res>
  );
}

function HotWaterCalc({ ctx }: { ctx: CalcContext }) {
  const [v, setV] = useState({ powerW: 1000, boostW: 0, together: 'no', deviceA: 16, izA: 30, kind: 'hws_heatpump' as 'hws_heatpump' | 'hws_storage' | 'hws_instant' });
  const r = runHotWater(ctx, { label: 'water heater', kind: v.kind, powerW: v.powerW, boostW: v.boostW || undefined, boostSimultaneous: v.together === 'yes', circuitId: 'q', deviceA: v.deviceA, izA: v.izA });
  return (
    <Res r={r}>
      <Grid>
        <Field label="Type">
          <Select
            value={v.kind}
            onChange={(k) => setV({ ...v, kind: k })}
            options={[
              { value: 'hws_heatpump', label: 'Heat pump' },
              { value: 'hws_storage', label: 'Electric storage' },
              { value: 'hws_instant', label: 'Instantaneous' },
            ]}
          />
        </Field>
        <Field label="Power (W)">
          <NumberInput value={v.powerW} onChange={(x) => setV({ ...v, powerW: x ?? 0 })} />
        </Field>
        <Field label="Boost element (W)">
          <NumberInput value={v.boostW} onChange={(x) => setV({ ...v, boostW: x ?? 0 })} />
        </Field>
        <Field label="Boost with main?">
          <Select value={v.together} onChange={(x) => setV({ ...v, together: x })} options={[{ value: 'no', label: 'No' }, { value: 'yes', label: 'Yes' }]} />
        </Field>
        <Field label="Device I_N (A)">
          <NumberInput value={v.deviceA} onChange={(x) => setV({ ...v, deviceA: x ?? 0 })} />
        </Field>
        <Field label="Cable I_z (A)">
          <NumberInput value={v.izA} onChange={(x) => setV({ ...v, izA: x ?? 0 })} />
        </Field>
      </Grid>
    </Res>
  );
}

function PhaseCalc({ ctx }: { ctx: CalcContext }) {
  const [a, setA] = useState<[number, number, number]>([55.79, 48.53, 40.27]);
  return (
    <Res r={runPhaseCurrents(ctx, a)}>
      <p className="mb-2 text-xs text-slate-600">Enter the maximum demand on each phase (Table C1 applied per phase).</p>
      <Grid>
        {(['L1', 'L2', 'L3'] as const).map((p, i) => (
          <Field key={p} label={`${p} (A)`}>
            <NumberInput value={a[i]} onChange={(x) => setA(a.map((y, j) => (j === i ? (x ?? 0) : y)) as [number, number, number])} />
          </Field>
        ))}
      </Grid>
    </Res>
  );
}

function VerifyCalc({ ctx }: { ctx: CalcContext }) {
  const [v, setV] = useState({ lengthM: 25, phaseMm2: 2.5, earthMm2: 2.5, operatingTempC: 75, zsMaxOhm: 1.15, testTempC: 20, zExt: 0.3, rphe: 0.36, ir: 200, rcd: 22 });
  const n = (k: keyof typeof v, label: string) => (
    <Field label={label}>
      <NumberInput value={v[k]} onChange={(x) => setV({ ...v, [k]: x ?? 0 })} />
    </Field>
  );
  const r = runVerifyCircuit(ctx, {
    label: 'circuit',
    phaseMm2: v.phaseMm2,
    earthMm2: v.earthMm2,
    lengthM: v.lengthM,
    operatingTempC: v.operatingTempC,
    zsMaxOhm: v.zsMaxOhm,
    rcdProtected: v.rcd > 0,
    testTempC: v.testTempC,
    zExtMeasOhm: v.zExt,
    test: { rpheOhm: v.rphe, irMOhm: v.ir, rcdTripMs: v.rcd || undefined, polarityOk: true, connectionsOk: true },
  });
  return (
    <Res r={r}>
      <p className="mb-2 text-xs text-slate-600">Polarity and connections are taken as OK here. Z_s,max comes from the loop impedance calculator.</p>
      <Grid>
        {n('lengthM', 'Route length (m)')}
        {n('phaseMm2', 'Active (mm²)')}
        {n('earthMm2', 'Earth (mm²)')}
        {n('operatingTempC', 'Operating temp (°C)')}
        {n('zsMaxOhm', 'Z_s max (Ω)')}
        {n('testTempC', 'Test temp (°C)')}
        {n('zExt', 'Measured Z_ext (Ω)')}
        {n('rphe', 'Measured R_phe (Ω)')}
        {n('ir', 'IR (MΩ)')}
        {n('rcd', 'RCD trip (ms, 0 = no RCD)')}
      </Grid>
    </Res>
  );
}

function Res({ r, children }: { r: CalcResult; children: ReactNode }) {
  return (
    <div className="space-y-3">
      {children}
      <ResultView result={r} defaultOpen />
    </div>
  );
}

export function QuickCalcs() {
  const { calcId } = useParams();
  const [mode, setMode] = useState<DataMode>('licensed');
  const [state, setState] = useState<StateId>('VIC');
  const [dnsp, setDnsp] = useState('powercor');
  const data = useDataProvider(mode);
  const ctx: CalcContext = { data, state, distributorId: dnsp };
  const changeState = (s: StateId) => {
    setState(s);
    setDnsp(jurisdiction(s).distributors[0].id);
  };

  if (!calcId || !QUICK_CALC_IDS.includes(calcId)) {
    return (
      <Card title="Quick calculators">
        <p className="mb-3 text-sm text-slate-600">One-off calculations for site work. Each shows the full working. More calculators are added with each build stage.</p>
        <ul className="divide-y divide-slate-100">
          {QUICK_CALC_IDS.map((id) => (
            <li key={id} className="py-2">
              <Link to={`/calc/${id}`} className="font-medium text-blue-900">
                {TITLES[id]}
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    );
  }
  const Comp = {
    'calc.md': MdCalc,
    'calc.cooking': CookingCalc,
    'calc.ccc': CccCalc,
    'calc.vd': VdCalc,
    'calc.ev': EvCalc,
    'calc.protection': ProtectionCalc,
    'calc.efli': EfliCalc,
    'calc.pfc': PfcCalc,
    'calc.earthing': EarthingCalc,
    'calc.bonding': BondingCalc,
    'calc.rcd': RcdCalc,
    'calc.conduit': ConduitCalc,
    'calc.ncc-lighting': NccCalc,
    'calc.pv': PvCalc,
    'calc.battery': BatteryCalc,
    'calc.hot-water': HotWaterCalc,
    'calc.phase-balance': PhaseCalc,
    'calc.verification': VerifyCalc,
  }[calcId]!;
  return (
    <div className="space-y-3">
      {mode === 'training' && <TrainingBanner />}
      <Card
        title={TITLES[calcId]}
        actions={
          <>
            <Link to={`/library/${calcId}`} className="text-sm text-blue-800 underline">
              Reference
            </Link>
            <Link to="/calc" className="text-sm text-blue-800 underline">
              All calculators
            </Link>
          </>
        }
      >
        <div className="mb-3 grid grid-cols-2 gap-3 sm:max-w-xl sm:grid-cols-3">
          <Field label="Data">
            <Select value={mode} onChange={setMode} options={[{ value: 'licensed', label: 'Entered Standards data' }, { value: 'training', label: 'Training values' }]} />
          </Field>
          <Field label="State">
            <Select value={state} onChange={changeState} options={JURISDICTIONS.map((x) => ({ value: x.id, label: x.status === 'template' ? `${x.id} (template)` : x.id }))} />
          </Field>
          <Field label="Distributor">
            <Select value={dnsp} onChange={setDnsp} options={jurisdiction(state).distributors.map((d) => ({ value: d.id, label: d.name }))} />
          </Field>
        </div>
        <Comp ctx={ctx} />
      </Card>
    </div>
  );
}
