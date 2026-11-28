/** Keep in sync with `supabase/functions/_shared/telegramFinance.ts#FINANCE_DEFAULT_REMINDER_TEMPLATE`. */
export const FINANCE_DEFAULT_REMINDER_TEMPLATE =
  '💰 Payment due\n\n{{label}}\n{{amount}} · {{category}}\nDue {{due_date}} ({{days_until_due}} days left)\n{{notes}}';

export function financeMessageTemplateForForm(
  stored: string | null | undefined,
  globalDefault = FINANCE_DEFAULT_REMINDER_TEMPLATE
): string {
  const trimmed = stored?.trim();
  return trimmed || globalDefault;
}

export function financeMessageTemplateForApi(
  formValue: string | undefined,
  enabled: boolean,
  globalDefault = FINANCE_DEFAULT_REMINDER_TEMPLATE
): string | null {
  if (!enabled) return null;
  const trimmed = formValue?.trim() ?? '';
  if (!trimmed || trimmed === globalDefault) return null;
  return trimmed;
}
