import { describe, expect, it } from 'vitest';

import {
  ADMIN_TEMPLATE_DEFAULTS,
  CHAT_TEMPLATE_DEFAULTS,
  MARKETING_TEMPLATE_DEFAULTS,
  PARKING_TEMPLATE_DEFAULTS,
  STAFF_TEMPLATE_DEFAULTS,
} from '@/features/dashboard/bookings/lib/telegramNotificationDefaults';

describe('telegram notification defaults', () => {
  it('operations templates omit bare booking links', () => {
    for (const template of Object.values(ADMIN_TEMPLATE_DEFAULTS)) {
      expect(template).not.toContain('{{booking_link}}');
      expect(template.length).toBeGreaterThan(20);
    }
  });

  it('chat default omits conversation link (button handles CTA)', () => {
    expect(CHAT_TEMPLATE_DEFAULTS.newMessageTemplate).not.toContain('{{conversation_link}}');
    expect(CHAT_TEMPLATE_DEFAULTS.newMessageTemplate).toContain('{{chat_content}}');
  });

  it('staff defaults drop guest balance and use nights/guests wording', () => {
    expect(STAFF_TEMPLATE_DEFAULTS.dailySummaryTemplate).not.toContain('{{total_guest_balance}}');
    expect(STAFF_TEMPLATE_DEFAULTS.dailySummaryTemplate).toContain('nights ·');
    expect(STAFF_TEMPLATE_DEFAULTS.dailySummaryNoBookingsTemplate).toContain('Deep clean checklist');
  });

  it('marketing defaults avoid hype discount copy', () => {
    for (const template of Object.values(MARKETING_TEMPLATE_DEFAULTS)) {
      expect(template.toLowerCase()).not.toContain('huge');
      expect(template.toLowerCase()).not.toContain('salamuch');
    }
  });

  it('parking defaults include guest and structured sections', () => {
    expect(PARKING_TEMPLATE_DEFAULTS.reservationRequestTemplate).toContain('{{guest_name}}');
    expect(PARKING_TEMPLATE_DEFAULTS.reservationRequestTemplate).toContain('{{residence_name}}');
    expect(PARKING_TEMPLATE_DEFAULTS.paymentReceivedTemplate).toContain('{{amount}}');
    expect(PARKING_TEMPLATE_DEFAULTS.endorsementFailedTemplate).toContain('{{residence_name}}');
  });
});
