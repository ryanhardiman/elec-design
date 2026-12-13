// calc.battery – battery DC current, cable and protection, backup time and installation checks (AS/NZS 5139).
import { Builder, fmt, round } from '../builder';
import { EDITION_NOTE, MissingData } from '../types';
import type { CalcContext, CalcResult, ProjectPatch } from '../types';
import type { BatterySystem } from '../project';

export interface BatteryOutput {
  iDcMaxA: number;
  backupH: number | null;
}

export const BATTERY_REFS = [
  { standard: 'AS/NZS 5139', ref: 'Battery system installation – location, clearances, DC protection and isolation, cables, signage', note: EDITION_NOTE },
  { standard: 'Manufacturer', ref: 'Battery / BESS installation instructions' },
];

const CHECKS: { id: keyof BatterySystem['checks']; label: string }[] = [
  { id: 'location', label: 'Location checked against AS/NZS 5139 restricted locations (not a habitable room, escape route etc.)' },
  { id: 'clearances', label: 'Clearances and barriers checked (AS/NZS 5139 and manufacturer)' },
  { id: 'isolation', label: 'DC isolation and overcurrent protection rated for DC and located as required' },
  { id: 'signage', label: 'Signage and labelling' },
];

export function runBattery(ctx: CalcContext, bat: BatterySystem, inMaxDemand: boolean): CalcResult<BatteryOutput> {
  const b = new Builder(ctx, 'calc.battery', `Battery – ${bat.name || 'system'}`, BATTERY_REFS);
  const iDc = bat.pMaxW / (bat.vMinV * bat.efficiency);
  const out: BatteryOutput = { iDcMaxA: iDc, backupH: null };
  const patch = (changes: Record<string, unknown>): ProjectPatch => ({ target: 'project', id: '', changes });
  try {
    let ok = true;
    b.line({ label: 'Maximum DC current', formula: 'I_dc,max = P_max / (V_batt,min × η)', substitution: `${bat.pMaxW} / (${bat.vMinV} × ${bat.efficiency})`, value: round(iDc), unit: 'A', note: 'Use the minimum battery voltage, not nominal.' });
    let k = bat.kBatt ?? null;
    if (k == null) k = b.value('AS5139.RULES', (r) => r.rule === 'k_batt', 'value', 'battery current factor');
    else b.line({ label: 'Current factor', substitution: 'manufacturer value', value: k });
    const iReq = iDc * k;
    b.line({ label: 'Required capacity', formula: 'I_dc,max × k', substitution: `${fmt(iDc)} × ${k}`, value: round(iReq), unit: 'A' });
    const iN = bat.dcDevice.ratingA;
    if (iN == null) b.flag({ severity: 'warn', code: 'bat-no-device', message: 'Enter the DC protective device rating.' });
    else {
      const dOk = iN >= iDc;
      b.line({ label: 'DC protective device', formula: 'I_N ≥ I_dc,max', substitution: `${iN} A ${dOk ? '≥' : '<'} ${fmt(iDc)} A`, value: dOk ? 'PASS' : 'FAIL' });
      if (!dOk) {
        ok = false;
        b.flag({ severity: 'fail', code: 'bat-device', message: `DC device ${iN} A is below the maximum DC current ${fmt(iDc)} A.`, fixes: [{ label: 'Use a larger DC-rated device (check the manufacturer’s requirement)' }] });
      }
    }
    if (!bat.dcDevice.dcRated) {
      ok = false;
      b.flag({ severity: 'fail', code: 'bat-ac-device', message: 'The battery protective device is not marked as DC rated.', why: 'AC-rated breakers may not interrupt a DC fault.', fixes: [{ label: 'Use a DC-rated device (and tick “DC rated”)', patch: patch({ 'battery.dcDevice.dcRated': true }) }] });
    }
    if (bat.cableIzA == null) b.flag({ severity: 'warn', code: 'bat-no-iz', message: 'Enter the DC cable’s derated current rating to check it.' });
    else {
      const need = Math.max(iReq, iN ?? 0);
      const cOk = bat.cableIzA >= need;
      b.line({ label: 'DC cable', formula: 'I_z ≥ max(I_dc,max × k, I_N)', substitution: `${bat.cableIzA} A ${cOk ? '≥' : '<'} ${fmt(need)} A`, value: cOk ? 'PASS' : 'FAIL' });
      if (!cOk) {
        ok = false;
        b.flag({ severity: 'fail', code: 'bat-cable', message: `DC cable rating ${bat.cableIzA} A is below ${fmt(need)} A.`, fixes: [{ label: 'Use a larger DC cable and enter its derated rating' }] });
      }
    }
    if (bat.iscKa != null) {
      if (bat.dcDevice.breakingkA == null) b.flag({ severity: 'warn', code: 'bat-no-kA', message: 'Enter the DC device breaking capacity to check it against the battery fault current.' });
      else {
        const kOk = bat.dcDevice.breakingkA >= bat.iscKa;
        b.line({ label: 'DC breaking capacity', substitution: `${bat.dcDevice.breakingkA} kA ${kOk ? '≥' : '<'} ${bat.iscKa} kA prospective`, value: kOk ? 'PASS' : 'FAIL' });
        if (!kOk) {
          ok = false;
          b.flag({ severity: 'fail', code: 'bat-kA', message: `DC device breaking capacity ${bat.dcDevice.breakingkA} kA is below the battery fault current ${bat.iscKa} kA.`, fixes: [{ label: `Use a device rated ≥ ${bat.iscKa} kA DC`, patch: patch({ 'battery.dcDevice.breakingkA': bat.iscKa }) }] });
        }
      }
    } else b.flag({ severity: 'warn', code: 'bat-no-isc', message: 'Enter the manufacturer’s prospective DC short-circuit current.' });

    const usable = bat.energyKwh * bat.dod;
    b.line({ label: 'Usable energy', formula: 'E = E_nominal × DoD', substitution: `${bat.energyKwh} × ${bat.dod}`, value: round(usable), unit: 'kWh' });
    if (bat.backupW) {
      out.backupH = (usable * 1000) / bat.backupW;
      b.line({ label: 'Backup time', formula: 't = E_usable / P_backup', substitution: `${fmt(usable)} kWh / ${bat.backupW} W`, value: round(out.backupH, 1), unit: 'h' });
    }
    for (const c of CHECKS) {
      b.line({ label: c.label, value: bat.checks[c.id] ? 'DONE' : 'TO DO' });
      if (!bat.checks[c.id]) b.flag({ severity: 'warn', code: `bat-check-${c.id}`, message: `Not confirmed: ${c.label}.`, fixes: [{ label: 'Mark as checked', patch: patch({ [`battery.checks.${c.id}`]: true }) }] });
    }
    if (bat.chargeFromGrid && !inMaxDemand) b.flag({ severity: 'warn', code: 'bat-md', message: 'The battery charges from the grid but no “battery charging” load is in the maximum demand. Add it on the Loads tab.' });
    if (!bat.chargeFromGrid) b.flag({ severity: 'info', code: 'bat-pv-only', message: 'Battery charges from PV only – not added to maximum demand.' });
    return b.result(ok, out);
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, out);
    throw e;
  }
}
