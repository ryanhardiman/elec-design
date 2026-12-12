import { cableType } from '../../../data/catalogue';
import { useSettings } from '../../../store/hooks';
import { Button, Card, DISCLAIMER } from '../../components/ui';
import type { ProjectProps } from './ProjectLayout';

const n = (v: number | null | undefined, dp = 2) => (v == null ? '—' : v.toFixed(dp));

export function Schedule({ project: p, design }: ProjectProps) {
  const settings = useSettings();
  const cm = p.sections.find((s) => s.kind === 'consumer_mains');
  return (
    <div className="space-y-4">
      <div className="no-print flex justify-end">
        <Button onClick={() => window.print()}>Print / save as PDF</Button>
      </div>
      <div className="hidden text-sm print:block">
        <h1 className="text-lg font-bold">Circuit schedule – {p.name}</h1>
        <div>
          {p.client.name} · {p.site.address} {p.site.suburb} {p.site.postcode}
        </div>
        <div>
          {settings.company} {settings.licenceNo && `· Licence ${settings.licenceNo}`} {settings.recNo && `· REC ${settings.recNo}`}
        </div>
        {p.dataMode === 'training' && <div className="font-bold">TRAINING DATA – NOT FOR DESIGN</div>}
      </div>
      <Card title="Supply">
        <p className="text-sm">
          {p.supply.phases === 1 ? 'Single' : 'Three'} phase, {p.supply.service} service. Maximum demand {n(design.summary.maxDemandA)} A.
          {cm && ` Consumer mains ${cm.cable.sizeMm2} mm² ${cableType(cm.cable.typeId)?.name ?? ''}, ${cm.route.lengthM} m.`}
        </p>
      </Card>
      {p.boards.map((b) => {
        const cs = p.circuits.filter((c) => c.boardId === b.id);
        const feeder = p.sections.find((s) => s.toBoardId === b.id);
        return (
          <Card key={b.id} title={`${b.name}${b.location ? ` – ${b.location}` : ''}`}>
            {feeder && feeder.kind === 'submain' && (
              <p className="mb-2 text-xs text-slate-600">
                Fed by {feeder.name}: {feeder.cable.sizeMm2} mm² {cableType(feeder.cable.typeId)?.name}, {feeder.route.lengthM} m, {feeder.deviceRatingA ?? '—'} A
              </p>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="text-slate-500">
                  <tr>
                    {['Cct', 'Description', 'Device', 'I_N (A)', 'Cable', 'Length (m)', 'I_B (A)', 'I_z (A)', 'V_d (V)', 'Total VD %'].map((h) => (
                      <th key={h} className="whitespace-nowrap py-1 pr-3 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {cs.map((c) => {
                    const o = design.circuits[c.id];
                    const bad = (o?.izA != null && o.izA < c.device.ratingA) || (o?.runningPct != null && o.runningPct > 5);
                    return (
                      <tr key={c.id} className={`border-t border-slate-100 ${bad ? 'bg-red-50' : ''}`}>
                        <td className="py-1 pr-3 font-semibold">{c.number}</td>
                        <td className="pr-3">{c.description}</td>
                        <td className="whitespace-nowrap pr-3">
                          {c.device.type} {c.device.curve}
                        </td>
                        <td className="pr-3">{c.device.ratingA}</td>
                        <td className="whitespace-nowrap pr-3">
                          {c.cable.sizeMm2} mm² {cableType(c.cable.typeId)?.name.split(',')[0]}
                        </td>
                        <td className="pr-3">{c.route.lengthM}</td>
                        <td className="pr-3 font-mono">{n(o?.designA)}</td>
                        <td className="pr-3 font-mono">{n(o?.izA)}</td>
                        <td className="pr-3 font-mono">{n(o?.vdV)}</td>
                        <td className="pr-3 font-mono">{n(o?.runningPct)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        );
      })}
      <p className="text-xs text-slate-500">
        RCD allocation, loop impedance and fault current columns are added in later stages. {DISCLAIMER}
      </p>
    </div>
  );
}
