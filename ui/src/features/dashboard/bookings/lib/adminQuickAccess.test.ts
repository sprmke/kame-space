import { describe, expect, it } from 'vitest';

import {
  resolveQuickAccessPaths,
  resolveQuickAccessScope,
  resolveQuickAccessUnreadBadges,
} from '@/features/dashboard/bookings/lib/adminQuickAccess';

describe('resolveQuickAccessScope', () => {
  it('detects parking, property, and org scopes', () => {
    expect(resolveQuickAccessScope('/org/acme/parking/slot-1/pricing')).toBe('parking');
    expect(resolveQuickAccessScope('/org/acme/property/home/bookings')).toBe('property');
    expect(resolveQuickAccessScope('/org/acme/dashboard')).toBe('org');
  });
});

describe('resolveQuickAccessPaths', () => {
  it('resolves property team, inbox, and help paths', () => {
    expect(
      resolveQuickAccessPaths({
        scope: 'property',
        orgSlug: 'acme',
        propertySlug: 'home',
      })
    ).toEqual({
      teamHref: '/org/acme/property/home/team',
      messagesHref: '/org/acme/property/home/messages',
      helpHref: '/org/acme/property/home/help-support',
    });
  });

  it('resolves parking team, inbox, and help paths', () => {
    expect(
      resolveQuickAccessPaths({
        scope: 'parking',
        orgSlug: 'acme',
        parkingSlug: 'slot-1',
      })
    ).toEqual({
      teamHref: '/org/acme/parking/slot-1/team',
      messagesHref: '/org/acme/parking/slot-1/messages',
      helpHref: '/org/acme/parking/slot-1/help-support',
    });
  });

  it('resolves org team and help without messages', () => {
    expect(
      resolveQuickAccessPaths({
        scope: 'org',
        orgSlug: 'acme',
      })
    ).toEqual({
      teamHref: '/org/acme/team',
      messagesHref: null,
      helpHref: '/org/acme/help-support',
    });
  });

  it('returns nulls without an org slug', () => {
    expect(resolveQuickAccessPaths({ scope: 'org', orgSlug: null })).toEqual({
      teamHref: null,
      messagesHref: null,
      helpHref: null,
    });
  });
});

describe('resolveQuickAccessUnreadBadges', () => {
  it('splits inbox from other activity and keeps a combined collapsed total', () => {
    expect(
      resolveQuickAccessUnreadBadges({
        unreadCount: 7,
        unreadInbox: 3,
        unreadBookings: 2,
        unreadReviews: 2,
      })
    ).toEqual({
      collapsedCount: 7,
      messagesUnreadCount: 3,
      notificationsUnreadCount: 4,
    });
  });

  it('falls back to unreadCount minus inbox when activity buckets are missing', () => {
    expect(
      resolveQuickAccessUnreadBadges({
        unreadCount: 5,
        unreadInbox: 2,
      })
    ).toEqual({
      collapsedCount: 5,
      messagesUnreadCount: 2,
      notificationsUnreadCount: 3,
    });
  });
});
