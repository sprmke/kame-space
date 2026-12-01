import type { TeamScope } from '@/features/dashboard/team/lib/teamScopeConfig';

export type CustomRoleFormDetailsStep = {
  kind: 'details';
  id: 'details';
  label: string;
};

export type CustomRoleFormListingsStep = {
  kind: 'listings';
  id: 'listings';
  label: string;
};

export type CustomRoleFormPermissionsStep = {
  kind: 'permissions';
  id: 'permissions';
  label: string;
};

export type CustomRoleFormPreviewStep = {
  kind: 'preview';
  id: 'preview';
  label: string;
};

export type CustomRoleFormStep =
  | CustomRoleFormDetailsStep
  | CustomRoleFormListingsStep
  | CustomRoleFormPermissionsStep
  | CustomRoleFormPreviewStep;

const DETAILS_STEP: CustomRoleFormDetailsStep = {
  kind: 'details',
  id: 'details',
  label: 'Details',
};

const LISTINGS_STEP: CustomRoleFormListingsStep = {
  kind: 'listings',
  id: 'listings',
  label: 'Listings',
};

const PERMISSIONS_STEP: CustomRoleFormPermissionsStep = {
  kind: 'permissions',
  id: 'permissions',
  label: 'Permissions',
};

const PREVIEW_STEP: CustomRoleFormPreviewStep = {
  kind: 'preview',
  id: 'preview',
  label: 'Preview',
};

/**
 * Wizard steps for create/edit custom role.
 * Org: Details → Listings → Permissions → Preview
 * Property / parking: Details → Permissions → Preview
 */
export function buildCustomRoleFormSteps(input: { scope: TeamScope }): CustomRoleFormStep[] {
  const steps: CustomRoleFormStep[] = [DETAILS_STEP];
  if (input.scope === 'org') {
    steps.push(LISTINGS_STEP);
  }
  steps.push(PERMISSIONS_STEP, PREVIEW_STEP);
  return steps;
}

export function customRoleFormStepLabels(steps: readonly CustomRoleFormStep[]): string[] {
  return steps.map((step) => step.label);
}

export function clampCustomRoleFormStepIndex(index: number, stepCount: number): number {
  if (stepCount <= 0) return 0;
  return Math.min(Math.max(0, index), stepCount - 1);
}

export function isCustomRoleNameValid(name: string): boolean {
  return name.trim().length > 0;
}

export function canSubmitCustomRole(name: string, permissions: readonly string[]): boolean {
  return isCustomRoleNameValid(name) && permissions.length > 0;
}

export function findCustomRoleFormStepIndex(
  steps: readonly CustomRoleFormStep[],
  kind: CustomRoleFormStep['kind']
): number {
  return steps.findIndex((step) => step.kind === kind);
}

/** Permissions for the seeded Full Access template, or empty if missing. */
/**
 * Starting permission set for a brand-new custom role.
 *
 * This used to seed the widest template (Full Access), so one mistaken click handed a new
 * role everything. Start from the seeded **Read Only** template instead: the operator opts
 * into capability rather than opting out of it, and the wizard still opens on a valid
 * (non-empty) selection. Falls back to the narrowest template, then to empty.
 */
const NARROWEST_SEEDED_TEMPLATE = 'read only';

export function defaultBaselineRolePermissions(
  templates: readonly { name: string; permissions: readonly string[] }[]
): string[] {
  const withPermissions = templates.filter((role) => role.permissions.length > 0);
  if (withPermissions.length === 0) return [];

  const readOnly = withPermissions.find(
    (role) => role.name.trim().toLowerCase() === NARROWEST_SEEDED_TEMPLATE
  );
  if (readOnly) return [...readOnly.permissions];

  const narrowest = withPermissions.reduce((smallest, role) =>
    role.permissions.length < smallest.permissions.length ? role : smallest
  );
  return [...narrowest.permissions];
}
