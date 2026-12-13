import { useState } from 'react';
import { Link } from 'react-router-dom';
import regularUrl from 'dejavu-fonts-ttf/ttf/DejaVuSansCondensed.ttf?url';
import boldUrl from 'dejavu-fonts-ttf/ttf/DejaVuSansCondensed-Bold.ttf?url';
import { useDataProvider, useSettings } from '../../../store/hooks';
import { Button, Card, OkBadge } from '../../components/ui';
import { toPngDataUrl } from '../../image';
import type { ProjectProps } from './ProjectLayout';

async function base64Of(url: string): Promise<string> {
  const buf = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

export function Report({ project: p, design }: ProjectProps) {
  const settings = useSettings();
  const data = useDataProvider(p.dataMode);
  const [working, setWorking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const s = design.summary;
  const missing = [!settings.company && 'company name', !settings.licenceNo && 'licence number', !settings.recNo && 'REC number', !settings.userName && 'your name'].filter(Boolean);

  const make = async () => {
    setBusy(true);
    setError('');
    try {
      const [{ buildReport }, regular, bold] = await Promise.all([import('../../../report/pdf'), base64Of(regularUrl), base64Of(boldUrl)]);
      let logo: string | undefined;
      if (settings.logoDataUrl) logo = await toPngDataUrl(settings.logoDataUrl).catch(() => undefined);
      const doc = buildReport(p, design, data, { ...settings, logoDataUrl: logo }, { working, appName: 'AU Elec Design' }, { regular, bold });
      const safe = p.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'project';
      doc.save(`${safe}-design-report.pdf`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card title="Design report (PDF)">
        <p className="mb-3 text-sm text-slate-600">
          Includes project and supply details, a summary of every step, items to resolve with suggested fixes, the circuit schedule, the calculations, the
          Standards data used (with editions) and the disclaimer. Your company details and logo come from <Link to="/settings" className="text-blue-800 underline">Settings</Link>.
        </p>
        {missing.length > 0 && (
          <p className="mb-3 rounded bg-amber-50 p-2 text-sm text-amber-900">
            Not set yet: {missing.join(', ')}. <Link to="/settings" className="underline">Add them in Settings</Link>.
          </p>
        )}
        {p.dataMode === 'training' && <p className="mb-3 rounded bg-red-50 p-2 text-sm font-semibold text-red-800">This project uses training data. Every page will be marked NOT FOR DESIGN.</p>}
        {(s.fails > 0 || s.incomplete > 0) && (
          <p className="mb-3 rounded bg-red-50 p-2 text-sm text-red-800">
            The design has {s.fails} failing and {s.incomplete} incomplete check(s). They will be listed under “Items to resolve”.
          </p>
        )}
        <label className="mb-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={working} onChange={(e) => setWorking(e.target.checked)} />
          Include full working for every calculation (longer report)
        </label>
        <Button kind="primary" onClick={make} disabled={busy}>
          {busy ? 'Making PDF…' : 'Download PDF report'}
        </Button>
        {error && <p className="mt-2 text-sm text-red-700">Could not make the report: {error}</p>}
      </Card>
      <Card title="What will be reported">
        <ul className="divide-y divide-slate-100 text-sm">
          {design.steps.map((st) => {
            const r = st.items.map((i) => i.result);
            const ok = !st.available || !r.length ? undefined : r.some((x) => x.ok === false) ? false : r.some((x) => x.ok === null) ? null : true;
            return (
              <li key={st.id} className="flex items-center justify-between gap-2 py-1.5">
                <span>
                  {st.n}. {st.title}
                </span>
                {ok === undefined ? <span className="text-xs text-slate-500">{st.available ? 'nothing to check' : 'not in this version'}</span> : <OkBadge ok={ok} />}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
