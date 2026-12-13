import { useMemo } from 'react';
import type { CircuitTest, TestRecord } from '../../../engine/project';
import { runVerification } from '../../../engine/verify';
import { ResultView } from '../../components/ResultView';
import { Card, Field, NumberInput, OkBadge, RefLink, Select, TextInput } from '../../components/ui';
import type { ProjectProps } from './ProjectLayout';

const yesNo = (v: boolean | undefined) => (v == null ? '' : v ? 'yes' : 'no');
const fromYesNo = (v: string) => (v === '' ? undefined : v === 'yes');

export function Testing({ project: p, update, design, data, applyFix }: ProjectProps) {
  const t: TestRecord = p.tests ?? { circuits: {} };
  const set = (next: Partial<TestRecord>) => update({ ...p, tests: { ...t, ...next } });
  const setC = (id: string, next: CircuitTest) => set({ circuits: { ...t.circuits, [id]: next } });
  const items = useMemo(() => runVerification(p, design, data), [p, design, data]);
  const inst = items.find((i) => i.id === 'installation')!;
  const done = items.filter((i) => i.id !== 'installation' && i.result.ok === true).length;

  return (
    <div className="space-y-4">
      <Card title="Completion tests">
        <p className="mb-3 text-xs text-slate-600">
          Record the measured values after installation. Each circuit is compared with the design (expected R_phe, Z_s,max corrected to operating temperature) and the
          test limits. <RefLink calcId="calc.verification">How it works</RefLink>
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          <Field label="Test date">
            <input type="date" className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm" value={t.date ?? ''} onChange={(e) => set({ date: e.target.value || undefined })} />
          </Field>
          <Field label="Tested by">
            <TextInput value={t.tester ?? ''} onChange={(v) => set({ tester: v })} />
          </Field>
          <Field label="Instrument (make, serial)">
            <TextInput value={t.instrument ?? ''} onChange={(v) => set({ instrument: v })} />
          </Field>
          <Field label="Temperature at test (°C)" hint="Blank = 20 °C">
            <NumberInput value={t.testTempC} onChange={(v) => set({ testTempC: v })} />
          </Field>
          <Field label="Measured Z_ext (Ω)">
            <NumberInput value={t.zExtMeasOhm} onChange={(v) => set({ zExtMeasOhm: v })} />
          </Field>
          <Field label="Main earth conductor (Ω)">
            <NumberInput value={t.mecOhm} onChange={(v) => set({ mecOhm: v })} />
          </Field>
          <Field label="IR whole installation (MΩ)" hint="Optional">
            <NumberInput value={t.irInstallationMOhm} onChange={(v) => set({ irInstallationMOhm: v })} />
          </Field>
        </div>
        <div className="mt-3">
          <ResultView result={inst.result} title="Installation" onFix={applyFix} />
        </div>
        <p className="mt-3 text-sm">
          {done} of {p.circuits.length} circuits fully tested and passing.
        </p>
      </Card>

      {p.circuits.map((c) => {
        const ct = t.circuits[c.id] ?? {};
        const r = items.find((i) => i.id === c.id)!.result;
        const o = design.circuits[c.id];
        const rcd = !!o?.rcd && o.rcd !== 'none';
        return (
          <details key={c.id} className="rounded-lg border border-slate-200 bg-white">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span>
                <b>{c.number}</b> {c.description}
                <span className="text-xs text-slate-500"> · expected R_phe {(r.outputs as { rpheCalcOhm: number }).rpheCalcOhm.toFixed(3)} Ω · Z_s max {o?.zsMaxOhm != null ? `${o.zsMaxOhm.toFixed(3)} Ω` : '—'}</span>
              </span>
              <OkBadge ok={r.ok} />
            </summary>
            <div className="space-y-3 border-t border-slate-100 p-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <Field label="R_phe (Ω)">
                  <NumberInput value={ct.rpheOhm} onChange={(v) => setC(c.id, { ...ct, rpheOhm: v })} />
                </Field>
                <Field label="Z_s measured (Ω)" hint="optional">
                  <NumberInput value={ct.zsMeasOhm} onChange={(v) => setC(c.id, { ...ct, zsMeasOhm: v })} />
                </Field>
                <Field label="IR (MΩ)">
                  <NumberInput value={ct.irMOhm} onChange={(v) => setC(c.id, { ...ct, irMOhm: v })} />
                </Field>
                <Field label="Polarity OK">
                  <Select value={yesNo(ct.polarityOk)} onChange={(v) => setC(c.id, { ...ct, polarityOk: fromYesNo(v) })} options={[{ value: '', label: '—' }, { value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} />
                </Field>
                <Field label="Connections OK">
                  <Select value={yesNo(ct.connectionsOk)} onChange={(v) => setC(c.id, { ...ct, connectionsOk: fromYesNo(v) })} options={[{ value: '', label: '—' }, { value: 'yes', label: 'Yes' }, { value: 'no', label: 'No' }]} />
                </Field>
                {rcd && (
                  <Field label="RCD trip (ms)">
                    <NumberInput value={ct.rcdTripMs} onChange={(v) => setC(c.id, { ...ct, rcdTripMs: v })} />
                  </Field>
                )}
              </div>
              <ResultView result={r} title="Test check" onFix={applyFix} />
            </div>
          </details>
        );
      })}
    </div>
  );
}
