// Shared conductor helpers: resistance at temperature and protective-earth size.
import { cableType } from '../../data/catalogue';
import type { Builder } from '../builder';
import { fmt } from '../builder';
import { ALPHA_CU_20, copperResistance } from '../physics';
import { MissingData } from '../types';
import type { CableSpec } from '../project';

/**
 * Copper conductor resistance (mΩ/m) at 20 °C or at the cable's operating temperature.
 * Uses the AS/NZS 3008.1.1 resistance table when entered, otherwise the value derived from copper resistivity.
 */
export function conductorR(b: Builder, sizeMm2: number, tempC: number): number {
  const col = tempC >= 90 ? 'r_90' : tempC >= 75 ? 'r_75' : null;
  const tableT = tempC >= 90 ? 90 : 75;
  const fromTable = b.tryValue('AS3008.R', (r) => r.size_mm2 === sizeMm2, col ?? 'r_75', `${sizeMm2} mm² R at ${col ? tableT : 75} °C`);
  if (fromTable != null) {
    // Table gives 75/90 °C values; convert for 20 °C (cold) using the copper temperature coefficient.
    return col ? fromTable : fromTable / (1 + ALPHA_CU_20 * (75 - 20));
  }
  const derived = copperResistance(sizeMm2, tempC);
  if (!b.flags.some((f) => f.code === 'derived-resistance' && f.message.includes(`${sizeMm2} mm²`) && f.message.includes(`${tempC} °C`))) {
    b.flag({
      severity: 'info',
      code: 'derived-resistance',
      message: `Resistance of ${sizeMm2} mm² at ${tempC} °C derived from copper resistivity (${fmt(derived, 3)} mΩ/m). The AS/NZS 3008.1.1 table value governs once entered.`,
    });
  }
  return derived;
}

/** Earth conductor size of a cable: stated, the multicore cable's integral earth, or the Table 5.1 minimum. */
export function earthSize(b: Builder, cable: CableSpec): { mm2: number; how: string } {
  if (cable.earthMm2 != null) return { mm2: cable.earthMm2, how: 'stated' };
  const ct = cableType(cable.typeId);
  if (ct?.form === 'multicore') {
    const v = b.value('MFR.EARTH_SIZE', (r) => r.cable === ct.id && r.active_mm2 === cable.sizeMm2, 'earth_mm2', `${ct.name} ${cable.sizeMm2} mm² integral earth`);
    return { mm2: v, how: 'integral earth of the multicore cable' };
  }
  const v = b.value('AS3000.T5_1', (r) => r.active_mm2 === cable.sizeMm2, 'earth_mm2', `minimum earth for ${cable.sizeMm2} mm² active`);
  return { mm2: v, how: 'separate earth – Table 5.1 minimum assumed' };
}

export function operatingTemp(cableTypeId: string): number {
  const ct = cableType(cableTypeId);
  if (!ct) throw new MissingData('catalogue', `unknown cable type ${cableTypeId}`);
  return ct.ratingTempC;
}
