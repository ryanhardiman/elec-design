// App catalogue: descriptive lists the app uses to build forms and table templates.
// These are names and ids only – not values from any Standard.

export const SIZES_MM2 = [1, 1.5, 2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120] as const;

export interface CableType {
  id: string;
  name: string;
  /** Conductor temperature the ratings/voltage-drop values are entered at (insulation operating limit used). */
  ratingTempC: 75 | 90 | 110;
  /** Insulation material – selects the short-circuit constant K. */
  insulation: 'PVC' | 'XLPE';
  /** 'multicore' = actives + earth in one sheath; 'single' = single-core cables run together. */
  form: 'multicore' | 'single';
  sizes: readonly number[];
  description: string;
}

export const CABLE_TYPES: CableType[] = [
  {
    id: 'TPS_V90',
    name: 'TPS 2C+E (flat), V-90',
    ratingTempC: 75,
    insulation: 'PVC',
    form: 'multicore',
    sizes: [1, 1.5, 2.5, 4, 6, 10, 16],
    description: 'Flat thermoplastic-sheathed 2 core + earth. Usual final subcircuit cable.',
  },
  {
    id: '1C_DI_V90',
    name: 'Single-core double insulated, V-90',
    ratingTempC: 75,
    insulation: 'PVC',
    form: 'single',
    sizes: [4, 6, 10, 16, 25, 35, 50],
    description: 'Single-core sheathed (double insulated) cables, e.g. consumer mains or submains.',
  },
  {
    id: '1C_X90',
    name: 'Single-core XLPE, X-90',
    ratingTempC: 90,
    insulation: 'XLPE',
    form: 'single',
    sizes: [4, 6, 10, 16, 25, 35, 50, 70, 95],
    description: 'Single-core XLPE insulated, sheathed. Consumer mains / submains.',
  },
  {
    id: 'MC_X90',
    name: 'Circular 2C+E XLPE, X-90',
    ratingTempC: 90,
    insulation: 'XLPE',
    form: 'multicore',
    sizes: [2.5, 4, 6, 10, 16, 25, 35],
    description: 'Circular multicore XLPE 2 core + earth. Submains.',
  },
];

export function cableType(id: string): CableType | undefined {
  return CABLE_TYPES.find((c) => c.id === id);
}

export interface InstallMethod {
  id: string;
  name: string;
  ambient: 'air' | 'ground';
}

/** App installation-method ids. Each maps to a column of the AS/NZS 3008.1.1 rating tables (user records the mapping). */
export const INSTALL_METHODS: InstallMethod[] = [
  { id: 'unenclosed_spaced', name: 'Unenclosed – spaced from surface / in free air', ambient: 'air' },
  { id: 'unenclosed_touching', name: 'Unenclosed – clipped to or touching a surface', ambient: 'air' },
  { id: 'enclosed_air', name: 'Enclosed – in conduit or duct in air / on a wall', ambient: 'air' },
  { id: 'buried_direct', name: 'Buried direct in ground', ambient: 'ground' },
  { id: 'underground_conduit', name: 'Underground – in buried conduit/duct', ambient: 'ground' },
];

export function installMethod(id: string): InstallMethod | undefined {
  return INSTALL_METHODS.find((m) => m.id === id);
}

export const GROUPING_ARRANGEMENTS = [
  { id: 'bunched', name: 'Bunched / touching / enclosed together' },
  { id: 'single_layer_surface', name: 'Single layer on a wall or floor, touching' },
  { id: 'single_layer_tray', name: 'Single layer on tray or ladder, touching' },
  { id: 'spaced', name: 'Spaced (one diameter or more apart)' },
] as const;

export const INSULATION_CONDITIONS = [
  { id: 'none', name: 'Not in thermal insulation' },
  { id: 'partial', name: 'Partially surrounded by thermal insulation (one side touching)' },
  { id: 'complete', name: 'Completely surrounded by thermal insulation' },
] as const;
export type InsulationCondition = (typeof INSULATION_CONDITIONS)[number]['id'];

export const MCB_CURVES = ['B', 'C', 'D'] as const;
export const ZS_TABLE_RATINGS = [6, 10, 16, 20, 25, 32, 40, 50, 63] as const;

export const DEVICE_RATINGS_A = [6, 10, 13, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200] as const;

export const AMBIENT_AIR_COLS = [10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60] as const;
export const AMBIENT_GROUND_COLS = [10, 15, 20, 25, 30, 35, 40] as const;
/** Grouping table columns n1…n20; the last applies to 20 or more circuits. */
export const GROUPING_MAX_COLS = 20;

// ---------- Stage 3 ----------

/** Conduit products (names only – internal diameters are entered from the manufacturer's data). */
export const CONDUIT_TYPES = [
  { id: 'rigid_md', name: 'Rigid PVC – medium duty' },
  { id: 'rigid_hd', name: 'Rigid PVC – heavy duty' },
  { id: 'corrugated', name: 'Corrugated flexible PVC' },
] as const;
export const CONDUIT_NOMINAL_MM = [16, 20, 25, 32, 40, 50, 63, 80, 100] as const;

export const RCD_TYPES = ['AC', 'A', 'F', 'B'] as const;
export type RcdType = (typeof RCD_TYPES)[number];

/** Circuit categories used to decide which final subcircuits need RCD protection. */
export const RCD_CATEGORIES = [
  { id: 'lighting', name: 'Lighting' },
  { id: 'socket', name: 'Socket outlets' },
  { id: 'cooking', name: 'Cooking appliances' },
  { id: 'water_heating', name: 'Water heaters' },
  { id: 'hvac', name: 'Air conditioning and fixed heating' },
  { id: 'pool_spa', name: 'Pool and spa equipment' },
  { id: 'ev', name: 'EV charging equipment' },
  { id: 'other', name: 'Other fixed equipment / unassigned' },
] as const;
export type RcdCategory = (typeof RCD_CATEGORIES)[number]['id'];

/** NCC lighting zones. */
export const NCC_ZONES = [
  { id: 'interior', name: 'Interior of the house (Class 1)' },
  { id: 'outdoor', name: 'Verandah, balcony, alfresco (attached)' },
  { id: 'class10a', name: 'Garage / Class 10a building' },
] as const;
export type NccZoneKind = (typeof NCC_ZONES)[number]['id'];

/** Lighting controls that may attract an NCC adjustment factor (factors are entered from the NCC). */
export const NCC_CONTROLS = [
  { id: 'timer', name: 'Lighting timer' },
  { id: 'motion', name: 'Motion detector' },
  { id: 'manual_dimmer', name: 'Manual dimmer' },
  { id: 'programmable_dimmer', name: 'Programmable dimmer' },
  { id: 'daylight', name: 'Daylight sensor' },
] as const;
