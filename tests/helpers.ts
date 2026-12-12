import { createDataProvider } from '../src/data/resolve';
import type { CalcContext } from '../src/engine/types';

/** Context using the training (illustrative) pack – the ‡ITV values from the worked examples. */
export const trainingCtx = (distributorId = 'powercor'): CalcContext => ({
  data: createDataProvider({ mode: 'training' }),
  state: 'VIC',
  distributorId,
});

/** Context with no data at all (every table a placeholder). */
export const emptyCtx = (): CalcContext => ({ data: createDataProvider({ mode: 'licensed' }), state: 'VIC' });
