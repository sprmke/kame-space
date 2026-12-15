import { describe, expect, it } from 'vitest';

import {
  buildAdminV3Tabs,
  flattenNavigableNavItems,
  resolveAdminV3TabActiveKey,
  resolveBottomTabActiveKey,
  splitAdminBottomNav,
  ASSISTANT_TAB_KEY,
  NOTIFICATIONS_TAB_KEY,
} from '@/features/dashboard/bookings/lib/adminBottomNav';
import {
  buildOrgNavSections,
  buildPropertyNavSections,
} from '@/features/dashboard/bookings/lib/adminSidebarNav';
import { MORE_TAB_KEY } from '@/components/mobile/BottomTabBar';

describe('buildAdminV3Tabs', () => {
  it('property scope is Today · Bookings · Inbox · Work · You', () => {
    const tabs = buildAdminV3Tabs({
      scope: 'property',
      basePath: '/org/acme/property/solea',
    });
    expect(tabs.map((t) => t.label)).toEqual(['Today', 'Bookings', 'Inbox', 'Work', 'You']);
    expect(tabs.map((t) => t.href)).toEqual([
      '/org/acme/property/solea',
      '/org/acme/property/solea/bookings',
      '/org/acme/property/solea/inbox',
      '/org/acme/property/solea/work',
      '/org/acme/property/solea/you',
    ]);
  });

  it('org scope is Today · Bookings · Alerts · Work · You', () => {
    const tabs = buildAdminV3Tabs({
      scope: 'org',
      basePath: '/org/acme',
    });
    expect(tabs.map((t) => t.label)).toEqual(['Today', 'Bookings', 'Alerts', 'Work', 'You']);
    expect(tabs[2]?.href).toBe('/org/acme/alerts');
  });

  it('super-admin scope is Overview · Approvals · Orgs · Support · Console', () => {
    const tabs = buildAdminV3Tabs({
      scope: 'super-admin',
      basePath: '/admin',
    });
    expect(tabs.map((t) => t.label)).toEqual([
      'Overview',
      'Approvals',
      'Orgs',
      'Support',
      'Console',
    ]);
  });
});

describe('resolveAdminV3TabActiveKey', () => {
  it('maps property finance to work', () => {
    expect(resolveAdminV3TabActiveKey('/org/acme/property/solea/finance')).toBe('work');
  });

  it('maps org alerts to alerts', () => {
    expect(resolveAdminV3TabActiveKey('/org/acme/alerts')).toBe('alerts');
  });
});

describe('flattenNavigableNavItems', () => {
  it('returns href items only', () => {
    const items = flattenNavigableNavItems(buildOrgNavSections('acme'));
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((item) => Boolean(item.href))).toBe(true);
  });
});

describe('splitAdminBottomNav', () => {
  it('uses route tabs plus More only (Quick Access is the FAB)', () => {
    const { tabItems, primaryHrefs } = splitAdminBottomNav(
      buildPropertyNavSections('acme', 'home'),
      { onMoreClick: () => {} }
    );

    expect(primaryHrefs.length).toBeGreaterThan(0);
    expect(tabItems.at(-1)?.key).toBe(MORE_TAB_KEY);
    expect(tabItems.some((item) => item.key === 'tools')).toBe(false);
    expect(tabItems.some((item) => item.key === 'notifications')).toBe(false);
    expect(tabItems.some((item) => item.key === 'assistant')).toBe(false);
    expect(tabItems.filter((item) => item.href).length).toBe(primaryHrefs.length);
  });
});

describe('resolveBottomTabActiveKey', () => {
  it('prefers More, then overlay, then a primary href', () => {
    expect(resolveBottomTabActiveKey('/org/acme', ['/org/acme'], true, 'notifications')).toBe(
      MORE_TAB_KEY
    );
    expect(resolveBottomTabActiveKey('/org/acme', ['/org/acme'], false, 'notifications')).toBe(
      'notifications'
    );
    expect(resolveBottomTabActiveKey('/org/acme', ['/org/acme'], false, null)).toBe('/org/acme');
  });
});

describe('legacy keys', () => {
  it('keeps deprecated overlay key symbols', () => {
    expect(ASSISTANT_TAB_KEY).toBe('assistant');
    expect(NOTIFICATIONS_TAB_KEY).toBe('notifications');
  });
});
