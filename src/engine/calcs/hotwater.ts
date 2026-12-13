// calc.hot-water – water heater circuit current (incl. boost element) and controlled-load notes.
import { DEVICE_RATINGS_A } from '../../data/catalogue';
import { Builder, fmt, round } from '../builder';
import { EDITION_NOTE } from '../types';
import type { CalcContext, CalcResult, Fix } from '../types';

export interface HotWaterInput {
  label: string;
  kind: 'hws_storage' | 'hws_heatpump' | 'hws_instant';
  powerW: number;
  boostW?: number;
  boostSimultaneous?: boolean;
  controlledLoad?: boolean;
  circuitId?: string;
  deviceA?: number;
  izA?: number | null;
}

export const HW_REFS = [
  { standard: 'AS/NZS 3000', ref: 'Appendix C – water heater allowances; Clause 2.5 – coordination', note: EDITION_NOTE },
  { standard: 'Victorian SIR / distributor', ref: 'Controlled-load (off-peak) supply arrangements' },
  { standard: 'Manufacturer', ref: 'Water heater circuit requirements, boost element' },
];

export function runHotWater(ctx: CalcContext, h: HotWaterInput): CalcResult<{ designA: number }> {
  const b = new Builder(ctx, 'calc.hot-water', `Hot water – ${h.label}`, HW_REFS);
  const u = 230;
  const iMain = h.powerW / u;
  b.line({ label: h.kind === 'hws_heatpump' ? 'Compressor / main input current' : 'Element current', formula: 'I = P / U₀', substitution: `${h.powerW} / ${u}`, value: round(iMain), unit: 'A' });
  let iB = iMain;
  if (h.boostW) {
    const iBoost = h.boostW / u;
    iB = h.boostSimultaneous ? iMain + iBoost : Math.max(iMain, iBoost);
    b.line({
      label: 'Design current with boost',
      formula: h.boostSimultaneous ? 'I_B = I_main + I_boost' : 'I_B = max(I_main, I_boost)',
      substitution: `${fmt(iMain)} ${h.boostSimultaneous ? '+' : ','} ${fmt(iBoost)}`,
      value: round(iB),
      unit: 'A',
    });
  } else if (h.kind === 'hws_heatpump') {
    b.flag({ severity: 'info', code: 'hw-boost', message: 'No boost element entered – check the heat pump datasheet for an electric boost element.' });
  }
  let ok: boolean | null = true;
  if (!h.circuitId || h.deviceA == null) {
    ok = null;
    b.flag({ severity: 'warn', code: 'hw-no-circuit', message: `${h.label} is not assigned to a circuit.` });
  } else {
    const okB = iB <= h.deviceA;
    const okZ = h.izA == null || h.deviceA <= h.izA;
    b.line({ label: 'Coordination', formula: 'I_B ≤ I_N ≤ I_z', substitution: `${fmt(iB)} ≤ ${h.deviceA} ≤ ${h.izA != null ? fmt(h.izA) : '—'}`, value: okB && okZ ? 'PASS' : 'FAIL' });
    if (!okB) {
      ok = false;
      const next = DEVICE_RATINGS_A.find((r) => r >= iB);
      const fixes: Fix[] = next ? [{ label: `Use a ${next} A device (then re-check the cable)`, patch: { target: 'circuit', id: h.circuitId, changes: { 'device.ratingA': next } } }] : [];
      b.flag({ severity: 'fail', code: 'hw-device', message: `${h.label}: design current ${fmt(iB)} A exceeds the ${h.deviceA} A device.`, fixes });
    }
    if (!okZ) ok = false; // cable flagged in step 4
  }
  if (h.controlledLoad) {
    b.flag({ severity: 'info', code: 'hw-controlled', message: 'Controlled load: confirm the distributor still offers it, and wire through the controlled-load meter element / contactor as the SIR requires.' });
    if (h.kind === 'hws_heatpump') b.flag({ severity: 'warn', code: 'hw-hp-window', message: 'Heat pump on a controlled-load window – check its recovery time fits the window (manufacturer).' });
    if (h.kind === 'hws_instant') b.flag({ severity: 'warn', code: 'hw-instant-controlled', message: 'Instantaneous water heaters cannot work on a time-switched controlled load.' });
  }
  b.line({ label: 'Maximum demand', note: 'Water heaters are included in step 1 under the Table C1 water-heater group.' });
  return b.result(ok, { designA: iB });
}
