import { describe, expect, it } from 'vitest';

import {
  notificationIconFor,
  notificationInboxPlatform,
  formatNotificationInboxPlatformLabel,
  formatNotificationGuestName,
  formatNotificationDisplayTitle,
  formatNotificationStayLabel,
  formatNotificationStayContextLine,
  formatNotificationChatReceivedAt,
  LEGACY_INBOX_NOTIFICATION_TITLE,
} from '@/features/dashboard/notifications/lib/notificationsDisplay';

describe('notificationIconFor', () => {
  it('notificationIconFor is exported', () => {
    expect(typeof notificationIconFor).toBe('function');
  });
});

describe('notificationInboxPlatform', () => {
  it('notificationInboxPlatform is exported', () => {
    expect(typeof notificationInboxPlatform).toBe('function');
  });
});

describe('formatNotificationInboxPlatformLabel', () => {
  it('formatNotificationInboxPlatformLabel is exported', () => {
    expect(typeof formatNotificationInboxPlatformLabel).toBe('function');
  });
});

describe('formatNotificationGuestName', () => {
  it('formatNotificationGuestName is exported', () => {
    expect(typeof formatNotificationGuestName).toBe('function');
  });
});

describe('formatNotificationDisplayTitle', () => {
  it('formatNotificationDisplayTitle is exported', () => {
    expect(typeof formatNotificationDisplayTitle).toBe('function');
  });
});

describe('formatNotificationStayLabel', () => {
  it('formatNotificationStayLabel is exported', () => {
    expect(typeof formatNotificationStayLabel).toBe('function');
  });
});

describe('formatNotificationStayContextLine', () => {
  it('labels inquiry dates separately from booked stays', () => {
    expect(
      formatNotificationStayContextLine({
        inquiry_check_in: '2026-12-12',
        inquiry_check_out: '2026-12-15',
      })
    ).toMatch(/^Inquiry · /);
    expect(
      formatNotificationStayContextLine({
        check_in_date: '2026-12-12',
        check_out_date: '2026-12-15',
      })
    ).toMatch(/^Stay · /);
    expect(formatNotificationStayContextLine({})).toBeNull();
  });
});

describe('formatNotificationChatReceivedAt', () => {
  it('returns a Manila date-time for inbox messages only', () => {
    const iso = '2026-11-24T07:45:00.000Z';
    expect(formatNotificationChatReceivedAt('inbox_new_message', iso)).toMatch(/Nov 24/);
    expect(formatNotificationChatReceivedAt('inbox_new_message', iso)).toMatch(/PM|AM/);
    expect(formatNotificationChatReceivedAt('booking_pending_review', iso)).toBeNull();
    expect(formatNotificationChatReceivedAt('inbox_new_message', null)).toBeNull();
  });
});

describe('LEGACY_INBOX_NOTIFICATION_TITLE', () => {
  it('is defined', () => {
    expect(LEGACY_INBOX_NOTIFICATION_TITLE).toBeDefined();
  });
});
