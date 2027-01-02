import { describe, expect, it } from 'vitest';

import {
  rebaseTelegramDraft,
  telegramCronSyncFailed,
} from '@/features/dashboard/bookings/lib/telegramSettingsDraft';

describe('rebaseTelegramDraft', () => {
  it('takes refreshed values for untouched fields and keeps locally edited ones', () => {
    const baseline = {
      enabled: true,
      defaultReminderTemplate: 'Old',
      dailyCheckTimeManila: { hour: 8, minute: 0 },
    };
    const draft = {
      enabled: true,
      defaultReminderTemplate: 'Edited',
      dailyCheckTimeManila: { hour: 8, minute: 0 },
    };
    const refreshed = {
      enabled: false,
      defaultReminderTemplate: 'Old',
      dailyCheckTimeManila: { hour: 9, minute: 0 },
    };

    expect(rebaseTelegramDraft(draft, baseline, refreshed)).toEqual({
      enabled: false,
      defaultReminderTemplate: 'Edited',
      dailyCheckTimeManila: { hour: 9, minute: 0 },
    });
  });

  it('keeps nested-object edits and adds new server fields', () => {
    const baseline = { slot: { hour: 8, minute: 0 } };
    const draft = { slot: { hour: 10, minute: 30 } };
    const refreshed = { slot: { hour: 8, minute: 0 }, extra: 'new' };

    expect(rebaseTelegramDraft(draft, baseline, refreshed)).toEqual({
      slot: { hour: 10, minute: 30 },
      extra: 'new',
    });
  });

  it('returns refreshed values when the draft matches the baseline', () => {
    const baseline = { enabled: true, template: 'A' };
    const refreshed = { enabled: false, template: 'B' };
    expect(rebaseTelegramDraft({ ...baseline }, baseline, refreshed)).toEqual(refreshed);
  });
});

describe('telegramCronSyncFailed', () => {
  it('flags an explicit failed sync and ignores absent or successful sync results', () => {
    expect(telegramCronSyncFailed({ cronSync: { ok: false } })).toBe(true);
    expect(telegramCronSyncFailed({ cronSync: {} })).toBe(true);
    expect(telegramCronSyncFailed({ cronSync: { ok: true } })).toBe(false);
    expect(telegramCronSyncFailed({})).toBe(false);
    expect(telegramCronSyncFailed(null)).toBe(false);
  });
});
