// Data-layer types. Table *definitions* (structure) ship with the app.
// Table *values* come from: a user's licensed copy (pasted, or the private bundled pack),
// or the clearly-marked training pack. No Standards table values are hard-coded in source.

export type DataStatus = 'placeholder' | 'entered' | 'verified' | 'training';

export type Cell = number | string | null;
export type Row = Record<string, Cell>;

export interface ColumnDef {
  id: string;
  label: string;
  type: 'number' | 'string';
  unit?: string;
  /** Key columns identify a row and are pre-filled in the template; value columns are entered. */
  key?: boolean;
  options?: string[];
}

export type StandardId =
  | 'AS3000'
  | 'AS3008_1_1'
  | 'AS3017'
  | 'AS4777_1'
  | 'AS5033'
  | 'AS5139'
  | 'NCC'
  | 'VIC_SIR'
  | 'NSW_SIR'
  | 'DNSP'
  | 'CER';

export interface TableDef {
  key: string;
  standardId: StandardId;
  /** Where the values come from, e.g. "Appendix C, Table C1". Table numbers may change between editions. */
  source: string;
  title: string;
  description: string;
  columns: ColumnDef[];
  /** Rows with key columns filled in and value columns null – the shape the user fills. */
  templateRows: Row[];
  /** Calculation IDs that use this table. */
  usedBy: string[];
  dependsOn: ('edition' | 'distributor')[];
  /** Optional tables: calculations fall back (e.g. to physics-derived values) when missing. */
  optional?: boolean;
  /** Extra guidance shown on the entry screen. */
  entryNotes?: string;
}

export interface TableData {
  key: string;
  /** Edition of the standard the values were taken from, e.g. "2017 + A2". */
  edition: string;
  rows: Row[];
  status: DataStatus;
  enteredBy?: string;
  enteredAt?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  notes?: string;
  /** Where this copy came from: user paste, bundled private pack, training pack. */
  origin: 'user' | 'bundled' | 'training';
  /** Earlier editions/values kept when a new edition is saved (newest first). */
  history?: { edition: string; rows: Row[]; status: DataStatus; savedAt: string }[];
}

export interface StandardInfo {
  id: StandardId;
  name: string;
  defaultEdition: string;
  notes: string;
}
