/**
 * Seed per-property settings rows on create-property (idempotent).
 * Defaults mirror shipped migration INSERT/UPDATE values (id=1 legacy row).
 */

import { createServiceClient } from './orgAuth.ts';
import { DEFAULT_MANILA_REMINDER_SLOTS } from './telegramMarketingCronSync.ts';

const DEFAULT_PRICING_HOLIDAY_RULES = [
  {
    id: 'new-year',
    name: "New Year's Day",
    startDate: '2026-01-01',
    endDate: '2026-01-01',
    percentage: 50,
  },
  {
    id: 'chinese-new-year',
    name: 'Chinese New Year',
    startDate: '2026-02-17',
    endDate: '2026-02-17',
    percentage: 30,
  },
  {
    id: 'holy-week',
    name: 'Holy Week',
    startDate: '2026-04-02',
    endDate: '2026-04-05',
    percentage: 40,
  },
  {
    id: 'labor-day',
    name: 'Labor Day',
    startDate: '2026-05-01',
    endDate: '2026-05-01',
    percentage: 20,
  },
  {
    id: 'independence',
    name: 'Independence Day',
    startDate: '2026-06-12',
    endDate: '2026-06-12',
    percentage: 30,
  },
  {
    id: 'peak-july',
    name: 'Peak season',
    startDate: '2026-07-04',
    endDate: '2026-07-04',
    percentage: 25,
  },
  {
    id: 'all-saints',
    name: "All Saints' Day",
    startDate: '2026-11-01',
    endDate: '2026-11-02',
    percentage: 30,
  },
  {
    id: 'christmas',
    name: 'Christmas Season',
    startDate: '2026-12-24',
    endDate: '2026-12-26',
    percentage: 50,
  },
  {
    id: 'new-year-eve',
    name: "New Year's Eve",
    startDate: '2026-12-31',
    endDate: '2026-12-31',
    percentage: 50,
  },
];

const STAFF_DAILY_TEMPLATE =
  "📋 Today's stay\n\n{{check_in_date}} - {{check_out_date}}\n{{check_in_time}} - {{check_out_time}}\n{{nights}} nights · {{pax}} guests\n\n{{primary_guest_name}} · {{guest_phone}}\n\nDecor: {{decor_status}}\nPets: {{pet_status}}\nRequests: {{special_requests}}\n\nNext stays\n{{next_bookings}}";

const STAFF_NO_BOOKINGS_TEMPLATE =
  '📋 No stays today\n\nDeep clean checklist:\n• Air filters and fans\n• Soft surfaces and floors\n• Bathroom fixtures\n• Balcony and outdoor areas\n• High surfaces and cobwebs\n\nNext stays\n{{next_bookings}}';

const STAFF_SAME_DAY_CHECKIN_TEMPLATE =
  '🚨 Same-day check-in\n\n{{primary_guest_name}} · {{guest_phone}}\n{{check_in_date}} at {{check_in_time}}\n{{nights}} nights · {{pax}} guests\n\nDecor: {{decor_status}}\nPets: {{pet_status}}\nRequests: {{special_requests}}';

const ADMIN_NEW_BOOKING_TEMPLATE =
  '🆕 New booking\n\n{{primary_guest_name}} · {{guest_phone}}\n{{check_in_date}} - {{check_out_date}}\n{{nights}} nights · {{pax}} guests\nSource: {{booking_source}}';

const ADMIN_PENDING_DOCS_TEMPLATE =
  '⚠️ Docs due today\n\n{{primary_guest_name}}\nCheck-in {{check_in_date}} at {{check_in_time}}\nStill needed: {{pending_docs_list}}';

const ADMIN_BALANCE_RECEIPT_TEMPLATE =
  '💳 Balance receipt needed\n\n{{primary_guest_name}}\nDue: {{total_guest_balance}}';

const ADMIN_BALANCE_RECEIPT_UPLOADED_TEMPLATE =
  '💳 Balance receipt uploaded\n\n{{primary_guest_name}}\nDue: {{total_guest_balance}}\nAI: {{balance_receipt_ai_verdict}}\n{{balance_receipt_ai_summary}}';

const ADMIN_SD_FORM_SUBMITTED_TEMPLATE =
  '📝 SD refund form in\n\n{{primary_guest_name}}\nMethod: {{sd_refund_method}}\nCheck-out: {{check_out_date}}\n{{sd_refund_details}}';

const ADMIN_SD_REFUND_PENDING_TEMPLATE =
  '💰 SD refund pending\n\n{{primary_guest_name}}\nMethod: {{sd_refund_method}}\n{{sd_refund_details}}';

const FINANCE_DEFAULT_REMINDER_TEMPLATE =
  '💰 Payment due\n\n{{label}}\n{{amount}} · {{category}}\nDue {{due_date}} ({{days_until_due}} days left)\n{{notes}}';

const MAINTENANCE_DEFAULT_REMINDER_TEMPLATE =
  '🔧 Maintenance due\n\n{{label}}\n{{category}}\nDue {{due_date}} ({{days_until_due}} days left)\n{{notes}}';

const CHAT_DEFAULT_NEW_MESSAGE_TEMPLATE =
  '💬 New guest message\n\n{{property_name}} · {{chat_source}}\n{{guest_name}}\n{{chat_content}}{{attachment_line}}';

async function upsertIfMissing(
  table: string,
  propertyId: string,
  values: Record<string, unknown>
): Promise<void> {
  const supabase = createServiceClient();
  const { data: existing } = await supabase
    .from(table)
    .select('id')
    .eq('property_id', propertyId)
    .maybeSingle();

  if (existing) return;

  const payload = { property_id: propertyId, ...values };
  let { error } = await supabase.from(table).insert(payload);

  if (error?.code === '23505') {
    const { data: maxRow } = await supabase
      .from(table)
      .select('id')
      .order('id', { ascending: false })
      .limit(1)
      .maybeSingle();
    const nextId = (Number(maxRow?.id) || 0) + 1;
    const retry = await supabase.from(table).insert({ id: nextId, ...payload });
    error = retry.error;
  }

  if (error) {
    console.error(`[propertySettingsSeed] ${table} insert:`, error.message);
    throw new Error(`Failed to seed ${table} for property ${propertyId}`);
  }
}

export async function ensureTelegramMarketingSettingsRow(propertyId: string): Promise<void> {
  await upsertIfMissing('telegram_marketing_settings', propertyId, {
    enabled: false,
    notify_on_new_booking: true,
    notify_on_cancellation: true,
    notify_on_daily_default: true,
    notify_on_daily_urgency: true,
    urgency_days_threshold: 5,
    new_booking_dates_limit: 8,
    daily_reminder_times_manila: DEFAULT_MANILA_REMINDER_SLOTS,
    daily_default_template:
      'Open dates this month: {{month_name}} {{dates_list}}. Message to book.',
    daily_urgency_template:
      'Open {{urgency_text}} {{month_name}} {{dates_list}}. Last-minute rate available.',
    new_booking_template: 'Next open dates: {{month_name}} {{dates_list}}. Message to book.',
    cancellation_template:
      'Open again {{cancellation_dates}} (guest cancelled). Message to book.',
  });
}

/** Idempotent: creates default settings rows for a new property. */
export async function seedPropertySettings(
  propertyId: string,
  options?: { residenceName?: string | null }
): Promise<void> {
  const pid = propertyId.trim();
  if (!pid) throw new Error('propertyId required');

  const appSettingsSeed: Record<string, unknown> = {
    pricing_holiday_rules: DEFAULT_PRICING_HOLIDAY_RULES,
    vouchers_enabled: false,
  };

  await upsertIfMissing('app_settings', pid, appSettingsSeed);

  await ensureTelegramMarketingSettingsRow(pid);

  await upsertIfMissing('telegram_staff_settings', pid, {
    enabled: false,
    notify_on_same_day_checkin: true,
    notify_on_daily_summary: true,
    notify_on_daily_summary_no_bookings: true,
    daily_summary_template: STAFF_DAILY_TEMPLATE,
    daily_summary_no_bookings_template: STAFF_NO_BOOKINGS_TEMPLATE,
    same_day_checkin_template: STAFF_SAME_DAY_CHECKIN_TEMPLATE,
    daily_summary_time_manila: { hour: 8, minute: 0 },
  });

  await upsertIfMissing('telegram_admin_settings', pid, {
    enabled: false,
    new_booking_template: ADMIN_NEW_BOOKING_TEMPLATE,
    pending_docs_template: ADMIN_PENDING_DOCS_TEMPLATE,
    balance_receipt_template: ADMIN_BALANCE_RECEIPT_TEMPLATE,
    balance_receipt_uploaded_template: ADMIN_BALANCE_RECEIPT_UPLOADED_TEMPLATE,
    sd_form_submitted_template: ADMIN_SD_FORM_SUBMITTED_TEMPLATE,
    sd_refund_pending_template: ADMIN_SD_REFUND_PENDING_TEMPLATE,
  });

  await upsertIfMissing('telegram_finance_settings', pid, {
    enabled: false,
    default_reminder_template: FINANCE_DEFAULT_REMINDER_TEMPLATE,
    daily_check_time_manila: { hour: 9, minute: 0 },
  });

  await upsertIfMissing('telegram_maintenance_settings', pid, {
    enabled: false,
    default_reminder_template: MAINTENANCE_DEFAULT_REMINDER_TEMPLATE,
    daily_check_time_manila: { hour: 9, minute: 0 },
  });

  await upsertIfMissing('telegram_chat_settings', pid, {
    enabled: false,
    notify_on_new_message: true,
    new_message_template: CHAT_DEFAULT_NEW_MESSAGE_TEMPLATE,
  });
}

/** Ensure all settings exist (create-property + app-settings GET). */
export async function ensurePropertySettings(propertyId: string): Promise<void> {
  await seedPropertySettings(propertyId);
}
