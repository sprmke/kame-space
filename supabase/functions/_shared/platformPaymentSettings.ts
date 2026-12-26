/**
 * Platform payment settings singleton — shared by checkout + billing orchestrator
 * without creating an import cycle between those modules.
 */

import { createClient } from './supabaseJs.ts';
import { type ManualPaymentAccount, readManualPaymentAccounts } from './manualPaymentReceipt.ts';

export type PlatformPaymentSettings = {
  enabledPaymentMethods: string[];
  enabledBanks: string[];
  renewalLinkLeadDays: number;
  gracePeriodDays: number;
  /** Days a suspended subscription waits for payment before it ends and the org moves to Free. */
  suspensionCancelDays: number;
  /** Hours an unpaid checkout stays payable before it is closed. */
  pendingCheckoutTtlHours: number;
  /** Off: new parking and plan payments are manual (receipt upload, super-admin review). */
  paymongoEnabled: boolean;
  manualPaymentAccounts: ManualPaymentAccount[];
  manualPaymentInstructions: string | null;
};

function db() {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('Supabase env not configured');
  return createClient(url, key);
}

export async function getPlatformPaymentSettings(): Promise<PlatformPaymentSettings> {
  const sb = db();
  const { data, error } = await sb
    .from('platform_payment_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();
  if (error) throw new Error(error.message);

  const methods = data?.enabled_payment_methods;
  const banks = data?.enabled_banks;

  return {
    enabledPaymentMethods: Array.isArray(methods)
      ? methods.filter((m): m is string => typeof m === 'string')
      : ['qrph', 'paymaya', 'dob'],
    enabledBanks: Array.isArray(banks)
      ? banks.filter((b): b is string => typeof b === 'string')
      : [],
    renewalLinkLeadDays: Number(data?.renewal_link_lead_days ?? 5),
    gracePeriodDays: Number(data?.grace_period_days ?? 5),
    suspensionCancelDays: Number(data?.suspension_cancel_days ?? 30),
    pendingCheckoutTtlHours: Number(data?.pending_checkout_ttl_hours ?? 24),
    paymongoEnabled: data?.paymongo_enabled === true,
    manualPaymentAccounts: readManualPaymentAccounts(data?.manual_payment_accounts),
    manualPaymentInstructions:
      typeof data?.manual_payment_instructions === 'string' &&
      data.manual_payment_instructions.trim()
        ? data.manual_payment_instructions.trim()
        : null,
  };
}
