import type { ManualPaymentAccountType } from '@/features/dashboard/super-admin/hooks/usePlatformPaymentSettings';

export const ACCOUNT_TYPE_LABELS: Record<ManualPaymentAccountType, string> = {
  gcash: 'GCash',
  maya: 'Maya',
  bank: 'Bank',
};
