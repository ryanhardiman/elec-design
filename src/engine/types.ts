// Engine result types. The engine is pure TypeScript: no UI, browser or storage imports.
import type { DataProvider } from '../data/resolve';
import type { Cell, DataStatus } from '../data/types';
import type { StateId } from '../data/jurisdictions';

export interface WorkingLine {
  label: string;
  formula?: string;
  substitution?: string;
  value?: number | string;
  unit?: string;
  note?: string;
}

export interface DataLookup {
  key: string;
  title: string;
  source: string;
  edition: string | null;
  status: DataStatus;
  description: string; // e.g. "2.5 mm², unenclosed touching"
  value: Cell;
}

export interface ProjectPatch {
  target: 'circuit' | 'section' | 'load' | 'rcd' | 'conduit' | 'project';
  id: string;
  /** Dotted paths, e.g. { 'cable.sizeMm2': 4 } */
  changes: Record<string, unknown>;
}

export interface Fix {
  label: string;
  patch?: ProjectPatch;
  /** Several changes applied together (e.g. every device on a board). */
  patches?: ProjectPatch[];
}

export interface Flag {
  severity: 'fail' | 'warn' | 'info';
  code: string;
  message: string;
  why?: string;
  fixes?: Fix[];
}

export interface ClauseRef {
  standard: string;
  ref: string;
  note?: string;
}

export interface CalcResult<O = unknown> {
  calcId: string;
  title: string;
  /** true = pass, false = fail, null = could not complete (missing data/input). */
  ok: boolean | null;
  outputs: O;
  working: WorkingLine[];
  lookups: DataLookup[];
  flags: Flag[];
  references: ClauseRef[];
}

export interface CalcContext {
  data: DataProvider;
  state: StateId;
  distributorId?: string;
}

/** Thrown inside a calc when required data is missing; the calc catches it and returns ok = null. */
export class MissingData extends Error {
  constructor(
    public key: string,
    public what: string,
  ) {
    super(`Missing data: ${what} (${key})`);
  }
}

export const EDITION_NOTE =
  'Clause and table numbers may differ between editions – confirm against the edition recorded for this project.';
