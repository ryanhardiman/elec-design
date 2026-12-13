// Runs the completion-test checks for a project, using the design results (Z_s,max, earth sizes, RCDs).
import { cableType } from '../data/catalogue';
import type { DataProvider } from '../data/resolve';
import { runVerifyCircuit, runVerifyInstallation } from './calcs/verification';
import type { DesignResult, StepItem } from './pipeline';
import { contextFor } from './pipeline';
import type { Project } from './project';

export function runVerification(project: Project, design: DesignResult, data: DataProvider): StepItem[] {
  const ctx = contextFor(project, data);
  const t = project.tests ?? { circuits: {} };
  const items: StepItem[] = [{ id: 'installation', label: 'Installation', result: runVerifyInstallation(ctx, { mecOhm: t.mecOhm, irInstallationMOhm: t.irInstallationMOhm }) }];
  for (const c of project.circuits) {
    const o = design.circuits[c.id];
    items.push({
      id: c.id,
      label: `${c.number} ${c.description}`,
      result: runVerifyCircuit(ctx, {
        label: `${c.number} ${c.description}`,
        phaseMm2: c.cable.sizeMm2,
        earthMm2: o?.earthMm2 ?? c.cable.earthMm2 ?? c.cable.sizeMm2,
        lengthM: c.route.lengthM,
        operatingTempC: cableType(c.cable.typeId)?.ratingTempC ?? 75,
        zsMaxOhm: o?.zsMaxOhm ?? null,
        rcdProtected: !!o?.rcd && o.rcd !== 'none',
        testTempC: t.testTempC ?? 20,
        zExtMeasOhm: t.zExtMeasOhm,
        test: t.circuits[c.id] ?? {},
      }),
    });
  }
  return items;
}
