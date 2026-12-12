// Public physical constants (not from any Standard's tables).

/** Resistivity of annealed copper at 20 °C (IACS), Ω·mm²/m. */
export const RHO_CU_20 = 0.017241;
/** Temperature coefficient of resistance of copper at 20 °C, per °C. */
export const ALPHA_CU_20 = 0.00393;

/** Copper conductor resistance in mΩ/m (= Ω/km) at temperature tC, from resistivity. */
export function copperResistance(sizeMm2: number, tC: number): number {
  return ((RHO_CU_20 / sizeMm2) * 1000) * (1 + ALPHA_CU_20 * (tC - 20));
}

export const U0_1PH = 230;
export const U_3PH = 400;
