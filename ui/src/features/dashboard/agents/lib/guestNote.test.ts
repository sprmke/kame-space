import { describe, expect, it } from 'vitest';

import { maintenanceGuestNote as serverNote } from '../../../../../../supabase/functions/_shared/agents/guestNote';
import { maintenanceGuestNote } from '@/features/dashboard/agents/lib/guestNote';

describe('maintenanceGuestNote', () => {
  it('names the date, or today', () => {
    expect(maintenanceGuestNote('2027-01-02', '2026-12-30')).toBe(
      "Thanks for letting us know. We've scheduled a fix for Sat, Jan 2."
    );
    expect(maintenanceGuestNote('2026-12-30', '2026-12-30')).toContain('for today (Wed, Dec 30)');
  });

  it('matches the server word for word', () => {
    for (const date of ['2026-12-30', '2026-12-31', '2027-02-28']) {
      expect(maintenanceGuestNote(date, '2026-12-30')).toBe(serverNote(date, '2026-12-30'));
    }
  });
});
