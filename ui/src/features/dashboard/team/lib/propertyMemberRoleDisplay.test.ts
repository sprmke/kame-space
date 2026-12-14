import { describe, expect, it } from 'vitest';

import {
  PROPERTY_CUSTOM_ROLE_LABEL,
  getPropertyMemberRoleColor,
  getPropertyMemberRoleLabel,
  resolvePropertyMemberRoleId,
} from '@/features/dashboard/team/lib/propertyMemberRoleDisplay';
import { PROPERTY_ADMIN_ROLE_ID } from '@/features/dashboard/team/lib/propertyTeamConstants';
import type { CustomPropertyRole } from '@/features/dashboard/team/types/propertyTeam';

const roles: CustomPropertyRole[] = [
  { id: 'role-full', name: 'Full Access', permissions: ['a', 'b', 'c'] },
  { id: 'role-ops', name: 'Operations', permissions: ['a', 'b'] },
  { id: 'role-read', name: 'Read Only', permissions: ['a'] },
  { id: 'role-desk', name: 'Front Desk', permissions: ['a', 'b', 'c', 'd'] },
];

describe('propertyMemberRoleDisplay', () => {
  it('resolves the stored ADMIN bucket to the template its permissions match', () => {
    expect(resolvePropertyMemberRoleId(PROPERTY_ADMIN_ROLE_ID, ['a', 'b'], roles)).toBe('role-ops');
    expect(getPropertyMemberRoleLabel(PROPERTY_ADMIN_ROLE_ID, ['a'], roles)).toBe('Read Only');
    expect(getPropertyMemberRoleLabel(PROPERTY_ADMIN_ROLE_ID, ['a', 'b', 'c'], roles)).toBe(
      'Full Access'
    );
  });

  it('keeps a directly assigned role id', () => {
    expect(getPropertyMemberRoleLabel('role-desk', ['a', 'b', 'c', 'd'], roles)).toBe('Front Desk');
  });

  it('falls back to an honest label when no template matches', () => {
    expect(getPropertyMemberRoleLabel(PROPERTY_ADMIN_ROLE_ID, ['z'], roles)).toBe(
      PROPERTY_CUSTOM_ROLE_LABEL
    );
    expect(getPropertyMemberRoleLabel(PROPERTY_ADMIN_ROLE_ID, [], roles)).toBe(
      PROPERTY_CUSTOM_ROLE_LABEL
    );
    expect(getPropertyMemberRoleLabel(PROPERTY_ADMIN_ROLE_ID, undefined, roles)).toBe(
      PROPERTY_CUSTOM_ROLE_LABEL
    );
  });

  it('never labels a member "Custom" when a template matches', () => {
    for (const role of roles) {
      expect(getPropertyMemberRoleLabel(PROPERTY_ADMIN_ROLE_ID, role.permissions, roles)).toBe(
        role.name
      );
    }
  });

  it('tints seeded templates and custom roles differently', () => {
    expect(getPropertyMemberRoleColor(PROPERTY_ADMIN_ROLE_ID, ['a', 'b'], roles)).toBe(
      'bg-sky-500'
    );
    expect(getPropertyMemberRoleColor('role-desk', ['a'], roles)).toBe('bg-violet-500');
    expect(getPropertyMemberRoleColor(PROPERTY_ADMIN_ROLE_ID, [], roles)).toBe('bg-slate-500');
  });

  it('does not depend on role ordering', () => {
    const reversed = [...roles].reverse();
    expect(getPropertyMemberRoleLabel(PROPERTY_ADMIN_ROLE_ID, ['a', 'b'], reversed)).toBe(
      'Operations'
    );
  });
});
