import { db } from '../../store/db';
import { useSettings } from '../../store/hooks';
import type { AppSettings } from '../../store/db';
import { Card, DISCLAIMER, Field, TextInput } from '../components/ui';
import { toPngDataUrl } from '../image';

export function Settings() {
  const s = useSettings();
  const set = (patch: Partial<AppSettings>) => void db.settings.put({ ...s, ...patch });
  return (
    <div className="space-y-4">
      <Card title="Report details">
        <p className="mb-3 text-sm text-slate-600">Printed on reports and schedules made on this device.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Your name">
            <TextInput value={s.userName} onChange={(v) => set({ userName: v })} />
          </Field>
          <Field label="Company name">
            <TextInput value={s.company} onChange={(v) => set({ company: v })} />
          </Field>
          <Field label="Electrician licence number">
            <TextInput value={s.licenceNo} onChange={(v) => set({ licenceNo: v })} />
          </Field>
          <Field label="REC number">
            <TextInput value={s.recNo} onChange={(v) => set({ recNo: v })} />
          </Field>
          <Field label="Logo">
            <input
              type="file"
              accept="image/*"
              className="text-sm"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const r = new FileReader();
                r.onload = () =>
                  toPngDataUrl(String(r.result))
                    .then((png) => set({ logoDataUrl: png }))
                    .catch(() => alert('That image could not be read. Try a PNG or JPEG.'));
                r.readAsDataURL(f);
              }}
            />
          </Field>
          {s.logoDataUrl && <img src={s.logoDataUrl} alt="Logo" className="h-16 object-contain" />}
        </div>
      </Card>
      <Card title="Disclaimer">
        <p className="text-sm text-slate-700">{DISCLAIMER}</p>
      </Card>
    </div>
  );
}
