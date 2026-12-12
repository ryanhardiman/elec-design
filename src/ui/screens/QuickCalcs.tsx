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
import { DNSP_NAMES_LIST } from '../../data/tables';
import { useDataProvider } from '../../store/hooks';
import { CableEditor, RouteEditor } from '../components/CableRoute';
import { ResultView } from '../components/ResultView';
import { Card, Field, NumberInput, Select, TrainingBanner } from '../components/ui';
import { DEFAULT_ROUTE } from '../../engine/project';

export const QUICK_CALC_IDS = ['calc.md', 'calc.cooking', 'calc.ccc', 'calc.vd', 'calc.ev'];

const TITLES: Record<string, string> = {
  'calc.md': 'Maximum demand',
  'calc.cooking': 'Oven, cooktop and range demand',
  'calc.ccc': 'Cable capacity with derating',
  'calc.vd': 'Voltage drop',
  'calc.ev': 'EV charger load',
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
  const [dnsp, setDnsp] = useState('powercor');
  const data = useDataProvider(mode);
  const ctx: CalcContext = { data, state: 'VIC', distributorId: dnsp };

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
  const Comp = { 'calc.md': MdCalc, 'calc.cooking': CookingCalc, 'calc.ccc': CccCalc, 'calc.vd': VdCalc, 'calc.ev': EvCalc }[calcId]!;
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
        <div className="mb-3 grid grid-cols-2 gap-3 sm:max-w-md">
          <Field label="Data">
            <Select value={mode} onChange={setMode} options={[{ value: 'licensed', label: 'Entered Standards data' }, { value: 'training', label: 'Training values' }]} />
          </Field>
          <Field label="Distributor">
            <Select value={dnsp} onChange={setDnsp} options={DNSP_NAMES_LIST.map((d) => ({ value: d.id, label: d.name }))} />
          </Field>
        </div>
        <Comp ctx={ctx} />
      </Card>
    </div>
  );
}
