import { CONTROLLER_IDS, type ControllerConfigId } from '../core/types';
import { arms, isPrimary, type Arm, type Budget } from '../v4/design';
import type { report } from '../v4/report';

// Display metadata only. The original arms object belongs to the sealed protocol.
export const terms =
  'GA selects units, tiers and placement. Before battle, PSO tunes how each class scores targets, movement and ability use. Units respond to the board during combat while the weights stay fixed.';

const primaryIds = { rule_based: 'R', ga_only: 'G', pso_only: 'P', ga_pso: 'H' } as const;
export const mainArms = CONTROLLER_IDS.map((id) => primaryIds[id]);
export const ablations = (budget: Budget): Arm[] => budget === 'equal_total' ? ['D'] : ['D', 'F'];

export function displayArm(arm: Arm) {
  const base = arms[arm];
  const formation = arm === 'G' || arm === 'H' || arm === 'F' ? 'GA' : 'Fixed';
  const combat = base.combat === 'Basic' ? 'Basic' :
    base.weightSource === 'Default' ? 'Default weights' : 'PSO tactics';
  const name = arm === 'D' ? 'Fixed army + default weights' :
    arm === 'F' ? 'GA + default weights' : base.name;
  return { ...base, name, formation, combat, group: isPrimary(arm) ? 'Primary' : 'Supplementary' };
}

export function condition(id: ControllerConfigId, role?: string) {
  return displayArm(role === 'diagnostic' ? 'D' : primaryIds[id]);
}

// The inspector and browser export share the same labels. Keep all measurements
// and arm IDs, and never mutate the engine report or the journal.
export function displayReport(raw: ReturnType<typeof report>) {
  const label = <T extends { arm: Arm }>(row: T) => ({ ...row, ...displayArm(row.arm) });
  return {
    ...raw,
    terms,
    estimates: raw.estimates.map((e) => ({
      ...e,
      main: e.main.map(label),
      diagnostic: e.diagnostic.map(label),
      reserve: e.reserve.map(label),
      adaptation: e.adaptation.map(label),
    })),
  };
}
