/**
 * Module-level Telegram CTA labels shown in the template preview.
 * Keep in sync with edge send paths (`telegramInlineKeyboard` + channel send helpers).
 */

import type { TelegramPreviewSampleSet } from '@/features/dashboard/bookings/lib/telegramPreviewSamples';

export type TelegramModuleActionButton = {
  label: string;
};

const MODULE_ACTIONS: Record<TelegramPreviewSampleSet, TelegramModuleActionButton[]> = {
  admin: [{ label: 'Open booking' }],
  chat: [{ label: 'Reply in Inbox' }],
  parking: [{ label: 'Open booking' }],
  staff: [],
  marketing: [],
  finance: [],
  maintenance: [],
};

export function telegramModuleActionButtons(
  sampleSet: TelegramPreviewSampleSet | undefined
): TelegramModuleActionButton[] {
  if (!sampleSet) return [];
  return MODULE_ACTIONS[sampleSet] ?? [];
}
