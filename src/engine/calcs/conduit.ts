// calc.conduit – conduit fill: Σ cable area ÷ conduit internal area ≤ maximum fill.
import { CONDUIT_NOMINAL_MM, CONDUIT_TYPES, cableType } from '../../data/catalogue';
import { Builder, fmt, round } from '../builder';
import { EDITION_NOTE, MissingData } from '../types';
import type { CalcContext, CalcResult, Flag } from '../types';

export interface ConduitCable {
  label: string;
  cableTypeId: string;
  sizeMm2: number;
  count: number;
}

export interface ConduitInput {
  name: string;
  typeId: string;
  nominalMm: number;
  cables: ConduitCable[];
  extras: { label: string; odMm: number; qty: number }[];
  conduitId?: string;
  /** Extra flags from the pipeline (e.g. grouping cross-checks). */
  extraFlags?: Flag[];
}

export interface ConduitOutput {
  fillPct: number | null;
  maxPct: number | null;
  cables: number;
}

export const CONDUIT_REFS = [
  { standard: 'AS/NZS 3000', ref: 'Wiring systems – installation of cables in conduit; Appendix C (cables in conduit)', note: EDITION_NOTE },
  { standard: 'Manufacturer', ref: 'Cable outside dimensions and conduit internal diameters' },
];

function cableArea(b: Builder, typeId: string, size: number): { area: number; how: string } {
  const r = b.row('MFR.CABLE_OD', (x) => x.cable === typeId && x.size_mm2 === size, `${cableType(typeId)?.name ?? typeId} ${size} mm²`);
  const desc = `${cableType(typeId)?.name ?? typeId} ${size} mm²`;
  if (typeof r.od_mm === 'number') {
    b.record('MFR.CABLE_OD', `${desc} – outside diameter`, r.od_mm);
    return { area: (Math.PI * r.od_mm ** 2) / 4, how: `π × ${r.od_mm}² / 4` };
  }
  if (typeof r.width_mm === 'number' && typeof r.height_mm === 'number') {
    b.record('MFR.CABLE_OD', `${desc} – width × height`, `${r.width_mm} × ${r.height_mm}`);
    return { area: r.width_mm * r.height_mm, how: `${r.width_mm} × ${r.height_mm} (flat)` };
  }
  b.record('MFR.CABLE_OD', desc, null);
  throw new MissingData('MFR.CABLE_OD', `Cable outside dimensions: no value for ${desc}`);
}

/** Internal diameter, or null if not entered. */
function conduitId(b: Builder, typeId: string, nominal: number, quiet = false): number | null {
  const name = CONDUIT_TYPES.find((t) => t.id === typeId)?.name ?? typeId;
  if (quiet) {
    const t = b.ctx.data.get('MFR.CONDUIT_ID');
    const v = t?.data?.rows.find((r) => r.conduit === typeId && r.nominal_mm === nominal)?.id_mm;
    return typeof v === 'number' ? v : null;
  }
  return b.value('MFR.CONDUIT_ID', (r) => r.conduit === typeId && r.nominal_mm === nominal, 'id_mm', `${name} ${nominal} mm`);
}

export function runConduit(ctx: CalcContext, input: ConduitInput): CalcResult<ConduitOutput> {
  const b = new Builder(ctx, 'calc.conduit', `Conduit – ${input.name}`, CONDUIT_REFS);
  const out: ConduitOutput = { fillPct: null, maxPct: null, cables: 0 };
  try {
    let total = 0;
    let n = 0;
    for (const c of input.cables) {
      const a = cableArea(b, c.cableTypeId, c.sizeMm2);
      total += a.area * c.count;
      n += c.count;
      b.line({ label: c.label, formula: c.count > 1 ? `${c.count} × A` : 'A', substitution: `${c.count} × ${a.how}`, value: round(a.area * c.count, 1), unit: 'mm²' });
    }
    for (const x of input.extras) {
      const a = (Math.PI * x.odMm ** 2) / 4;
      total += a * x.qty;
      n += x.qty;
      b.line({ label: x.label, substitution: `${x.qty} × π × ${x.odMm}² / 4`, value: round(a * x.qty, 1), unit: 'mm²', note: 'entered by designer' });
    }
    out.cables = n;
    if (!n) {
      b.flag({ severity: 'warn', code: 'conduit-empty', message: `${input.name}: no cables assigned to this conduit.` });
      return b.result(null, out);
    }
    b.line({ label: 'Total cable area', formula: 'A_cables = Σ A_i', value: round(total, 1), unit: 'mm²', note: `${n} cable(s)` });
    const di = conduitId(b, input.typeId, input.nominalMm)!;
    const ac = (Math.PI * di ** 2) / 4;
    b.line({ label: 'Conduit internal area', formula: 'A_conduit = π D_i² / 4', substitution: `π × ${di}² / 4 (${input.nominalMm} mm nominal)`, value: round(ac, 1), unit: 'mm²' });
    const maxPct = b.value('AS3000.CONDUIT_FILL', (r) => r.cables === Math.min(n, 3), 'max_fill_pct', `maximum fill, ${Math.min(n, 3)}${n >= 3 ? ' or more' : ''} cable(s)`);
    const fill = (100 * total) / ac;
    out.fillPct = fill;
    out.maxPct = maxPct;
    const ok = fill <= maxPct;
    b.line({ label: 'Fill', formula: 'F = A_cables / A_conduit ≤ F_max', substitution: `${fmt(total, 1)} / ${fmt(ac, 1)} = ${fmt(fill, 1)} % ${ok ? '≤' : '>'} ${maxPct} %`, value: ok ? 'PASS' : 'FAIL' });
    if (!ok) {
      const fixes = [];
      for (const nom of CONDUIT_NOMINAL_MM) {
        if (nom <= input.nominalMm) continue;
        const d = conduitId(b, input.typeId, nom, true);
        if (d == null) continue;
        const f = (100 * total) / ((Math.PI * d ** 2) / 4);
        if (f <= maxPct) {
          fixes.push({ label: `Use ${nom} mm conduit (fill ${fmt(f, 1)} %)`, patch: input.conduitId ? { target: 'conduit' as const, id: input.conduitId, changes: { nominalMm: nom } } : undefined });
          break;
        }
      }
      fixes.push({ label: 'Split the cables over two conduits' });
      b.flag({ severity: 'fail', code: 'conduit-fill', message: `${input.name}: fill ${fmt(fill, 1)} % exceeds ${maxPct} %.`, why: 'Cables could be damaged when drawn in, and an over-full conduit runs hotter.', fixes });
    }
    for (const f of input.extraFlags ?? []) b.flag(f);
    return b.result(ok, out);
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, out);
    throw e;
  }
}
