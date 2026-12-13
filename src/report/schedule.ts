// Circuit schedule rows, shared by the on-screen schedule and the PDF report.
import { cableType } from '../data/catalogue';
import type { DesignResult } from '../engine/pipeline';
import type { Project } from '../engine/project';

const n = (v: number | null | undefined, dp = 2) => (v == null ? '—' : v.toFixed(dp));

export const SCHEDULE_HEADERS = ['Cct', 'Description', 'Device', 'I_N (A)', 'kA', 'RCD', 'Cable', 'Earth', 'Length (m)', 'I_B (A)', 'I_z (A)', 'V_d (V)', 'Total VD %', 'Z_s (Ω)', 'Z_s max (Ω)'];

export interface ScheduleRow {
  id: string;
  cells: string[];
  bad: boolean;
}

export function scheduleRows(p: Project, design: DesignResult, boardId: string): ScheduleRow[] {
  return p.circuits
    .filter((c) => c.boardId === boardId)
    .map((c) => {
      const o = design.circuits[c.id];
      const bad =
        (o?.izA != null && o.izA < c.device.ratingA) ||
        (o?.runningPct != null && o.runningPct > 5) ||
        (o?.zsOhm != null && o.zsMaxOhm != null && o.zsOhm > o.zsMaxOhm);
      return {
        id: c.id,
        bad,
        cells: [
          c.number,
          c.description,
          `${c.device.type} ${c.device.curve}`,
          String(c.device.ratingA),
          String(c.device.breakingkA ?? 6),
          o?.rcd && o.rcd !== 'none' ? o.rcd : '—',
          `${c.cable.sizeMm2} mm² ${cableType(c.cable.typeId)?.name.split(',')[0] ?? ''}`,
          o?.earthMm2 != null ? String(o.earthMm2) : '—',
          String(c.route.lengthM),
          n(o?.designA),
          n(o?.izA),
          n(o?.vdV),
          n(o?.runningPct),
          n(o?.zsOhm, 3),
          n(o?.zsMaxOhm, 3),
        ],
      };
    });
}
