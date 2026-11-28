/**
 * Factory defaults for Telegram notification settings UI reset actions.
 * Keep in sync with `supabase/functions/_shared/propertySettingsSeed.ts` and
 * module-specific `*_DEFAULT_*_TEMPLATE` constants on the server.
 */

import { FINANCE_DEFAULT_REMINDER_TEMPLATE } from '@/features/dashboard/finance/lib/financeReminderTemplate';
import { MAINTENANCE_DEFAULT_REMINDER_TEMPLATE } from '@/features/dashboard/maintenance/lib/maintenanceReminderTemplate';

export type ManilaTimeSlot = { hour: number; minute: number };

export const DEFAULT_STAFF_DAILY_SUMMARY_TIME: ManilaTimeSlot = {
  hour: 8,
  minute: 0,
};

export const DEFAULT_FINANCE_DAILY_CHECK_TIME: ManilaTimeSlot = {
  hour: 9,
  minute: 0,
};

export const DEFAULT_MAINTENANCE_DAILY_CHECK_TIME: ManilaTimeSlot = {
  hour: 9,
  minute: 0,
};

export const DEFAULT_MARKETING_REMINDER_SLOTS: ManilaTimeSlot[] = [
  { hour: 10, minute: 0 },
  { hour: 15, minute: 0 },
  { hour: 21, minute: 0 },
];

export const DEFAULT_MARKETING_URGENCY_DAYS = 5;
export const DEFAULT_MARKETING_NEW_BOOKING_DATES_LIMIT = 8;

export const STAFF_TEMPLATE_DEFAULTS = {
  dailySummaryTemplate:
    "📋 Today's stay\n\n" +
    '{{check_in_date}} - {{check_out_date}}\n' +
    '{{check_in_time}} - {{check_out_time}}\n' +
    '{{nights}} nights · {{pax}} guests\n\n' +
    '{{primary_guest_name}} · {{guest_phone}}\n\n' +
    'Decor: {{decor_status}}\n' +
    'Pets: {{pet_status}}\n' +
    'Requests: {{special_requests}}\n\n' +
    'Next stays\n{{next_bookings}}',
  dailySummaryNoBookingsTemplate:
    '📋 No stays today\n\n' +
    'Deep clean checklist:\n' +
    '• Air filters and fans\n' +
    '• Soft surfaces and floors\n' +
    '• Bathroom fixtures\n' +
    '• Balcony and outdoor areas\n' +
    '• High surfaces and cobwebs\n\n' +
    'Next stays\n{{next_bookings}}',
  sameDayCheckinTemplate:
    '🚨 Same-day check-in\n\n' +
    '{{primary_guest_name}} · {{guest_phone}}\n' +
    '{{check_in_date}} at {{check_in_time}}\n' +
    '{{nights}} nights · {{pax}} guests\n\n' +
    'Decor: {{decor_status}}\n' +
    'Pets: {{pet_status}}\n' +
    'Requests: {{special_requests}}',
} as const;

export const MARKETING_TEMPLATE_DEFAULTS = {
  dailyDefaultTemplate: 'Open dates this month: {{month_name}} {{dates_list}}. Message to book.',
  dailyUrgencyTemplate:
    'Open {{urgency_text}} {{month_name}} {{dates_list}}. Last-minute rate available.',
  newBookingTemplate: 'Next open dates: {{month_name}} {{dates_list}}. Message to book.',
  cancellationTemplate:
    'Open again {{cancellation_dates}} (guest cancelled). Message to book.',
} as const;

export const ADMIN_TEMPLATE_DEFAULTS = {
  newBookingTemplate:
    '🆕 New booking\n\n' +
    '{{primary_guest_name}} · {{guest_phone}}\n' +
    '{{check_in_date}} - {{check_out_date}}\n' +
    '{{nights}} nights · {{pax}} guests\n' +
    'Source: {{booking_source}}',
  pendingDocsTemplate:
    '⚠️ Docs due today\n\n' +
    '{{primary_guest_name}}\n' +
    'Check-in {{check_in_date}} at {{check_in_time}}\n' +
    'Still needed: {{pending_docs_list}}',
  balanceReceiptTemplate:
    '💳 Balance receipt needed\n\n' +
    '{{primary_guest_name}}\n' +
    'Due: {{total_guest_balance}}',
  balanceReceiptUploadedTemplate:
    '💳 Balance receipt uploaded\n\n' +
    '{{primary_guest_name}}\n' +
    'Due: {{total_guest_balance}}\n' +
    'AI: {{balance_receipt_ai_verdict}}\n' +
    '{{balance_receipt_ai_summary}}',
  sdFormSubmittedTemplate:
    '📝 SD refund form in\n\n' +
    '{{primary_guest_name}}\n' +
    'Method: {{sd_refund_method}}\n' +
    'Check-out: {{check_out_date}}\n' +
    '{{sd_refund_details}}',
  sdRefundPendingTemplate:
    '💰 SD refund pending\n\n' +
    '{{primary_guest_name}}\n' +
    'Method: {{sd_refund_method}}\n' +
    '{{sd_refund_details}}',
} as const;

export const FINANCE_TEMPLATE_DEFAULTS = {
  defaultReminderTemplate: FINANCE_DEFAULT_REMINDER_TEMPLATE,
} as const;

export const MAINTENANCE_TEMPLATE_DEFAULTS = {
  defaultReminderTemplate: MAINTENANCE_DEFAULT_REMINDER_TEMPLATE,
} as const;

export const CHAT_TEMPLATE_DEFAULTS = {
  newMessageTemplate:
    '💬 New guest message\n\n' +
    '{{property_name}} · {{chat_source}}\n' +
    '{{guest_name}}\n' +
    '{{chat_content}}{{attachment_line}}',
} as const;

export const PARKING_TEMPLATE_DEFAULTS = {
  reservationRequestTemplate:
    '🅿️ Parking request\n\n' +
    '{{slot_label}} · {{residence_name}}\n' +
    '{{guest_name}}\n' +
    'Check-in {{check_in_date}}',
  checkInReminderTemplate:
    '🅿️ Check-in tomorrow\n\n' +
    '{{slot_label}}\n' +
    '{{guest_name}} · {{check_in_date}}',
  paymentReceivedTemplate:
    '✅ Parking paid\n\n' + '{{slot_label}}\n' + '{{guest_name}} · {{amount}}',
  requestCancelledTemplate:
    '🚫 Parking cancelled\n\n' +
    '{{slot_label}}\n' +
    '{{guest_name}} · {{check_in_date}}',
  paymentExpiredTemplate:
    '⏳ Payment window ended\n\n' +
    '{{slot_label}} · {{check_in_date}}\n' +
    'Request is searching again.',
  endorsementFailedTemplate:
    '⚠️ Endorsement failed\n\n' +
    '{{slot_label}} · {{residence_name}}\n' +
    'Add the PMO email and resend.',
} as const;
