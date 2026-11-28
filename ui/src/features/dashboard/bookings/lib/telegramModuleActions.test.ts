import { describe, expect, it } from 'vitest';

import { telegramModuleActionButtons } from '@/features/dashboard/bookings/lib/telegramModuleActions';

describe('telegramModuleActionButtons', () => {
  it('returns Open booking for operations and parking', () => {
    expect(telegramModuleActionButtons('admin')).toEqual([{ label: 'Open booking' }]);
    expect(telegramModuleActionButtons('parking')).toEqual([{ label: 'Open booking' }]);
  });

  it('returns Reply in Inbox for chat', () => {
    expect(telegramModuleActionButtons('chat')).toEqual([{ label: 'Reply in Inbox' }]);
  });

  it('returns no buttons for staff marketing finance maintenance', () => {
    expect(telegramModuleActionButtons('staff')).toEqual([]);
    expect(telegramModuleActionButtons('marketing')).toEqual([]);
    expect(telegramModuleActionButtons('finance')).toEqual([]);
    expect(telegramModuleActionButtons('maintenance')).toEqual([]);
  });
});
