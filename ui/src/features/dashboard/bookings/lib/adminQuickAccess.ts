import {
  orgTeamPath,
  parkingInboxPath,
  parkingSectionPath,
  propertyInboxPath,
  propertySectionPath,
} from '@/features/dashboard/org/lib/tenantPaths';
import { orgSectionPath } from '@/features/dashboard/team/lib/orgPermissions';

export type QuickAccessScope = 'org' | 'property' | 'parking';

export type QuickAccessPaths = {
  teamHref: string | null;
  messagesHref: string | null;
  helpHref: string | null;
};

export function resolveQuickAccessScope(pathname: string): QuickAccessScope {
  if (/\/parking\//.test(pathname)) return 'parking';
  if (/\/property\//.test(pathname)) return 'property';
  return 'org';
}

export function resolveQuickAccessPaths(input: {
  scope: QuickAccessScope;
  orgSlug: string | null | undefined;
  propertySlug?: string | null;
  parkingSlug?: string | null;
}): QuickAccessPaths {
  const orgSlug = input.orgSlug?.trim();
  if (!orgSlug) return { teamHref: null, messagesHref: null, helpHref: null };

  if (input.scope === 'parking' && input.parkingSlug) {
    return {
      teamHref: parkingSectionPath(orgSlug, input.parkingSlug, 'team'),
      messagesHref: parkingInboxPath(orgSlug, input.parkingSlug),
      helpHref: parkingSectionPath(orgSlug, input.parkingSlug, 'help-support'),
    };
  }

  if (input.scope === 'property' && input.propertySlug) {
    return {
      teamHref: propertySectionPath(orgSlug, input.propertySlug, 'team'),
      messagesHref: propertyInboxPath(orgSlug, input.propertySlug),
      helpHref: propertySectionPath(orgSlug, input.propertySlug, 'help-support'),
    };
  }

  return {
    teamHref: orgTeamPath(orgSlug),
    messagesHref: null,
    helpHref: orgSectionPath(orgSlug, 'help-support'),
  };
}

/** Collapsed FAB total + per-action split (inbox vs other activity). */
export function resolveQuickAccessUnreadBadges(input: {
  unreadCount: number;
  unreadInbox?: number;
  unreadBookings?: number;
  unreadReviews?: number;
}): {
  collapsedCount: number;
  messagesUnreadCount: number;
  notificationsUnreadCount: number;
} {
  const messagesUnreadCount = Math.max(0, input.unreadInbox ?? 0);
  const activity =
    input.unreadBookings != null || input.unreadReviews != null
      ? Math.max(0, (input.unreadBookings ?? 0) + (input.unreadReviews ?? 0))
      : Math.max(0, input.unreadCount - messagesUnreadCount);

  return {
    collapsedCount: Math.max(0, input.unreadCount),
    messagesUnreadCount,
    notificationsUnreadCount: activity,
  };
}
