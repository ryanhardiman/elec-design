import { NavLink, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { useMemo } from 'react';
import type { Project } from '../../../engine/project';
import { applyPatch } from '../../../engine/project';
import { runDesign } from '../../../engine/pipeline';
import type { DesignResult } from '../../../engine/pipeline';
import type { Fix } from '../../../engine/types';
import type { DataProvider } from '../../../data/resolve';
import { diffSnapshot } from '../../../engine/recheck';
import type { RecheckDiff } from '../../../engine/recheck';
import { Testing } from './Testing';
import { Recheck } from './Recheck';
import { useDataProvider, useProject } from '../../../store/hooks';
import { exportProject } from '../../../store/io';
import { Button, TrainingBanner } from '../../components/ui';
import { Setup } from './Setup';
import { Loads } from './Loads';
import { Boards } from './Boards';
import { Circuits } from './Circuits';
import { Design } from './Design';
import { Schedule } from './Schedule';
import { Conduits } from './Conduits';
import { Lighting } from './Lighting';
import { Report } from './Report';
import { Solar } from './Solar';

export interface ProjectProps {
  project: Project;
  update: (p: Project) => void;
  design: DesignResult;
  applyFix: (f: Fix) => void;
  data: DataProvider;
  recheck: RecheckDiff | null;
}

const TABS = [
  ['setup', 'Setup'],
  ['loads', 'Loads'],
  ['boards', 'Boards & mains'],
  ['circuits', 'Circuits'],
  ['conduits', 'Conduits'],
  ['lighting', 'Lighting (NCC)'],
  ['solar', 'Solar & battery'],
  ['design', 'Design'],
  ['schedule', 'Schedule'],
  ['testing', 'Testing'],
  ['recheck', 'Re-check'],
  ['report', 'Report'],
] as const;

export function ProjectLayout() {
  const { id } = useParams();
  const [project, update] = useProject(id);
  const data = useDataProvider(project?.dataMode ?? 'licensed');
  const design = useMemo(() => (project ? runDesign(project, data) : null), [project, data]);
  if (project === undefined || !design) return <p className="text-sm text-slate-600">Loading…</p>;

  const applyFix = (f: Fix) => {
    const all = [...(f.patch ? [f.patch] : []), ...(f.patches ?? [])];
    if (all.length) update(all.reduce((p, x) => applyPatch(p, x), project));
  };
  const recheck = project.lastCheck ? diffSnapshot(project.lastCheck, project, design, data) : null;
  const props: ProjectProps = { project, update, design, applyFix, data, recheck };
  const s = design.summary;

  return (
    <div className="space-y-3">
      {project.dataMode === 'training' && <TrainingBanner />}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold">{project.name}</h1>
          <div className="text-xs text-slate-600">
            MD {s.maxDemandA != null ? `${s.maxDemandA.toFixed(2)} A` : '—'} ·{' '}
            <span className={s.fails ? 'font-semibold text-red-700' : ''}>{s.fails} fail{s.fails === 1 ? '' : 's'}</span> · {s.warns} warning{s.warns === 1 ? '' : 's'} ·{' '}
            {s.incomplete} incomplete
          </div>
        </div>
        <Button small onClick={() => exportProject(project)}>
          Export project
        </Button>
      </div>
      {recheck?.changed && (
        <div className="no-print rounded-md border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900">
          Standards data or results have changed since this design was last checked ({new Date(project.lastCheck!.at).toLocaleDateString('en-AU')}).{' '}
          <NavLink to={`/p/${project.id}/recheck`} className="font-semibold underline">
            Review the changes
          </NavLink>
        </div>
      )}
      <nav className="no-print -mx-3 flex gap-1 overflow-x-auto border-b border-slate-200 px-3">
        {TABS.map(([path, label]) => (
          <NavLink
            key={path}
            to={`/p/${project.id}/${path}`}
            className={({ isActive }) => `whitespace-nowrap border-b-2 px-3 py-2 text-sm ${isActive ? 'border-blue-800 font-semibold text-blue-900' : 'border-transparent text-slate-600'}`}
          >
            {label}
          </NavLink>
        ))}
      </nav>
      <Routes>
        <Route index element={<Navigate to="setup" replace />} />
        <Route path="setup" element={<Setup {...props} />} />
        <Route path="loads" element={<Loads {...props} />} />
        <Route path="boards" element={<Boards {...props} />} />
        <Route path="circuits" element={<Circuits {...props} />} />
        <Route path="conduits" element={<Conduits {...props} />} />
        <Route path="lighting" element={<Lighting {...props} />} />
        <Route path="solar" element={<Solar {...props} />} />
        <Route path="design" element={<Design {...props} />} />
        <Route path="design/:step" element={<Design {...props} />} />
        <Route path="schedule" element={<Schedule {...props} />} />
        <Route path="report" element={<Report {...props} />} />
        <Route path="testing" element={<Testing {...props} />} />
        <Route path="recheck" element={<Recheck {...props} />} />
      </Routes>
    </div>
  );
}
