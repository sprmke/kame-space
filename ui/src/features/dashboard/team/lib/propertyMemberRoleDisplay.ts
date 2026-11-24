/**
 * Property member role display.
 *
 * `property_members.role_id` stores `ADMIN` for any member whose access is an explicit
 * permission set rather than a template. Rendering that bucket as "Custom" told the
 * operator nothing: every seeded member, from Full Access down to Read Only, showed the
 * same grey badge. Resolve the effective role from the permission set instead, the way
 * the org scope already does (`orgMemberRoleDisplay.ts`).
 */

import { findMatchingTemplate } from '@/features/dashboard/team/lib/permissionTreeState';
import { PROPERTY_ADMIN_ROLE_ID } from '@/features/dashboard/team/lib/propertyTeamConstants';
import {
  CUSTOM_ROLE_COLOR,
  SEEDED_TEMPLATE_COLOR,
} from '@/features/dashboard/team/lib/propertyTeamRoles';
import { isSeededTemplateName } from '@/features/dashboard/team/lib/propertyTeamTemplates';
import type {
  CustomPropertyRole,
  PropertyRoleId,
} from '@/features/dashboard/team/types/propertyTeam';

/** Shown only when a member's permissions match no template at all. */
export const PROPERTY_CUSTOM_ROLE_LABEL = 'Custom permissions';

const CUSTOM_ROLE_FALLBACK_COLOR = 'bg-slate-500';

function findRole(
  roleId: PropertyRoleId,
  customRoles: CustomPropertyRole[]
): CustomPropertyRole | undefined {
  return customRoles.find((role) => role.id === roleId);
}

/**
 * Returns the template id a member effectively holds, or the stored id when it names a
 * role directly. `permissions` is optional so selectors that already pass a role id keep
 * their current behaviour.
 */
export function resolvePropertyMemberRoleId(
  roleId: PropertyRoleId,
  permissions: readonly string[] | undefined,
  customRoles: CustomPropertyRole[]
): PropertyRoleId {
  if (findRole(roleId, customRoles)) return roleId;
  if (permissions?.length) {
    const matched = findMatchingTemplate(permissions, customRoles);
    if (matched) return matched.id;
  }
  return roleId;
}

export function getPropertyMemberRoleLabel(
  roleId: PropertyRoleId,
  permissions: readonly string[] | undefined,
  customRoles: CustomPropertyRole[]
): string {
  const resolved = resolvePropertyMemberRoleId(roleId, permissions, customRoles);
  return findRole(resolved, customRoles)?.name ?? PROPERTY_CUSTOM_ROLE_LABEL;
}

export function getPropertyMemberRoleColor(
  roleId: PropertyRoleId,
  permissions: readonly string[] | undefined,
  customRoles: CustomPropertyRole[]
): string {
  const resolved = resolvePropertyMemberRoleId(roleId, permissions, customRoles);
  const role = findRole(resolved, customRoles);
  if (!role) return CUSTOM_ROLE_FALLBACK_COLOR;
  return isSeededTemplateName(role.name) ? SEEDED_TEMPLATE_COLOR : CUSTOM_ROLE_COLOR;
}

/** True when the member holds the explicit-permission bucket rather than a named role. */
export function isExplicitPropertyPermissionRole(roleId: PropertyRoleId): boolean {
  return roleId === PROPERTY_ADMIN_ROLE_ID;
}
