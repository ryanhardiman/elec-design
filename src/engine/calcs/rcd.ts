// calc.rcd – which final subcircuits need RCD protection, circuits per RCD, I_Δn and lighting spread (AS/NZS 3000 Clause 2.6).
import type { RcdCategory, RcdType } from '../../data/catalogue';
import { RCD_CATEGORIES } from '../../data/catalogue';
import { Builder, fmt } from '../builder';
import { EDITION_NOTE, MissingData } from '../types';
import type { CalcContext, CalcResult, Fix, ProjectPatch } from '../types';

export interface RcdCircuit {
  id: string;
  label: string;
  boardId: string;
  category: RcdCategory;
  deviceType: 'MCB' | 'RCBO' | 'fuse';
  /** RCBO values. */
  idnmA?: number;
  rcdType?: RcdType;
  /** Shared RCD id (MCB circuits). */
  rcdId?: string;
}

export interface RcdUnit {
  id: string;
  name: string;
  boardId: string;
  ratingA: number;
  idnmA: number;
  type: RcdType;
  /** Maximum demand of the circuits it protects, A (null if not calculated). */
  demandA: number | null;
}

export interface RcdInput {
  circuits: RcdCircuit[];
  rcds: RcdUnit[];
}

export interface RcdOutput {
  /** Protecting device per circuit, e.g. "RCBO 30 mA" or "RCD1". */
  protection: Record<string, string>;
  required: number;
  unprotected: number;
}

export const RCD_REFS = [
  { standard: 'AS/NZS 3000', ref: 'Clause 2.6 – RCDs; Clause 2.6.3 – additional protection, domestic installations', note: EDITION_NOTE },
  { standard: 'Manufacturer', ref: 'EV charger and inverter installation instructions – RCD type required' },
];

const RCD_RATINGS_A = [25, 40, 63, 80, 100];

const circuitPatch = (id: string, changes: Record<string, unknown>): ProjectPatch => ({ target: 'circuit', id, changes });

export function runRcd(ctx: CalcContext, input: RcdInput): CalcResult<RcdOutput> {
  const b = new Builder(ctx, 'calc.rcd', 'RCD allocation', RCD_REFS);
  const out: RcdOutput = { protection: {}, required: 0, unprotected: 0 };
  try {
    const idnMax = b.value('AS3000.RULES', (r) => r.rule === 'rcd_idn_max_mA', 'value', 'maximum I_Δn for domestic final subcircuits');
    const nMax = b.value('AS3000.RULES', (r) => r.rule === 'rcd_max_circuits', 'value', 'maximum circuits per RCD');
    const spread = b.tryValue('AS3000.RULES', (r) => r.rule === 'rcd_lighting_spread', 'value', 'lighting spread over RCDs');
    const reqByCat: Partial<Record<RcdCategory, number>> = {};
    for (const cat of new Set(input.circuits.map((c) => c.category))) {
      const name = RCD_CATEGORIES.find((x) => x.id === cat)?.name ?? cat;
      reqByCat[cat] = b.value('AS3000.RCD_REQ', (r) => r.category === cat, 'required', `RCD required – ${name}`);
    }
    b.line({ label: 'Limits', substitution: `I_Δn ≤ ${idnMax} mA; at most ${nMax} circuits per RCD`, note: spread == null ? 'Lighting spread rule not entered.' : spread ? 'Lighting circuits spread over more than one RCD.' : '' });

    let ok = true;
    const rcdById = new Map(input.rcds.map((r) => [r.id, r]));
    const onRcd = new Map<string, RcdCircuit[]>();
    /** Key of the device protecting each circuit (for the lighting spread check). */
    const deviceKey: Record<string, string | null> = {};

    for (const c of input.circuits) {
      const required = (reqByCat[c.category] ?? 0) >= 1;
      if (required) out.required++;
      let idn: number | null = null;
      let label = '';
      if (c.deviceType === 'RCBO') {
        idn = c.idnmA ?? idnMax;
        label = `RCBO ${idn} mA${c.rcdType ? ` type ${c.rcdType}` : ''}`;
        deviceKey[c.id] = `rcbo:${c.id}`;
        if (c.idnmA == null) b.flag({ severity: 'info', code: 'rcbo-idn-assumed', message: `${c.label}: RCBO I_Δn not stated – taken as ${idnMax} mA. Enter the device’s rating on the circuit.` });
      } else if (c.rcdId) {
        const r = rcdById.get(c.rcdId);
        if (r && r.boardId === c.boardId) {
          idn = r.idnmA;
          label = `${r.name} (${r.idnmA} mA)`;
          deviceKey[c.id] = `rcd:${r.id}`;
          onRcd.set(r.id, [...(onRcd.get(r.id) ?? []), c]);
        } else {
          b.flag({ severity: 'warn', code: 'rcd-missing', message: `${c.label}: the RCD it is assigned to is not on the same board – treated as unprotected.` });
        }
      }
      out.protection[c.id] = label || 'none';
      if (idn == null) deviceKey[c.id] = null;

      if (idn == null) {
        b.line({ label: c.label, substitution: `${RCD_CATEGORIES.find((x) => x.id === c.category)?.name}: ${required ? 'RCD required' : 'RCD not required'}; no RCD`, value: required ? 'FAIL' : 'OK' });
        if (required) {
          ok = false;
          out.unprotected++;
          const fixes: Fix[] = [{ label: 'Change to an RCBO', patch: circuitPatch(c.id, { 'device.type': 'RCBO', 'device.idnmA': idnMax }) }];
          const room = input.rcds.filter((r) => r.boardId === c.boardId && (onRcd.get(r.id)?.length ?? 0) < nMax);
          if (room[0]) fixes.push({ label: `Put it on ${room[0].name}`, patch: circuitPatch(c.id, { rcdId: room[0].id }) });
          b.flag({ severity: 'fail', code: 'rcd-unprotected', message: `${c.label} needs RCD protection and has none.`, why: 'RCDs give additional protection against electric shock on domestic final subcircuits.', fixes });
        }
        continue;
      }
      const idnOk = idn <= idnMax;
      b.line({ label: c.label, substitution: `${label}; I_Δn ${idn} mA ${idnOk ? '≤' : '>'} ${idnMax} mA`, value: idnOk ? 'PASS' : 'FAIL' });
      if (!idnOk) {
        ok = false;
        const patch: ProjectPatch = c.deviceType === 'RCBO' ? circuitPatch(c.id, { 'device.idnmA': idnMax }) : { target: 'rcd', id: c.rcdId!, changes: { idnmA: idnMax } };
        b.flag({ severity: 'fail', code: 'rcd-idn', message: `${c.label}: I_Δn ${idn} mA is above ${idnMax} mA.`, fixes: [{ label: `Use a ${idnMax} mA device`, patch }] });
      }
      if (c.category === 'ev') {
        const type = c.deviceType === 'RCBO' ? c.rcdType : rcdById.get(c.rcdId!)?.type;
        if (type === 'AC') {
          b.flag({ severity: 'warn', code: 'ev-rcd-type', message: `${c.label}: a type AC RCD is not normally suitable for EV charging, where DC fault currents can occur.`, fixes: [{ label: 'Use the RCD type the charger manufacturer requires (often type A with DC detection in the charger, or type B)' }] });
        } else {
          b.flag({ severity: 'info', code: 'ev-rcd-check', message: `${c.label}: confirm the RCD type the charger manufacturer requires${type ? ` (type ${type} entered)` : ''}.` });
        }
      }
    }

    // Circuits per shared RCD and RCD rating
    for (const r of input.rcds) {
      const list = onRcd.get(r.id) ?? [];
      if (!list.length) {
        b.flag({ severity: 'info', code: 'rcd-unused', message: `${r.name} protects no circuits.` });
        continue;
      }
      const nOk = list.length <= nMax;
      b.line({ label: `${r.name} – circuits`, formula: 'n ≤ n_max', substitution: `${list.length} ${nOk ? '≤' : '>'} ${nMax} (${list.map((c) => c.label).join(', ')})`, value: nOk ? 'PASS' : 'FAIL' });
      if (!nOk) {
        ok = false;
        b.flag({
          severity: 'fail',
          code: 'rcd-too-many',
          message: `${r.name} protects ${list.length} circuits – no more than ${nMax} allowed.`,
          why: 'Limiting circuits per RCD stops one fault blacking out much of the house.',
          fixes: [
            { label: `Change the ${list.length} circuits on ${r.name} to RCBOs`, patches: list.map((c) => circuitPatch(c.id, { 'device.type': 'RCBO', 'device.idnmA': idnMax, rcdId: undefined })) },
            { label: `Add another RCD and move ${list.length - nMax} circuit(s) to it` },
          ],
        });
      }
      if (r.demandA != null) {
        const rOk = r.demandA <= r.ratingA;
        b.line({ label: `${r.name} – rating`, substitution: `maximum demand of its circuits ${fmt(r.demandA)} A ${rOk ? '≤' : '>'} ${r.ratingA} A`, value: rOk ? 'OK' : 'OVER' });
        if (!rOk) {
          const next = RCD_RATINGS_A.find((x) => x >= r.demandA!);
          b.flag({
            severity: 'warn',
            code: 'rcd-rating',
            message: `${r.name} (${r.ratingA} A) is below the maximum demand of its circuits, ${fmt(r.demandA)} A.`,
            fixes: next ? [{ label: `Use a ${next} A RCD`, patch: { target: 'rcd', id: r.id, changes: { ratingA: next } } }] : [{ label: 'Split the circuits over more RCDs' }],
          });
        }
      }
    }
    const shared = input.circuits.filter((c) => c.deviceType !== 'RCBO' && (reqByCat[c.category] ?? 0) >= 1).length;
    if (shared) b.line({ label: 'Shared RCDs needed (minimum)', formula: 'N_RCD ≥ ⌈N / n_max⌉', substitution: `⌈${shared} / ${nMax}⌉`, value: Math.ceil(shared / nMax) });

    // Lighting spread
    const lighting = input.circuits.filter((c) => c.category === 'lighting' && deviceKey[c.id]);
    if (lighting.length > 1) {
      const devices = new Set(lighting.map((c) => deviceKey[c.id]));
      const spreadOk = devices.size > 1;
      b.line({ label: 'Lighting circuits spread', substitution: `${lighting.length} lighting circuits on ${devices.size} RCD(s)`, value: spread == null ? 'CHECK' : !spread || spreadOk ? 'PASS' : 'FAIL' });
      if (spread == null) b.flag({ severity: 'warn', code: 'no-spread-rule', message: 'Lighting spread rule (AS3000.RULES rcd_lighting_spread) not entered – check Clause 2.6.3.' });
      else if (spread && !spreadOk) {
        ok = false;
        const move = lighting[1];
        const other = input.rcds.find((r) => r.boardId === move.boardId && `rcd:${r.id}` !== deviceKey[move.id] && (onRcd.get(r.id)?.length ?? 0) < nMax);
        const fixes: Fix[] = [{ label: `Change ${move.label} to an RCBO`, patch: circuitPatch(move.id, { 'device.type': 'RCBO', 'device.idnmA': idnMax, rcdId: undefined }) }];
        if (other) fixes.push({ label: `Move ${move.label} to ${other.name}`, patch: circuitPatch(move.id, { rcdId: other.id }) });
        b.flag({ severity: 'fail', code: 'rcd-lighting', message: 'All lighting circuits are on one RCD.', why: 'One trip would leave the whole house in the dark.', fixes });
      }
    }
    return b.result(ok, out);
  } catch (e) {
    if (e instanceof MissingData) return b.missing(e, out);
    throw e;
  }
}
