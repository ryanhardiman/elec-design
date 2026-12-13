// calc.pv – PV string voltages (cold V_oc, hot V_mp), current factor, array/inverter ratio, DC voltage drop,
// AC voltage rise to the point of supply and export limit.
import { Builder, fmt, round } from '../builder';
import { copperResistance } from '../physics';
import { conductorR } from './conductors';
import { EDITION_NOTE, MissingData } from '../types';
import type { CalcContext, CalcResult, Fix, ProjectPatch } from '../types';
import type { PvSystem } from '../project';

export interface AcPathItem {
  name: string;
  sizeMm2: number;
  lengthM: number;
  ratingTempC: number;
  /** For the inverter circuit: sizes to try and a patch to apply. */
  sizes?: readonly number[];
  patch?: (sizeMm2: number) => ProjectPatch;
}

export interface PvInput {
  pv: PvSystem;
  /** Inverter circuit first, then upstream sections to the point of supply. Empty = not linked. */
  acPath: AcPathItem[];
}

export interface PvOutput {
  vocModuleMaxV: number | null;
  stringVocMaxV: number | null;
  ratio: number | null;
  risePct: number | null;
  arrayKw: number;
}

export const PV_REFS = [
  { standard: 'AS/NZS 5033', ref: 'PV array maximum voltage, current factors, cable selection, string protection', note: EDITION_NOTE },
  { standard: 'AS/NZS 4777.1', ref: 'Inverter installation – AC voltage rise', note: EDITION_NOTE },
  { standard: 'Scheme rules', ref: 'Array to inverter capacity ratio' },
  { standard: 'Distributor', ref: 'Export limits (distributor dependent)' },
];

const pvPatch = (changes: Record<string, unknown>): ProjectPatch => ({ target: 'project', id: '', changes });

export function runPv(ctx: CalcContext, input: PvInput): CalcResult<PvOutput> {
  const { pv } = input;
  const b = new Builder(ctx, 'calc.pv', 'Solar PV', PV_REFS);
  const m = pv.module;
  const nTotal = pv.mppts.reduce((s, x) => s + x.strings * x.modulesPerString, 0);
  const out: PvOutput = { vocModuleMaxV: null, stringVocMaxV: null, ratio: null, risePct: null, arrayKw: (nTotal * m.pmaxW) / 1000 };
  try {
    let ok = true;
    b.line({ label: 'Module', substitution: `${m.name || 'module'}: P ${m.pmaxW} W, V_oc ${m.vocV} V, V_mp ${m.vmpV} V, I_sc ${m.iscA} A, I_mp ${m.impA} A, β_Voc ${m.betaVocPct} %/°C` });
    b.line({ label: 'Array', substitution: pv.mppts.map((x, i) => `MPPT ${i + 1}: ${x.strings} × ${x.modulesPerString}`).join('; '), value: round(out.arrayKw), unit: 'kW', note: `${nTotal} modules` });

    // Cold V_oc
    const bVoc = m.betaVocPct / 100;
    const vocMax = m.vocV * (1 + bVoc * (pv.site.tMinC - 25));
    out.vocModuleMaxV = vocMax;
    b.line({ label: 'Module V_oc at T_min', formula: 'V_oc,max = V_oc × [1 + β_Voc (T_min − 25)]', substitution: `${m.vocV} × [1 + (${round(bVoc, 5)})(${pv.site.tMinC} − 25)]`, value: round(vocMax), unit: 'V' });
    const vDom = b.value('AS5033.RULES', (r) => r.rule === 'v_domestic_max', 'value', 'domestic PV array voltage limit');
    const vLimit = Math.min(vDom, pv.inverter.maxDcV);
    b.line({ label: 'String voltage limit', substitution: `min(domestic ${vDom} V, inverter ${pv.inverter.maxDcV} V)`, value: vLimit, unit: 'V' });
    let worstVoc = 0;
    pv.mppts.forEach((x, i) => {
      const v = x.modulesPerString * vocMax;
      worstVoc = Math.max(worstVoc, v);
      const sOk = v <= vLimit;
      b.line({ label: `MPPT ${i + 1} – string V_oc (cold)`, formula: 'N_s × V_oc,max ≤ limit', substitution: `${x.modulesPerString} × ${fmt(vocMax)} = ${fmt(v, 1)} V ${sOk ? '≤' : '>'} ${vLimit} V`, value: sOk ? 'PASS' : 'FAIL' });
      if (!sOk) {
        ok = false;
        const nMax = Math.floor(vLimit / vocMax);
        const fixes: Fix[] = [];
        const k = Math.ceil(x.modulesPerString / nMax);
        if (pv.mppts.length - 1 + k <= pv.inverter.mpptCount) {
          const sizes = Array.from({ length: k }, (_, j) => Math.floor(x.modulesPerString / k) + (j < x.modulesPerString % k ? 1 : 0));
          const mppts = [...pv.mppts.slice(0, i), ...sizes.map((n) => ({ strings: x.strings, modulesPerString: n })), ...pv.mppts.slice(i + 1)];
          fixes.push({ label: `Split into strings of ${sizes.join(' + ')} on separate MPPTs`, patch: pvPatch({ 'pv.mppts': mppts }) });
        }
        fixes.push({ label: `Reduce to ${nMax} modules per string`, patch: pvPatch({ [`pv.mppts.${i}.modulesPerString`]: nMax }) });
        b.flag({ severity: 'fail', code: 'pv-voc', message: `MPPT ${i + 1}: cold string voltage ${fmt(v, 1)} V exceeds ${vLimit} V.`, why: 'On a cold morning the open-circuit voltage rises above the limit for a domestic array or the inverter.', fixes });
      }
    });
    out.stringVocMaxV = worstVoc;

    // Hot V_mp
    if (m.betaVmpPct == null) b.flag({ severity: 'warn', code: 'pv-beta-vmp', message: 'β_Vmp not entered – β_Voc used for the hot V_mp check. Use the datasheet V_mp (or P_max) coefficient where given.' });
    const bVmp = (m.betaVmpPct ?? m.betaVocPct) / 100;
    const vmpHot = m.vmpV * (1 + bVmp * (pv.site.tCellMaxC - 25));
    b.line({ label: 'Module V_mp at T_cell,max', formula: 'V_mp,min = V_mp × [1 + β_Vmp (T_cell,max − 25)]', substitution: `${m.vmpV} × [1 + (${round(bVmp, 5)})(${pv.site.tCellMaxC} − 25)]`, value: round(vmpHot), unit: 'V' });
    pv.mppts.forEach((x, i) => {
      const v = x.modulesPerString * vmpHot;
      const hOk = v >= pv.inverter.mpptMinV;
      b.line({ label: `MPPT ${i + 1} – string V_mp (hot)`, formula: 'N_s × V_mp,min ≥ V_MPPT,min', substitution: `${x.modulesPerString} × ${fmt(vmpHot)} = ${fmt(v, 1)} V ${hOk ? '≥' : '<'} ${pv.inverter.mpptMinV} V`, value: hOk ? 'PASS' : 'FAIL' });
      if (!hOk) {
        ok = false;
        const nMin = Math.ceil(pv.inverter.mpptMinV / vmpHot);
        b.flag({ severity: 'fail', code: 'pv-vmp', message: `MPPT ${i + 1}: hot string voltage ${fmt(v, 1)} V is below the MPPT minimum ${pv.inverter.mpptMinV} V.`, fixes: [{ label: `Use at least ${nMin} modules per string`, patch: pvPatch({ [`pv.mppts.${i}.modulesPerString`]: nMin }) }] });
      }
      if (pv.inverter.mpptMaxV != null) {
        const vCold = x.modulesPerString * m.vmpV * (1 + bVmp * (pv.site.tMinC - 25));
        if (vCold > pv.inverter.mpptMaxV) b.flag({ severity: 'warn', code: 'pv-vmp-high', message: `MPPT ${i + 1}: cold V_mp ${fmt(vCold, 1)} V is above the MPPT range (${pv.inverter.mpptMaxV} V) – output will be clipped on cold days.` });
      }
    });

    // Currents
    const kIsc = b.value('AS5033.RULES', (r) => r.rule === 'k_isc', 'value', 'PV current factor');
    const protN = b.tryValue('AS5033.RULES', (r) => r.rule === 'string_protection_strings', 'value', 'strings needing string protection');
    let worstI = 0;
    pv.mppts.forEach((x, i) => {
      const iMax = kIsc * m.iscA * x.strings;
      worstI = Math.max(worstI, iMax);
      b.line({ label: `MPPT ${i + 1} – design current`, formula: 'I_sc,max = k_Isc × I_sc × N_p', substitution: `${kIsc} × ${m.iscA} × ${x.strings}`, value: round(iMax), unit: 'A' });
      if (pv.inverter.maxInputA != null && m.iscA * x.strings > pv.inverter.maxInputA) {
        b.flag({ severity: 'warn', code: 'pv-inv-current', message: `MPPT ${i + 1}: array I_sc ${fmt(m.iscA * x.strings)} A is above the inverter input limit ${pv.inverter.maxInputA} A – check the inverter datasheet.` });
      }
      if (protN == null) b.flag({ severity: 'warn', code: 'pv-no-prot-rule', message: 'String protection rule (AS5033.RULES string_protection_strings) not entered.' });
      else if (x.strings >= protN) b.flag({ severity: 'warn', code: 'pv-string-prot', message: `MPPT ${i + 1}: ${x.strings} strings in parallel – string overcurrent protection is required. Fit DC-rated string fuses/breakers.` });
    });
    if (pv.dcCable.izA == null) b.flag({ severity: 'warn', code: 'pv-dc-iz', message: 'Enter the PV cable’s derated current rating (manufacturer / AS/NZS 5033) to check it.' });
    else {
      const cOk = pv.dcCable.izA >= worstI;
      b.line({ label: 'PV DC cable', formula: 'I_z ≥ I_sc,max', substitution: `${pv.dcCable.sizeMm2} mm²: ${pv.dcCable.izA} A ${cOk ? '≥' : '<'} ${fmt(worstI)} A`, value: cOk ? 'PASS' : 'FAIL' });
      if (!cOk) {
        ok = false;
        b.flag({ severity: 'fail', code: 'pv-dc-cable', message: `PV cable rating ${pv.dcCable.izA} A is below ${fmt(worstI)} A.`, fixes: [{ label: 'Use a larger PV cable and enter its derated rating' }] });
      }
    }

    // Ratio
    const rMax = b.value('CER.RULES', (r) => r.rule === 'array_inverter_ratio_max', 'value', 'array/inverter ratio limit');
    const ratio = out.arrayKw / pv.inverter.acKw;
    out.ratio = ratio;
    const rOk = ratio <= rMax;
    b.line({ label: 'Array/inverter ratio', formula: 'R = P_array / P_inv ≤ R_max', substitution: `${fmt(out.arrayKw)} / ${pv.inverter.acKw} = ${fmt(ratio)} ${rOk ? '≤' : '>'} ${rMax}`, value: rOk ? 'PASS' : 'FAIL' });
    if (!rOk) {
      ok = false;
      b.flag({
        severity: 'fail',
        code: 'pv-ratio',
        message: `Array/inverter ratio ${fmt(ratio)} exceeds ${rMax}.`,
        fixes: [{ label: `Use an inverter of at least ${fmt(out.arrayKw / rMax, 1)} kW` }, { label: `Reduce the array to ${Math.floor((rMax * pv.inverter.acKw * 1000) / m.pmaxW)} modules` }],
      });
    }

    // DC voltage drop
    const dcMax = b.tryValue('AS5033.RULES', (r) => r.rule === 'dc_vd_max_pct', 'value', 'recommended DC voltage drop');
    const rDc = copperResistance(pv.dcCable.sizeMm2, pv.site.tCellMaxC);
    let worstPct = 0;
    pv.mppts.forEach((x, i) => {
      const vd = (2 * m.impA * x.strings * pv.dcCable.lengthM * rDc) / 1000;
      const pct = (100 * vd) / (x.modulesPerString * m.vmpV);
      worstPct = Math.max(worstPct, pct);
      b.line({
        label: `MPPT ${i + 1} – DC voltage drop`,
        formula: 'V_d = 2 × I_mp × N_p × L × R_T / 1000',
        substitution: `2 × ${m.impA} × ${x.strings} × ${pv.dcCable.lengthM} × ${fmt(rDc, 3)} / 1000 = ${fmt(vd)} V (${fmt(pct)} % of ${fmt(x.modulesPerString * m.vmpV, 1)} V)`,
        value: round(pct),
        unit: '%',
        note: `R at ${pv.site.tCellMaxC} °C derived from copper resistivity ⓕ`,
      });
    });
    if (dcMax != null && worstPct > dcMax) b.flag({ severity: 'warn', code: 'pv-dc-vd', message: `PV DC voltage drop ${fmt(worstPct)} % is above the recommended ${dcMax} %.`, fixes: [{ label: 'Use a larger PV cable or shorten the run' }] });

    // AC voltage rise
    const three = pv.inverter.phases === 3;
    const u = three ? 400 : 230;
    const iInv = three ? (pv.inverter.acKw * 1000) / (Math.sqrt(3) * 400) : (pv.inverter.acKw * 1000) / 230;
    b.line({ label: 'Inverter output current', formula: three ? 'I = P / (√3 × 400)' : 'I = P / U₀', substitution: `${pv.inverter.acKw * 1000} / ${three ? '(√3 × 400)' : '230'}`, value: round(iInv), unit: 'A' });
    if (!input.acPath.length) {
      b.flag({ severity: 'warn', code: 'pv-no-ac', message: 'Inverter circuit not selected – AC voltage rise not checked. Choose the inverter circuit on the Solar & battery tab.' });
    } else {
      const riseMax = b.value('AS4777.RULES', (r) => r.rule === 'voltage_rise_max_pct', 'value', 'AC voltage rise limit');
      const factor = three ? Math.sqrt(3) : 2;
      const part = (x: AcPathItem, size = x.sizeMm2) => (factor * iInv * x.lengthM * conductorR(b, size, x.ratingTempC)) / 1000;
      let total = 0;
      for (const x of input.acPath) {
        const v = part(x);
        total += v;
        b.line({ label: `Voltage rise – ${x.name}`, formula: `V = ${three ? '√3' : '2'} × I × L × R / 1000`, substitution: `${three ? '√3' : '2'} × ${fmt(iInv)} × ${x.lengthM} × ${fmt(conductorR(b, x.sizeMm2, x.ratingTempC), 3)} / 1000`, value: round(v), unit: 'V' });
      }
      const pct = (100 * total) / u;
      out.risePct = pct;
      const aOk = pct <= riseMax;
      b.line({ label: 'Total voltage rise to point of supply', substitution: `${fmt(total)} V = ${fmt(pct)} % ${aOk ? '≤' : '>'} ${riseMax} %`, value: aOk ? 'PASS' : 'FAIL' });
      if (!aOk) {
        ok = false;
        const fixes: Fix[] = [];
        const first = input.acPath[0];
        if (first.sizes && first.patch) {
          const rest = total - part(first);
          for (const s of first.sizes) {
            if (s <= first.sizeMm2) continue;
            if ((100 * (rest + part(first, s))) / u <= riseMax) {
              fixes.push({ label: `Upsize the inverter circuit to ${s} mm²`, patch: first.patch(s) });
              break;
            }
          }
        }
        fixes.push({ label: 'Move the inverter closer to the main switchboard' });
        b.flag({ severity: 'fail', code: 'pv-rise', message: `AC voltage rise ${fmt(pct)} % exceeds ${riseMax} %.`, why: 'High voltage rise makes the inverter trip off on high grid voltage.', fixes });
      }
    }

    // Export limit
    const exp = b.rule('export_limit_kW', 'export limit per phase');
    if (exp == null) b.flag({ severity: 'warn', code: 'pv-no-export', message: 'Distributor export limit not entered – check the distributor’s requirements.' });
    else {
      const perPhase = (pv.exportLimitKw ?? pv.inverter.acKw) / (three ? 3 : 1);
      const eOk = perPhase <= exp;
      b.line({ label: 'Export per phase', substitution: `${fmt(perPhase)} kW ${eOk ? '≤' : '>'} ${exp} kW${pv.exportLimitKw != null ? ' (export limit set)' : ' (inverter rating, no export limit set)'}`, value: eOk ? 'PASS' : 'FAIL' });
      if (!eOk) {
        ok = false;
        b.flag({
          severity: 'fail',
          code: 'pv-export',
          message: `Export ${fmt(perPhase)} kW per phase exceeds the distributor limit of ${exp} kW.`,
          fixes: [{ label: `Set the export limit to ${exp * (three ? 3 : 1)} kW`, patch: pvPatch({ 'pv.exportLimitKw': exp * (three ? 3 : 1) }) }, { label: 'Apply to the distributor for a larger export' }],
        });
      }
    }
    b.flag({ severity: 'info', code: 'pv-site', message: 'Use the record low temperature for the site (Bureau of Meteorology) for T_min, and the cell temperature for the mounting method for T_cell,max.' });
    return b.result(ok, out);
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, out);
    throw e;
  }
}
