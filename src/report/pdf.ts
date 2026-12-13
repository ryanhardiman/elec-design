// PDF design report. Runs in the browser (and in tests under Node). No React here.
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';
import type { DataProvider } from '../data/resolve';
import { STANDARDS } from '../data/tables';
import { distributorName, jurisdiction } from '../data/jurisdictions';
import type { DesignResult, DesignStep } from '../engine/pipeline';
import type { Project } from '../engine/project';
import type { CalcResult, Flag } from '../engine/types';
import { SCHEDULE_HEADERS, scheduleRows } from './schedule';
import { runVerification } from '../engine/verify';

export interface ReportDetails {
  userName: string;
  company: string;
  licenceNo: string;
  recNo: string;
  /** PNG or JPEG data URL. */
  logoDataUrl?: string;
}

export interface ReportFonts {
  /** Base64 TTF data. Without fonts the report falls back to Helvetica with symbols spelled out. */
  regular: string;
  bold: string;
}

export interface ReportOptions {
  /** Include every working line (long). */
  working: boolean;
  generatedAt?: Date;
  appName?: string;
}

export interface TableUsed {
  key: string;
  title: string;
  source: string;
  edition: string | null;
  status: string;
}

export const reportDisclaimer = (state: string) =>
  'This report is a design aid. It does not replace the electrician’s own judgement or the published Standards, the NCC, ' +
  `the ${jurisdiction(state).sirName} or distributor requirements. Table values come from the data entered by the user ` +
  'from their own licensed copies (or the illustrative training pack), at the editions listed in this report. The person ' +
  'relying on this report must check that those editions are current and that the values are correct before designing or ' +
  'installing.';

/** Tables looked up anywhere in the design, with their edition and status. */
export function tablesUsed(design: DesignResult, data: DataProvider): TableUsed[] {
  const keys = new Set(design.steps.flatMap((s) => s.items.flatMap((i) => i.result.lookups.map((l) => l.key))));
  return [...keys]
    .sort()
    .map((key) => {
      const t = data.get(key);
      return { key, title: t?.def.title ?? key, source: t?.def.source ?? '', edition: t?.data?.edition ?? null, status: t?.data?.status ?? 'placeholder' };
    });
}

export function stepStatus(s: DesignStep): { label: string; tone: 'pass' | 'warn' | 'fail' | 'none' } {
  if (!s.available) return { label: 'Not in this version', tone: 'none' };
  if (!s.items.length) return { label: 'Nothing to check', tone: 'none' };
  const r = s.items.map((i) => i.result);
  if (r.some((x) => x.ok === false)) return { label: 'FAIL', tone: 'fail' };
  if (r.some((x) => x.ok === null)) return { label: 'Incomplete', tone: 'warn' };
  if (r.some((x) => x.flags.some((f) => f.severity === 'warn'))) return { label: 'Pass – warnings', tone: 'warn' };
  return { label: 'Pass', tone: 'pass' };
}

const PLAIN: [RegExp, string][] = [
  [/Ω/g, ' ohm'],
  [/≤/g, '<='],
  [/≥/g, '>='],
  [/²/g, '2'],
  [/³/g, '3'],
  [/½/g, '0.5'],
  [/Δ/g, 'd'],
  [/√/g, 'sqrt'],
  [/π/g, 'pi'],
  [/[⌈⌉]/g, ''],
  [/Σ/g, 'sum '],
  [/×/g, 'x'],
  [/·/g, '.'],
  [/[‘’]/g, "'"],
  [/[“”]/g, '"'],
  [/–|—/g, '-'],
  [/[₀-₉]/g, (c: string) => String(c.charCodeAt(0) - 0x2080)] as unknown as [RegExp, string],
  [/°/g, ' deg'],
  [/✓/g, 'OK'],
  [/✗/g, 'X'],
  [/[^\x20-\x7E\n]/g, ''],
];

const TONE: Record<string, [number, number, number]> = {
  pass: [21, 128, 61],
  warn: [180, 83, 9],
  fail: [185, 28, 28],
  none: [71, 85, 105],
  info: [30, 64, 175],
};

export function buildReport(project: Project, design: DesignResult, data: DataProvider, details: ReportDetails, opts: ReportOptions, fonts?: ReportFonts): jsPDF {
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  let font = 'helvetica';
  if (fonts) {
    doc.addFileToVFS('Report-Regular.ttf', fonts.regular);
    doc.addFont('Report-Regular.ttf', 'Report', 'normal');
    doc.addFileToVFS('Report-Bold.ttf', fonts.bold);
    doc.addFont('Report-Bold.ttf', 'Report', 'bold');
    font = 'Report';
  }
  const T = (s: string | number | null | undefined): string => {
    const v = s == null ? '' : String(s);
    return fonts ? v : PLAIN.reduce((acc, [re, rep]) => acc.replace(re, rep as string), v);
  };
  const training = project.dataMode === 'training';
  const when = opts.generatedAt ?? new Date();
  const appName = opts.appName ?? 'AU Elec Design';
  const M = 14; // margin
  const TOP = 30;
  const BOTTOM = 16;
  let y = TOP;
  const pageW = () => doc.internal.pageSize.getWidth();
  const pageH = () => doc.internal.pageSize.getHeight();
  const setFont = (style: 'normal' | 'bold', size: number, color: [number, number, number] = [15, 23, 42]) => {
    doc.setFont(font, style);
    doc.setFontSize(size);
    doc.setTextColor(...color);
  };
  const ensure = (h: number) => {
    if (y + h > pageH() - BOTTOM) {
      doc.addPage('a4', 'portrait');
      y = TOP;
    }
  };
  const heading = (text: string, size = 13) => {
    ensure(14);
    y += 3;
    setFont('bold', size, [30, 58, 138]);
    doc.text(T(text), M, y);
    y += size * 0.45 + 1;
  };
  const para = (text: string, size = 9, style: 'normal' | 'bold' = 'normal', color?: [number, number, number], indent = 0) => {
    setFont(style, size, color);
    const lines = doc.splitTextToSize(T(text), pageW() - 2 * M - indent) as string[];
    for (const ln of lines) {
      ensure(size * 0.42);
      doc.text(ln, M + indent, y);
      y += size * 0.42;
    }
    y += 1;
  };
  const table = (head: string[], body: string[][], extra: Parameters<typeof autoTable>[1] = {}) => {
    autoTable(doc, {
      head: [head.map(T)],
      body: body.map((r) => r.map(T)),
      startY: y,
      margin: { top: TOP, bottom: BOTTOM, left: M, right: M },
      styles: { font, fontSize: 8, cellPadding: 1.2, overflow: 'linebreak' },
      headStyles: { fillColor: [30, 58, 138], textColor: 255, font, fontStyle: 'bold' },
      theme: 'grid',
      ...extra,
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;
  };
  const flagLine = (f: Flag, prefix = '') => {
    const tone = f.severity === 'fail' ? TONE.fail : f.severity === 'warn' ? TONE.warn : TONE.info;
    para(`${prefix}${f.severity === 'fail' ? 'FAIL' : f.severity === 'warn' ? 'Warning' : 'Note'}: ${f.message}`, 8.5, f.severity === 'info' ? 'normal' : 'bold', tone, 2);
    if (f.why) para(f.why, 8, 'normal', [71, 85, 105], 6);
    for (const x of f.fixes ?? []) para(`Suggested fix: ${x.label}`, 8, 'normal', [15, 23, 42], 6);
  };

  // ---- 1. Project details ----
  setFont('bold', 18, [15, 23, 42]);
  doc.text(T('Electrical design report'), M, y);
  y += 7;
  setFont('normal', 11);
  doc.text(T(project.name), M, y);
  y += 6;
  if (training) {
    doc.setFillColor(254, 226, 226);
    doc.rect(M, y - 4, pageW() - 2 * M, 12, 'F');
    para('TRAINING DATA – NOT FOR DESIGN. This report uses illustrative values that are not from any Standard.', 10, 'bold', TONE.fail, 2);
    y += 3;
  }
  const dnsp = distributorName(project.site.state, project.distributorId);
  const cm = project.sections.find((s) => s.kind === 'consumer_mains');
  table(
    ['Item', 'Details'],
    [
      ['Client', project.client.name || '—'],
      ['Site', [project.site.address, project.site.suburb, project.site.state, project.site.postcode].filter(Boolean).join(' ') || '—'],
      ['Building', 'Class 1a single dwelling'],
      ['Distributor', dnsp],
      ['Supply', `${project.supply.phases === 1 ? 'Single' : 'Three'} phase, ${project.supply.service} service, point of supply: ${project.supply.pointOfSupply}`],
      ['Consumer mains', cm ? `${cm.cable.sizeMm2} mm², ${cm.route.lengthM} m` : '—'],
      ['Main switch', project.mainSwitch ? `${project.mainSwitch.ratingA} A, ${project.mainSwitch.shortCircuitkA ?? '—'} kA` : '—'],
      ...(project.pv
        ? [[
            'Solar PV',
            `${((project.pv.mppts.reduce((n, m) => n + m.strings * m.modulesPerString, 0) * project.pv.module.pmaxW) / 1000).toFixed(2)} kW array (${project.pv.mppts.map((m) => `${m.strings} × ${m.modulesPerString}`).join(' + ')}), ${project.pv.inverter.acKw} kW inverter${project.pv.exportLimitKw != null ? `, export limited to ${project.pv.exportLimitKw} kW` : ''}`,
          ]]
        : []),
      ...(project.battery ? [['Battery', `${project.battery.name || 'battery'}, ${project.battery.energyKwh} kWh, ${project.battery.pMaxW / 1000} kW`]] : []),
      ['Designed by', [details.userName, details.company].filter(Boolean).join(', ') || '—'],
      ['Licence / REC', `Licence ${details.licenceNo || '—'} · REC ${details.recNo || '—'}`],
      ['Report date', when.toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' })],
      ['Data used', training ? 'Training pack (illustrative)' : 'Standards data entered by the user'],
    ],
    { columnStyles: { 0: { cellWidth: 38, fontStyle: 'bold' } } },
  );
  const editions = STANDARDS.filter((s) => project.editions[s.id]).map((s) => [s.name, project.editions[s.id]]);
  if (editions.length) {
    heading('Editions designed to', 11);
    table(['Standard / document', 'Edition'], editions);
  }

  // ---- 2. Summary ----
  heading('Design summary');
  const s = design.summary;
  para(
    `Maximum demand ${s.maxDemandA != null ? `${s.maxDemandA.toFixed(2)} A` : '—'}${project.supply.phases === 3 ? ' (heaviest phase)' : ''}. ` +
      `${s.fails} failing check(s), ${s.warns} warning(s), ${s.incomplete} incomplete. ${s.unverifiedLookups} table value(s) used that are not marked verified.`,
    9.5,
  );
  autoTable(doc, {
    head: [['Step', 'Check', 'Result']].map((r) => r.map(T)),
    body: design.steps.map((st) => [String(st.n), T(st.title), T(stepStatus(st).label)]),
    startY: y,
    margin: { top: TOP, bottom: BOTTOM, left: M, right: M },
    styles: { font, fontSize: 8.5, cellPadding: 1.2 },
    headStyles: { fillColor: [30, 58, 138], textColor: 255, font, fontStyle: 'bold' },
    theme: 'grid',
    columnStyles: { 0: { cellWidth: 12 }, 2: { cellWidth: 40, fontStyle: 'bold' } },
    didParseCell: (h) => {
      if (h.section === 'body' && h.column.index === 2) h.cell.styles.textColor = TONE[stepStatus(design.steps[h.row.index]).tone];
    },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 4;

  // ---- 3. Items to resolve ----
  const issues = design.steps.flatMap((st) => st.items.flatMap((i) => i.result.flags.filter((f) => f.severity !== 'info').map((f) => ({ st, i, f }))));
  heading('Items to resolve');
  if (!issues.length) para('None – every check passed with the data used.', 9, 'normal', TONE.pass);
  for (const { st, i, f } of issues) {
    para(`Step ${st.n} – ${i.label}`, 8.5, 'bold', [15, 23, 42]);
    flagLine(f);
  }

  // ---- 4. Circuit schedule (landscape) ----
  doc.addPage('a4', 'landscape');
  y = TOP;
  heading('Circuit schedule');
  for (const b of project.boards) {
    const feeder = project.sections.find((x) => x.toBoardId === b.id);
    const ipf = design.boards[b.id]?.ipfA;
    para(
      `${b.name}${b.location ? ` – ${b.location}` : ''}. Prospective fault current ${ipf != null ? `${(ipf / 1000).toFixed(2)} kA` : '—'}.` +
        (feeder?.kind === 'submain' ? ` Fed by ${feeder.name}: ${feeder.cable.sizeMm2} mm², ${feeder.route.lengthM} m, ${feeder.deviceRatingA ?? '—'} A.` : ''),
      9,
      'bold',
    );
    const rows = scheduleRows(project, design, b.id);
    autoTable(doc, {
      head: [SCHEDULE_HEADERS.map(T)],
      body: rows.map((r) => r.cells.map(T)),
      startY: y,
      margin: { top: TOP, bottom: BOTTOM, left: M, right: M },
      styles: { font, fontSize: 7, cellPadding: 1 },
      headStyles: { fillColor: [30, 58, 138], textColor: 255, font, fontStyle: 'bold' },
      theme: 'grid',
      didParseCell: (h) => {
        if (h.section === 'body' && rows[h.row.index]?.bad) h.cell.styles.fillColor = [254, 226, 226];
      },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 5;
  }
  const rcds = project.rcds ?? [];
  if (rcds.length) {
    para('Shared RCDs', 9, 'bold');
    table(
      ['RCD', 'Board', 'Rating (A)', 'I_Δn (mA)', 'Type', 'Circuits'],
      rcds.map((r) => [
        r.name,
        project.boards.find((b) => b.id === r.boardId)?.name ?? '',
        String(r.ratingA),
        String(r.idnmA),
        r.type,
        project.circuits.filter((c) => c.rcdId === r.id && c.device.type !== 'RCBO').map((c) => c.number).join(', '),
      ]),
    );
  }

  // ---- 5. Calculations ----
  doc.addPage('a4', 'portrait');
  y = TOP;
  heading('Calculations');
  para(opts.working ? 'Full working for each check.' : 'Results and flags for each check. Full working is available in the app (or tick "include working" when making the report).', 8.5, 'normal', [71, 85, 105]);
  for (const st of design.steps.filter((x) => x.available)) {
    heading(`Step ${st.n} – ${st.title}`, 11);
    if (!st.items.length) para('Nothing to check.', 8.5, 'normal', [71, 85, 105]);
    for (const it of st.items) {
      const r: CalcResult = it.result;
      const tone = r.ok === false ? TONE.fail : r.ok === null ? TONE.warn : TONE.pass;
      ensure(opts.working ? 28 : 10);
      para(`${it.label} – ${r.ok === false ? 'FAIL' : r.ok === null ? 'INCOMPLETE' : 'PASS'}`, 9, 'bold', tone);
      if (opts.working && r.working.length) {
        table(
          ['Item', 'Formula', 'Working', 'Result'],
          r.working.map((w) => [w.label, w.formula ?? '', [w.substitution, w.note].filter(Boolean).join(' – '), w.value != null ? `${w.value}${w.unit ? ` ${w.unit}` : ''}` : '']),
          { styles: { font, fontSize: 7, cellPadding: 0.8 }, columnStyles: { 0: { cellWidth: 38 }, 1: { cellWidth: 38 }, 3: { cellWidth: 22 } } },
        );
      }
      for (const f of r.flags) flagLine(f);
      if (opts.working && r.references.length) para(`References: ${r.references.map((x) => `${x.standard} ${x.ref}`).join('; ')}`, 7.5, 'normal', [71, 85, 105], 2);
    }
  }

  // ---- 5b. Completion tests ----
  const tr = project.tests;
  if (tr && (Object.keys(tr.circuits).length || tr.mecOhm != null)) {
    heading('Completion test results');
    para(
      `Tested ${tr.date ? new Date(tr.date).toLocaleDateString('en-AU') : '(date not recorded)'} by ${tr.tester || '—'}; instrument ${tr.instrument || '—'}; ` +
        `test temperature ${tr.testTempC ?? 20} °C; measured Z_ext ${tr.zExtMeasOhm ?? '—'} Ω; main earthing conductor ${tr.mecOhm ?? '—'} Ω.`,
      8.5,
    );
    const v = runVerification(project, design, data);
    table(
      ['Cct', 'R_phe calc (Ω)', 'R_phe meas (Ω)', 'Z_s op (Ω)', 'Z_s max (Ω)', 'IR (MΩ)', 'Polarity', 'Connections', 'RCD (ms)', 'Result'],
      project.circuits.map((c) => {
        const r = v.find((i) => i.id === c.id)!.result;
        const o = r.outputs as { rpheCalcOhm: number; zsOpOhm: number | null };
        const t = tr.circuits[c.id] ?? {};
        const yn = (x?: boolean) => (x == null ? '—' : x ? 'OK' : 'FAIL');
        return [
          c.number,
          o.rpheCalcOhm.toFixed(3),
          t.rpheOhm?.toString() ?? '—',
          o.zsOpOhm != null ? o.zsOpOhm.toFixed(3) : '—',
          design.circuits[c.id]?.zsMaxOhm?.toFixed(3) ?? '—',
          t.irMOhm?.toString() ?? '—',
          yn(t.polarityOk),
          yn(t.connectionsOk),
          t.rcdTripMs?.toString() ?? '—',
          r.ok === true ? 'PASS' : r.ok === false ? 'FAIL' : 'INCOMPLETE',
        ];
      }),
      { styles: { font, fontSize: 7, cellPadding: 0.8 } },
    );
    for (const it of v) for (const f of it.result.flags.filter((x) => x.severity === 'fail')) flagLine(f);
  }
  if (project.lastCheck) para(`Design accepted ${new Date(project.lastCheck.at).toLocaleDateString('en-AU')}.`, 8.5, 'normal', [71, 85, 105]);

  // ---- 6. Data sources ----
  heading('Standards data used');
  para(
    training
      ? 'All table values in this report come from the training pack. They are illustrative only, are not from any Standard, and must not be used for design.'
      : 'Table values were entered by the user from their own licensed copies of the documents below. Status "entered" means not yet checked by a second person; "verified" means checked.',
    8.5,
  );
  const used = tablesUsed(design, data);
  table(
    ['Table', 'Source', 'Edition', 'Status'],
    used.map((t) => [`${t.title} (${t.key})`, t.source, t.edition ?? 'not entered', t.status]),
    { styles: { font, fontSize: 7, cellPadding: 0.8 }, columnStyles: { 2: { cellWidth: 30 }, 3: { cellWidth: 18 } } },
  );

  // ---- 7. Disclaimer and declaration ----
  heading('Disclaimer');
  para(reportDisclaimer(project.site.state), 8.5);
  heading('Designer');
  ensure(30);
  para(`Name: ${details.userName || '______________________'}    Licence: ${details.licenceNo || '__________'}    REC: ${details.recNo || '__________'}`, 9);
  y += 8;
  para('Signature: ______________________________        Date: ______________', 9);

  // ---- Header and footer on every page ----
  const pages = doc.getNumberOfPages();
  for (let n = 1; n <= pages; n++) {
    doc.setPage(n);
    const w = pageW();
    const h = pageH();
    let x = M;
    if (details.logoDataUrl && /^data:image\/(png|jpe?g);/.test(details.logoDataUrl)) {
      try {
        const props = doc.getImageProperties(details.logoDataUrl);
        const lh = 14;
        const lw = Math.min(40, (props.width / props.height) * lh);
        doc.addImage(details.logoDataUrl, M, 8, lw, (lw / props.width) * props.height);
        x = M + lw + 4;
      } catch {
        /* unreadable logo – skip */
      }
    }
    setFont('bold', 10);
    doc.text(T(details.company || details.userName || ''), x, 12);
    setFont('normal', 8, [71, 85, 105]);
    const ids = [details.licenceNo && `Licence ${details.licenceNo}`, details.recNo && `REC ${details.recNo}`].filter(Boolean).join(' · ');
    if (ids) doc.text(T(ids), x, 16.5);
    doc.text(T(project.name), w - M, 12, { align: 'right' });
    doc.text(T([project.site.address, project.site.suburb].filter(Boolean).join(', ')), w - M, 16.5, { align: 'right' });
    doc.setDrawColor(203, 213, 225);
    doc.line(M, 22, w - M, 22);
    doc.line(M, h - 11, w - M, h - 11);
    setFont('normal', 7, [100, 116, 139]);
    doc.text(T(`${appName} · generated ${when.toLocaleDateString('en-AU')} · design aid only – see disclaimer`), M, h - 7);
    doc.text(`${n} / ${pages}`, w - M, h - 7, { align: 'right' });
    if (training) {
      setFont('bold', 8, TONE.fail);
      doc.text(T('TRAINING DATA – NOT FOR DESIGN'), w / 2, h - 3.5, { align: 'center' });
    }
  }
  return doc;
}
