import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

import { callEdgeFunction } from '@/features/dashboard/org/lib/edgeClient';

export const MANUAL_PAYMENT_ACCOUNT_TYPES = ['gcash', 'maya', 'bank'] as const;
export type ManualPaymentAccountType = (typeof MANUAL_PAYMENT_ACCOUNT_TYPES)[number];

export type ManualPaymentAccount = {
  id: string;
  type: ManualPaymentAccountType;
  label: string;
  accountName: string;
  accountNumber: string;
  qrPath: string | null;
  qrUrl?: string | null;
};

export type PlatformPaymentSettings = {
  paymongoEnabled: boolean;
  /** PAYMONGO_SECRET_KEY is set on the server, so the switch can be turned on. */
  paymongoConfigured: boolean;
  manualPaymentAccounts: ManualPaymentAccount[];
  manualPaymentInstructions: string;
  enabledPaymentMethods: string[];
  enabledBanks: string[];
  renewalLinkLeadDays: number;
  gracePeriodDays: number;
  suspensionCancelDays: number;
  pendingCheckoutTtlHours: number;
  updatedAt?: string;
};

const PAYMENT_SETTINGS_KEY = ['super-admin', 'platform-payment-settings'] as const;

export function usePlatformPaymentSettings() {
  return useQuery({
    queryKey: PAYMENT_SETTINGS_KEY,
    queryFn: () =>
      callEdgeFunction<{ settings: PlatformPaymentSettings }>('platform-payment-settings').then(
        (data) => data.settings
      ),
  });
}

export type PlatformPaymentSettingsInput = Partial<
  Omit<PlatformPaymentSettings, 'manualPaymentAccounts' | 'paymongoConfigured' | 'updatedAt'>
> & {
  manualPaymentAccounts?: Omit<ManualPaymentAccount, 'qrUrl'>[];
};

export function useUpdatePlatformPaymentSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PlatformPaymentSettingsInput) =>
      callEdgeFunction<{ settings: PlatformPaymentSettings }>('platform-payment-settings', {
        method: 'PUT',
        body: JSON.stringify(input),
      }).then((data) => data.settings),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: PAYMENT_SETTINGS_KEY });
      toast.success('Payment settings saved');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Could not save settings');
    },
  });
}

export function useUploadManualPaymentQr() {
  return useMutation({
    mutationFn: ({ accountId, file }: { accountId: string; file: File }) => {
      const body = new FormData();
      body.append('action', 'upload_qr');
      body.append('accountId', accountId);
      body.append('file', file);
      return callEdgeFunction<{ qrPath: string; qrUrl: string | null }>(
        'platform-payment-settings',
        { method: 'POST', body }
      );
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Could not upload the QR image');
    },
  });
}

export function useRunPlatformBillingCron() {
  return useMutation({
    mutationFn: () =>
      callEdgeFunction<{ result: Record<string, number> }>('org-subscriptions-admin', {
        method: 'PATCH',
        body: JSON.stringify({ action: 'run_billing_cron' }),
      }).then((data) => data.result),
    onSuccess: (result) => {
      const part = (count: number | undefined, label: string) =>
        count ? `${count} ${label}` : null;
      const summary = [
        part(result.renewalLinks, 'renewal links'),
        part(result.reminders, 'reminders'),
        part(result.scheduledApplied, 'plan changes applied'),
        part(result.renewedFromCredit, 'renewed from credit'),
        part(result.pastDue, 'past due'),
        part(result.suspended, 'suspended'),
        part(result.canceled, 'ended'),
        part(result.paymentsRecovered, 'payments recovered'),
        part(result.errors, 'errors'),
      ].filter(Boolean);
      toast.success(
        summary.length > 0 ? `Billing run: ${summary.join(', ')}` : 'Billing run: nothing was due'
      );
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Cron failed');
    },
  });
}
