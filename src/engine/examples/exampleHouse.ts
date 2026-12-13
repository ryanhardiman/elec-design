// The example house from docs/calculations-reference.md §1, as a project.
// Used by the tests (with the training data pack) and offered as a demo project in the app.
import type { Circuit, Load, Project, Route } from '../project';
import { newProject } from '../project';

const route = (lengthM: number, extra: Partial<Route> = {}): Route => ({
  lengthM,
  method: 'unenclosed_touching',
  ambientC: 40,
  grouping: { arrangement: 'bunched', circuits: 1 },
  insulation: 'none',
  ...extra,
});

const tps = (sizeMm2: number) => ({ typeId: 'TPS_V90', sizeMm2 });
const rcbo = (ratingA: number, curve: 'B' | 'C' = 'C') => ({ type: 'RCBO' as const, curve, ratingA, idnmA: 30 });

const circuits: Circuit[] = [
  { id: 'c1', boardId: 'msb', number: '1', description: 'Lights – living/kitchen', device: rcbo(10), cable: tps(1.5), route: route(20), phase: 'L1' },
  { id: 'c2', boardId: 'msb', number: '2', description: 'Lights – bedrooms', device: rcbo(10), cable: tps(1.5), route: route(20), phase: 'L1' },
  { id: 'c3', boardId: 'msb', number: '3', description: 'Lights – external/garage', device: rcbo(10), cable: tps(1.5), route: route(20), phase: 'L1' },
  {
    id: 'c4',
    boardId: 'msb',
    number: '4',
    description: 'GPOs – kitchen',
    device: rcbo(20),
    cable: tps(2.5),
    route: route(25, { ambientC: 50, grouping: { arrangement: 'bunched', circuits: 3 }, insulation: 'partial' }),
    phase: 'L1',
  },
  { id: 'c5', boardId: 'msb', number: '5', description: 'GPOs – living', device: rcbo(20), cable: tps(2.5), route: route(15), phase: 'L1' },
  { id: 'c6', boardId: 'msb', number: '6', description: 'GPOs – bed 1 & 2', device: rcbo(20), cable: tps(2.5), route: route(18), phase: 'L1' },
  { id: 'c7', boardId: 'msb', number: '7', description: 'GPOs – bed 3 & 4', device: rcbo(20), cable: tps(2.5), route: route(20), phase: 'L1' },
  { id: 'c8', boardId: 'msb', number: '8', description: 'GPOs – laundry/baths', device: rcbo(20), cable: tps(2.5), route: route(16), phase: 'L1' },
  { id: 'c9', boardId: 'msb', number: '9', description: 'GPOs – garage/alfresco', device: rcbo(20), cable: tps(2.5), route: route(12), phase: 'L1' },
  { id: 'c10', boardId: 'msb', number: '10', description: 'Oven', device: rcbo(20), cable: tps(2.5), route: route(14), phase: 'L1' },
  {
    id: 'c11',
    boardId: 'msb',
    number: '11',
    description: 'Cooktop',
    device: rcbo(32),
    cable: tps(6),
    route: route(14),
    phase: 'L1',
    designCurrentOverrideA: 32, // manufacturer's stated circuit requirement (power-managed cooktop)
  },
  { id: 'c12', boardId: 'msb', number: '12', description: 'Ducted AC', device: rcbo(25), cable: tps(4), route: route(15), phase: 'L1' },
  { id: 'c13', boardId: 'msb', number: '13', description: 'Split AC – bed 1', device: rcbo(16), cable: tps(2.5), route: route(12), phase: 'L1' },
  { id: 'c14', boardId: 'msb', number: '14', description: 'Heat pump water heater', device: rcbo(16), cable: tps(2.5), route: route(10), phase: 'L1' },
  {
    id: 'c15',
    boardId: 'msb',
    number: '15',
    description: 'Solar inverter',
    device: rcbo(32),
    cable: tps(6),
    route: route(12),
    phase: 'L1',
    designCurrentOverrideA: 21.74, // inverter rated output current, 5 kW / 230 V
  },
  { id: 'g1', boardId: 'dbg', number: 'G1', description: 'EV charger', device: { ...rcbo(32), rcdType: 'A' as const }, cable: { typeId: 'MC_X90', sizeMm2: 6 }, route: route(5), phase: 'L1' },
  { id: 'g2', boardId: 'dbg', number: 'G2', description: '15 A outlet – garage', device: rcbo(20), cable: tps(2.5), route: route(6), phase: 'L1' },
];

let n = 0;
const load = (l: Omit<Load, 'id' | 'phase'> & Partial<Pick<Load, 'phase'>>): Load => ({ id: `l${++n}`, phase: 'L1', ...l });

const loads: Load[] = [
  load({ kind: 'lighting', description: 'Lights – living/kitchen', quantity: 20, circuitId: 'c1' }),
  load({ kind: 'lighting', description: 'Lights – bedrooms', quantity: 20, circuitId: 'c2' }),
  load({ kind: 'lighting', description: 'Lights – external/garage', quantity: 18, circuitId: 'c3' }),
  ...['c4', 'c5', 'c6', 'c7', 'c8', 'c9'].map((c) => load({ kind: 'socket10', description: `GPOs ${c}`, quantity: 12, circuitId: c })),
  load({ kind: 'socket15', description: '15 A outlet – garage', quantity: 1, circuitId: 'g2' }),
  load({ kind: 'oven', description: 'Oven 3.6 kW', quantity: 1, powerW: 3600, circuitId: 'c10' }),
  load({ kind: 'cooktop', description: 'Induction cooktop 7.4 kW', quantity: 1, powerW: 7400, circuitId: 'c11' }),
  load({ kind: 'ac', description: 'Ducted reverse cycle 5.0 kW input', quantity: 1, powerW: 5000, circuitId: 'c12' }),
  load({ kind: 'ac', description: 'Split system 1.5 kW input', quantity: 1, powerW: 1500, circuitId: 'c13' }),
  load({ kind: 'hws_heatpump', description: 'Heat pump water heater 1.0 kW', quantity: 1, powerW: 1000, circuitId: 'c14' }),
  load({ kind: 'ev', description: 'EV charger 7.4 kW', quantity: 1, powerW: 7400, currentA: 32, circuitId: 'g1' }),
];

export function exampleHouse(): Project {
  const p = newProject({
    id: 'example-house',
    name: 'Example – 4 bed all-electric (training data)',
    client: { name: 'Example client' },
    site: { address: '1 Example St', suburb: 'Melbourne', postcode: '3000', state: 'VIC' },
    distributorId: 'powercor',
    dataMode: 'training',
    notes: 'Worked example from the calculations reference. Uses training (illustrative) values – NOT FOR DESIGN.',
  });
  p.boards.push({ id: 'dbg', name: 'DB-G', location: 'Garage' });
  p.sections = [
    {
      id: 'cm',
      kind: 'consumer_mains',
      name: 'Consumer mains',
      toBoardId: 'msb',
      cable: { typeId: '1C_X90', sizeMm2: 25 },
      route: { lengthM: 4, method: 'enclosed_air', ambientC: 40, grouping: { arrangement: 'bunched', circuits: 1 }, insulation: 'none' },
    },
    {
      id: 'sm1',
      kind: 'submain',
      name: 'Submain to DB-G',
      fromBoardId: 'msb',
      toBoardId: 'dbg',
      cable: { typeId: 'MC_X90', sizeMm2: 10 },
      route: { lengthM: 18, method: 'enclosed_air', ambientC: 40, grouping: { arrangement: 'bunched', circuits: 3 }, insulation: 'none' },
      deviceRatingA: 40,
      designCurrentOverrideA: 40, // taken as the submain protective device rating (conservative)
    },
  ];
  p.conduits = [{ id: 'cd1', name: 'Consumer mains – down the wall', typeId: 'rigid_md', nominalMm: 32, contents: [{ kind: 'section', id: 'cm' }], extras: [] }];
  p.lighting = {
    zones: [
      { id: 'z1', name: 'House interior', kind: 'interior', areaM2: 240 },
      { id: 'z2', name: 'Alfresco', kind: 'outdoor', areaM2: 20 },
      { id: 'z3', name: 'Garage', kind: 'class10a', areaM2: 40 },
    ],
    luminaires: [
      { id: 'lu1', zoneId: 'z1', description: 'LED downlight', qty: 50, watts: 8 },
      { id: 'lu2', zoneId: 'z1', description: 'Pendant', qty: 4, watts: 12 },
      { id: 'lu3', zoneId: 'z2', description: 'LED downlight (IP rated)', qty: 4, watts: 8 },
      { id: 'lu4', zoneId: 'z3', description: 'LED batten', qty: 2, watts: 20 },
    ],
  };
  p.pv = {
    module: { name: 'Example 440 W module', pmaxW: 440, vocV: 48.0, vmpV: 40.5, iscA: 11.5, impA: 10.9, betaVocPct: -0.26 },
    site: { tMinC: -2, tCellMaxC: 70 },
    inverter: { name: 'Example 5 kW inverter', acKw: 5, maxDcV: 600, mpptMinV: 120, mpptCount: 2, phases: 1 },
    mppts: [
      { strings: 1, modulesPerString: 8 },
      { strings: 1, modulesPerString: 7 },
    ],
    dcCable: { sizeMm2: 4, lengthM: 20, izA: 40 },
    acCircuitId: 'c15',
  };
  p.battery = {
    name: '10 kWh LFP',
    energyKwh: 10,
    dod: 0.95,
    pMaxW: 5000,
    vMinV: 48,
    efficiency: 0.96,
    cableIzA: 150,
    dcDevice: { ratingA: 125, dcRated: true, breakingkA: 10 },
    iscKa: 6,
    backupW: 1500,
    chargeFromGrid: false,
    checks: { location: true, clearances: true, isolation: true, signage: true },
  };
  p.circuits = structuredClone(circuits);
  p.loads = structuredClone(loads);
  return p;
}
