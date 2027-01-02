import { Fragment, useEffect, useMemo, useState } from 'react';

import { Check, X } from 'lucide-react';

import { CustomRolesSection } from '@/features/dashboard/team/components/CustomRolesSection';
import { RoleDot } from '@/features/dashboard/team/components/RoleBadge';
import { buildRoleMatrixColumnsForScope } from '@/features/dashboard/team/lib/teamRoleHelpers';
import { getTeamScopeConfig, type TeamScope } from '@/features/dashboard/team/lib/teamScopeConfig';
import type { CustomPropertyRole } from '@/features/dashboard/team/types/propertyTeam';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { SlidingTabs, SlidingTabsList, SlidingTabsTrigger } from '@/components/ui/sliding-tabs';
import { useIsBelowMd } from '@/hooks/useMediaQuery';

type Props = {
  scope?: TeamScope;
  customRoles: CustomPropertyRole[];
  memberCountByRole: (roleId: string) => number;
  onCreateCustomRole: () => void;
  onEditCustomRole: (role: CustomPropertyRole) => void;
  onDeleteCustomRole: (role: CustomPropertyRole) => void;
  onDuplicateCustomRole?: (role: CustomPropertyRole) => void;
  canManage?: boolean;
};

export function TeamPermissionsTab({
  scope = 'property',
  customRoles,
  memberCountByRole,
  onCreateCustomRole,
  onEditCustomRole,
  onDeleteCustomRole,
  onDuplicateCustomRole,
  canManage = true,
}: Props) {
  const config = getTeamScopeConfig(scope);
  const columns = buildRoleMatrixColumnsForScope(scope, customRoles);
  const matrixTitle = 'Role permissions';

  // Below `md` the comparison table is 640px wide inside a ~310px scroller: the permission
  // name scrolls out of view while you read a role column. Show one role at a time instead.
  const compact = useIsBelowMd();
  const [activeRoleId, setActiveRoleId] = useState(columns[0]?.id ?? '');
  const activeRole = useMemo(
    () => columns.find((column) => column.id === activeRoleId) ?? columns[0],
    [columns, activeRoleId]
  );

  useEffect(() => {
    if (!columns.some((column) => column.id === activeRoleId)) {
      setActiveRoleId(columns[0]?.id ?? '');
    }
  }, [columns, activeRoleId]);

  return (
    <div className="space-y-3 sm:space-y-4">
      <CustomRolesSection
        scope={scope}
        customRoles={customRoles}
        memberCountByRole={memberCountByRole}
        onCreate={onCreateCustomRole}
        onEdit={onEditCustomRole}
        onDelete={onDeleteCustomRole}
        onDuplicate={onDuplicateCustomRole}
        canManage={canManage}
      />
      <Card>
        <CardHeader className="pb-3">
          <CardTitle>{matrixTitle}</CardTitle>
        </CardHeader>
        <CardContent>
          {compact ? (
            <div className="space-y-4">
              <SlidingTabs value={activeRole?.id ?? ''} onValueChange={setActiveRoleId}>
                <SlidingTabsList
                  size="compact"
                  aria-label="Role to compare"
                  remeasureDeps={[columns.length]}
                >
                  {columns.map((role) => (
                    <SlidingTabsTrigger
                      key={role.id}
                      value={role.id}
                      id={`team-role-tab-${role.id}`}
                      aria-controls="team-role-permissions"
                    >
                      <RoleDot scope={scope} roleId={role.id} customRoles={customRoles} />
                      <span>{role.label}</span>
                    </SlidingTabsTrigger>
                  ))}
                </SlidingTabsList>
              </SlidingTabs>

              <div
                id="team-role-permissions"
                role="tabpanel"
                tabIndex={0}
                aria-labelledby={
                  activeRole ? `team-role-tab-${activeRole.id}` : 'team-role-permissions'
                }
                className="focus-visible:ring-ring space-y-4 rounded-lg focus-visible:outline-none focus-visible:ring-2"
              >
                {config.categories.map((category) => (
                  <section key={category}>
                    <h4 className="text-muted-foreground mb-1 text-xs font-medium uppercase tracking-wide">
                      {category}
                    </h4>
                    <ul className="divide-border border-border divide-y rounded-lg border">
                      {config.permissions
                        .filter((permission) => permission.category === category)
                        .map((permission) => {
                          const Icon = permission.icon;
                          const allowed = Boolean(activeRole?.permissions.includes(permission.id));
                          return (
                            <li
                              key={permission.id}
                              className="flex items-start gap-2.5 px-3 py-2.5"
                            >
                              <Icon
                                className="text-muted-foreground mt-0.5 size-4 shrink-0"
                                aria-hidden
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-sm leading-snug">{permission.name}</p>
                                <p className="text-muted-foreground text-xs leading-snug">
                                  {permission.description}
                                </p>
                              </div>
                              {allowed ? (
                                <Check
                                  className="mt-0.5 size-4 shrink-0 text-green-600 dark:text-green-500"
                                  aria-label="Allowed"
                                />
                              ) : (
                                <X
                                  className="text-muted-foreground/40 mt-0.5 size-4 shrink-0"
                                  aria-label="Not allowed"
                                />
                              )}
                            </li>
                          );
                        })}
                    </ul>
                  </section>
                ))}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl">
              {/* Descriptions are dropped below `xl`: at 1024 the sidebar leaves ~700px, and
                  the two-line description forced every column to wrap. */}
              <table className="w-full min-w-[520px]">
                <thead>
                  <tr className="border-b">
                    <th className="bg-card sticky left-0 z-10 px-3 py-3 text-left text-sm font-medium sm:px-4">
                      Permission
                    </th>
                    {columns.map((role) => (
                      <th key={role.id} className="px-3 py-3 text-center sm:px-4">
                        <div className="flex flex-col items-center gap-1">
                          <RoleDot scope={scope} roleId={role.id} customRoles={customRoles} />
                          <span className="max-w-[5rem] text-center text-xs font-medium leading-tight">
                            {role.label}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {config.categories.map((category) => (
                    <Fragment key={category}>
                      <tr className="bg-muted/50">
                        <td
                          colSpan={columns.length + 1}
                          className="px-3 py-2 text-sm font-medium sm:px-4"
                        >
                          {category}
                        </td>
                      </tr>
                      {config.permissions
                        .filter((permission) => permission.category === category)
                        .map((permission) => {
                          const Icon = permission.icon;
                          return (
                            <tr key={permission.id} className="hover:bg-muted/30 border-b">
                              <td className="bg-card sticky left-0 z-10 px-3 py-2 sm:px-4">
                                <div className="flex items-start gap-2">
                                  <Icon
                                    className="text-muted-foreground mt-0.5 size-4 shrink-0"
                                    aria-hidden
                                  />
                                  <div className="min-w-0">
                                    <p className="text-sm">{permission.name}</p>
                                    <p className="text-muted-foreground hidden text-xs xl:block">
                                      {permission.description}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              {columns.map((role) => (
                                <td key={role.id} className="px-3 py-2 text-center sm:px-4">
                                  {role.permissions.includes(permission.id) ? (
                                    <Check
                                      className="mx-auto size-5 text-green-600 dark:text-green-500"
                                      aria-label="Allowed"
                                    />
                                  ) : (
                                    <X
                                      className="text-muted-foreground/30 mx-auto size-5"
                                      aria-label="Not allowed"
                                    />
                                  )}
                                </td>
                              ))}
                            </tr>
                          );
                        })}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
