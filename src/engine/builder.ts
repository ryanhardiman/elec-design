import type { Cell, Row } from '../data/types';
import { MissingData } from './types';
import { jurisdiction } from '../data/jurisdictions';
import type { CalcContext, CalcResult, ClauseRef, DataLookup, Flag, WorkingLine } from './types';

/** Collects working, lookups and flags while a calculation runs. */
export class Builder {
  working: WorkingLine[] = [];
  lookups: DataLookup[] = [];
  flags: Flag[] = [];
  constructor(
    public ctx: CalcContext,
    public calcId: string,
    public title: string,
    public references: ClauseRef[] = [],
  ) {
    // State-specific names in references: {SIR} and {REGULATOR}.
    const j = jurisdiction(ctx.state);
    const sub = (x: string) => x.replace('{SIR}', j.sirShort).replace('{REGULATOR}', j.regulator).replace('{CERTIFICATE}', j.certificate);
    this.references = references.map((r) => ({ ...r, standard: sub(r.standard), ref: sub(r.ref) }));
  }

  line(l: WorkingLine) {
    this.working.push(l);
    return l.value;
  }
  flag(f: Flag) {
    this.flags.push(f);
  }

  /** Find a row in a table; record the lookup. Throws MissingData if the table has no values. */
  row(key: string, match: (r: Row) => boolean, description: string): Row {
    const t = this.ctx.data.get(key);
    if (!t) throw new MissingData(key, `unknown table ${key}`);
    if (!t.data) throw new MissingData(key, `${t.def.title} has not been entered`);
    const r = t.data.rows.find(match);
    if (!r) throw new MissingData(key, `${t.def.title}: no row for ${description}`);
    return r;
  }

  /** Look up one numeric cell. Throws MissingData if empty. */
  value(key: string, match: (r: Row) => boolean, column: string, description: string): number {
    const r = this.row(key, match, description);
    const v = r[column];
    this.record(key, description, v);
    if (v == null || typeof v !== 'number') {
      const t = this.ctx.data.get(key)!;
      throw new MissingData(key, `${t.def.title}: no value for ${description}`);
    }
    return v;
  }

  record(key: string, description: string, value: Cell) {
    const t = this.ctx.data.get(key);
    if (!t) return;
    this.lookups.push({
      key,
      title: t.def.title,
      source: t.def.source,
      edition: t.data?.edition ?? null,
      status: t.data?.status ?? 'placeholder',
      description,
      value,
    });
  }

  /** Optional lookup: returns null instead of throwing. */
  tryValue(key: string, match: (r: Row) => boolean, column: string, description: string): number | null {
    try {
      return this.value(key, match, column, description);
    } catch (e) {
      if (e instanceof MissingData) return null;
      throw e;
    }
  }

  /** A jurisdiction rule: distributor table first, then the state table. */
  rule(ruleId: string, description: string): number | null {
    const dk = this.ctx.distributorId ? `${this.ctx.state}.DNSP.${this.ctx.distributorId}` : null;
    if (dk) {
      const v = this.tryValue(dk, (r) => r.rule === ruleId, 'value', description);
      if (v != null) return v;
      this.lookups.pop(); // drop the empty distributor lookup
    }
    return this.tryValue(`${this.ctx.state}.RULES`, (r) => r.rule === ruleId, 'value', description);
  }

  result<O>(ok: boolean | null, outputs: O): CalcResult<O> {
    return {
      calcId: this.calcId,
      title: this.title,
      ok,
      outputs,
      working: this.working,
      lookups: this.lookups,
      flags: this.flags,
      references: this.references,
    };
  }

  /** Result for a calc that stopped on missing data. */
  missing<O>(e: MissingData, outputs: O): CalcResult<O> {
    this.flag({
      severity: 'fail',
      code: 'missing-data',
      message: e.what,
      why: 'The calculation needs this table value. Enter it from your licensed copy on the Standards data screen.',
      fixes: [{ label: `Open Standards data: ${e.key}` }],
    });
    return this.result(null, outputs);
  }
}

export function round(n: number, dp = 2): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}

export function fmt(n: number, dp = 2): string {
  return round(n, dp).toFixed(dp);
}
