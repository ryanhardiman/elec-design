// Project (design) data model. Pure data – stored by the UI, read by the engine.
import type { InsulationCondition, NccZoneKind, RcdType } from '../data/catalogue';
import type { DataMode } from '../data/resolve';
import type { StateId } from '../data/jurisdictions';
import type { ProjectPatch } from './types';

export type Phase = 'L1' | 'L2' | 'L3';
export type LoadPhase = Phase | '3P';

export const LOAD_KINDS = [
  { id: 'lighting', name: 'Lighting points', points: true },
  { id: 'socket10', name: '10 A socket-outlet points', points: true },
  { id: 'socket15', name: '15 A socket outlet', points: false, ratingA: 15 },
  { id: 'socket20', name: '20 A socket outlet', points: false, ratingA: 20 },
  { id: 'oven', name: 'Oven', points: false },
  { id: 'cooktop', name: 'Cooktop', points: false },
  { id: 'range', name: 'Range (combined)', points: false },
  { id: 'hws_storage', name: 'Storage water heater', points: false },
  { id: 'hws_heatpump', name: 'Heat pump water heater', points: false },
  { id: 'hws_instant', name: 'Instantaneous water heater', points: false },
  { id: 'ac', name: 'Air conditioning', points: false },
  { id: 'heating', name: 'Fixed space heating', points: false },
  { id: 'pool', name: 'Pool pump / heater', points: false },
  { id: 'spa', name: 'Spa pump / heater', points: false },
  { id: 'ev', name: 'EV charger', points: false },
  { id: 'battery_charge', name: 'Battery charging from grid', points: false },
  { id: 'other_fixed', name: 'Other fixed appliance', points: false },
] as const;
export type LoadKind = (typeof LOAD_KINDS)[number]['id'];

export function loadKind(id: LoadKind) {
  return LOAD_KINDS.find((k) => k.id === id)!;
}

export interface Room {
  id: string;
  name: string;
}

export interface Load {
  id: string;
  roomId?: string;
  kind: LoadKind;
  description: string;
  /** Number of points (lighting/sockets) or number of identical appliances. */
  quantity: number;
  /** Per appliance. Current is derived from power if currentA is not given. */
  powerW?: number;
  currentA?: number;
  phase: LoadPhase;
  circuitId?: string;
  /** EV with commissioned dynamic load management: demand allowance used instead of full rating. */
  dlmAllowanceA?: number;
  controlledLoad?: boolean;
  /** Water heaters: boost element power (W) and whether it can run with the compressor/main element. */
  boostW?: number;
  boostSimultaneous?: boolean;
}

export interface CableSpec {
  typeId: string;
  sizeMm2: number;
  /** Protective earth size. Blank: the multicore cable's integral earth (manufacturer table), or the Table 5.1 minimum for single-core. */
  earthMm2?: number;
}

export interface Route {
  lengthM: number;
  method: string;
  ambientC: number;
  grouping: { arrangement: string; circuits: number };
  insulation: InsulationCondition;
}

export interface Board {
  id: string;
  name: string;
  location: string;
}

export interface Section {
  id: string;
  kind: 'consumer_mains' | 'submain';
  name: string;
  fromBoardId?: string; // submains only
  toBoardId: string;
  cable: CableSpec;
  route: Route;
  /** Protective device at the origin (submains). Consumer mains are usually protected by the DNSP service fuse. */
  deviceRatingA?: number;
  designCurrentOverrideA?: number;
}

export interface Circuit {
  id: string;
  boardId: string;
  number: string;
  description: string;
  device: {
    type: 'MCB' | 'RCBO' | 'fuse';
    curve: 'B' | 'C' | 'D';
    ratingA: number;
    /** Rated short-circuit (breaking) capacity, kA. */
    breakingkA?: number;
    /** Manufacturer let-through energy at the fault level, A²s (optional). */
    letThroughA2s?: number;
    /** RCBOs: rated residual current (mA) and RCD type. */
    idnmA?: number;
    rcdType?: RcdType;
  };
  /** MCB circuits: the shared RCD (on the same board) protecting this circuit. */
  rcdId?: string;
  cable: CableSpec;
  route: Route;
  phase: Phase;
  designCurrentOverrideA?: number;
  loadModel?: 'end' | 'distributed';
}

/** A residual current device protecting several MCB circuits. */
export interface Rcd {
  id: string;
  boardId: string;
  name: string;
  ratingA: number;
  idnmA: number;
  type: RcdType;
}

export interface Conduit {
  id: string;
  name: string;
  typeId: string;
  nominalMm: number;
  /** Circuits and sections drawn into this conduit. */
  contents: { kind: 'circuit' | 'section'; id: string }[];
  /** Other cables (e.g. control or data) by outside diameter. */
  extras: { label: string; odMm: number; qty: number }[];
}

export interface LightingZone {
  id: string;
  name: string;
  kind: NccZoneKind;
  areaM2: number;
}

export interface Luminaire {
  id: string;
  zoneId: string;
  description: string;
  qty: number;
  /** Input power per luminaire including driver/transformer, W. */
  watts: number;
  control?: string;
}

export interface PvSystem {
  module: { name: string; pmaxW: number; vocV: number; vmpV: number; iscA: number; impA: number; betaVocPct: number; betaVmpPct?: number };
  site: { tMinC: number; tCellMaxC: number };
  inverter: { name: string; acKw: number; maxDcV: number; mpptMinV: number; mpptMaxV?: number; mpptCount: number; maxInputA?: number; phases: 1 | 3 };
  /** One entry per MPPT input used. */
  mppts: { strings: number; modulesPerString: number }[];
  dcCable: { sizeMm2: number; lengthM: number; izA?: number };
  /** The circuit supplying the inverter (for voltage rise). */
  acCircuitId?: string;
  /** Export limit set in the inverter / export control device, kW. Blank = not limited. */
  exportLimitKw?: number;
}

export interface BatterySystem {
  name: string;
  energyKwh: number;
  /** Usable fraction of nominal energy (0–1). */
  dod: number;
  pMaxW: number;
  vMinV: number;
  efficiency: number;
  /** Manufacturer factor, if it overrides the table value. */
  kBatt?: number;
  cableIzA?: number;
  dcDevice: { ratingA?: number; dcRated: boolean; breakingkA?: number };
  /** Manufacturer's prospective DC short-circuit current, kA. */
  iscKa?: number;
  backupW?: number;
  chargeFromGrid: boolean;
  checks: { location: boolean; clearances: boolean; isolation: boolean; signage: boolean };
}

/** Measured values for one circuit (completion tests). */
export interface CircuitTest {
  rpheOhm?: number;
  zsMeasOhm?: number;
  irMOhm?: number;
  polarityOk?: boolean;
  connectionsOk?: boolean;
  rcdTripMs?: number;
}

export interface TestRecord {
  date?: string;
  tester?: string;
  instrument?: string;
  /** Temperature at the time of test, °C (default 20). */
  testTempC?: number;
  zExtMeasOhm?: number;
  mecOhm?: number;
  /** IR of the whole installation (mains to earth) if tested together. */
  irInstallationMOhm?: number;
  circuits: Record<string, CircuitTest>;
}

/** Results and data fingerprint saved when the designer accepts a (re-)check. */
export interface DesignSnapshot {
  at: string;
  mode: string;
  tables: Record<string, { edition: string | null; status: string; hash: string }>;
  results: Record<string, { label: string; ok: boolean | null }>;
  numbers: Record<string, { label: string; value: number | null }>;
}

export interface Project {
  id: string;
  schemaVersion: 1;
  name: string;
  client: { name: string; contact?: string };
  site: { address: string; suburb: string; postcode: string; state: StateId };
  distributorId: string;
  supply: {
    phases: 1 | 3;
    service: 'overhead' | 'underground';
    pointOfSupply: 'attachment' | 'pit' | 'pole' | 'other';
    msbLocation: string;
    /** Overrides of the distributor values, if known for this site. */
    faultLevelkA?: number;
    xOverR?: number;
    zExtOhm?: number;
    serviceFuseA?: number;
  };
  mainSwitch?: { ratingA: number; shortCircuitkA?: number };
  earthing?: { mecMm2?: number; bondMm2?: number; bondedParts?: string[] };
  editions: Record<string, string>;
  dataMode: DataMode;
  rooms: Room[];
  loads: Load[];
  boards: Board[];
  sections: Section[];
  circuits: Circuit[];
  rcds?: Rcd[];
  conduits?: Conduit[];
  lighting?: { zones: LightingZone[]; luminaires: Luminaire[] };
  pv?: PvSystem;
  battery?: BatterySystem;
  tests?: TestRecord;
  lastCheck?: DesignSnapshot;
  settings: {
    vdSplit: { mains: number; submains: number; final: number };
    socketLoadModel: 'end' | 'distributed';
    vdMethod: 'table' | 'formula';
  };
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export function newId(prefix = 'id'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export const DEFAULT_ROUTE: Route = {
  lengthM: 10,
  method: 'unenclosed_touching',
  ambientC: 40,
  grouping: { arrangement: 'bunched', circuits: 1 },
  insulation: 'none',
};

export function newProject(partial: Partial<Project> = {}): Project {
  const now = new Date().toISOString();
  const msb: Board = { id: 'msb', name: 'MSB', location: 'Meter panel / main switchboard, external wall' };
  return {
    id: newId('prj'),
    schemaVersion: 1,
    name: 'New project',
    client: { name: '' },
    site: { address: '', suburb: '', postcode: '', state: 'VIC' },
    distributorId: 'powercor',
    supply: { phases: 1, service: 'overhead', pointOfSupply: 'attachment', msbLocation: 'external_wall_meter_panel' },
    editions: {},
    dataMode: 'licensed',
    rooms: [],
    loads: [],
    boards: [msb],
    sections: [
      {
        id: 'cm',
        kind: 'consumer_mains',
        name: 'Consumer mains',
        toBoardId: 'msb',
        cable: { typeId: '1C_X90', sizeMm2: 16 },
        route: { lengthM: 4, method: 'enclosed_air', ambientC: 40, grouping: { arrangement: 'bunched', circuits: 1 }, insulation: 'none' },
      },
    ],
    circuits: [],
    mainSwitch: { ratingA: 100, shortCircuitkA: 6 },
    earthing: { bondedParts: [] },
    settings: { vdSplit: { mains: 1, submains: 1.5, final: 2.5 }, socketLoadModel: 'end', vdMethod: 'table' },
    notes: '',
    createdAt: now,
    updatedAt: now,
    ...partial,
  };
}

/** Apply a suggested fix. Returns a new project. */
export function applyPatch(p: Project, patch: ProjectPatch): Project {
  const next: Project = structuredClone(p);
  const list =
    patch.target === 'circuit'
      ? next.circuits
      : patch.target === 'section'
        ? next.sections
        : patch.target === 'load'
          ? next.loads
          : patch.target === 'rcd'
            ? (next.rcds ?? [])
            : patch.target === 'conduit'
              ? (next.conduits ?? [])
              : null;
  const obj: Record<string, unknown> | undefined = list
    ? (list.find((x) => x.id === patch.id) as unknown as Record<string, unknown> | undefined)
    : (next as unknown as Record<string, unknown>);
  if (!obj) return p;
  for (const [path, value] of Object.entries(patch.changes)) {
    const parts = path.split('.');
    let o = obj;
    for (const k of parts.slice(0, -1)) o = (o[k] ??= {}) as Record<string, unknown>;
    o[parts[parts.length - 1]] = value;
  }
  next.updatedAt = new Date().toISOString();
  return next;
}

/** Current of one appliance (A), from currentA or power. */
export function applianceCurrent(l: Load, u = 230): number {
  const k = loadKind(l.kind) as { ratingA?: number };
  if (l.currentA != null) return l.currentA;
  if (l.powerW != null) {
    const w = l.boostW ? (l.boostSimultaneous ? l.powerW + l.boostW : Math.max(l.powerW, l.boostW)) : l.powerW;
    return l.phase === '3P' ? w / (Math.sqrt(3) * 400) : w / u;
  }
  return k.ratingA ?? 0;
}
