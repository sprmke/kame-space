import { useState } from 'react';

import { Landmark, Pencil, Plus, QrCode, Trash2 } from 'lucide-react';

import {
  SuperAdminSettingsCard,
  SuperAdminSettingsRow,
} from '@/features/dashboard/super-admin/components/shared/SuperAdminSettingsCard';
import { ManualPaymentAccountDialog } from '@/features/dashboard/super-admin/components/super-admin-pricing/ManualPaymentAccountDialog';
import {
  type ManualPaymentAccount,
  type PlatformPaymentSettings,
  useUpdatePlatformPaymentSettings,
} from '@/features/dashboard/super-admin/hooks/usePlatformPaymentSettings';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { MANUAL_ACCOUNT_TYPE_LABELS } from '@/lib/payments/manualPayment';

const MAX_ACCOUNTS = 6;
const MAX_INSTRUCTIONS = 600;

function sameAccounts(a: ManualPaymentAccount[], b: ManualPaymentAccount[]): boolean {
  const key = (list: ManualPaymentAccount[]) =>
    JSON.stringify(
      list.map(({ id, type, label, accountName, accountNumber, qrPath }) => [
        id,
        type,
        label,
        accountName,
        accountNumber,
        qrPath,
      ])
    );
  return key(a) === key(b);
}

export function ManualPaymentAccountsCard({ settings }: { settings: PlatformPaymentSettings }) {
  const save = useUpdatePlatformPaymentSettings();
  const [accounts, setAccounts] = useState<ManualPaymentAccount[]>(settings.manualPaymentAccounts);
  const [instructions, setInstructions] = useState(settings.manualPaymentInstructions);
  const [editing, setEditing] = useState<ManualPaymentAccount | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [brokenQr, setBrokenQr] = useState<ReadonlySet<string>>(new Set());
  const [syncedSettings, setSyncedSettings] = useState(settings);

  const differsFrom = (base: PlatformPaymentSettings) =>
    !sameAccounts(accounts, base.manualPaymentAccounts) ||
    instructions.trim() !== base.manualPaymentInstructions.trim();
  const isDirty = differsFrom(settings);

  const applySaved = (saved: PlatformPaymentSettings) => {
    setAccounts(saved.manualPaymentAccounts);
    setInstructions(saved.manualPaymentInstructions);
  };

  if (settings !== syncedSettings) {
    setSyncedSettings(settings);
    if (!differsFrom(syncedSettings)) applySaved(settings);
  }

  const persist = async (): Promise<boolean> => {
    try {
      const saved = await save.mutateAsync({
        manualPaymentAccounts: accounts.map(({ qrUrl: _qrUrl, ...account }) => account),
        manualPaymentInstructions: instructions.trim(),
      });
      applySaved(saved);
      return true;
    } catch {
      return false;
    }
  };

  useUnsavedChangesGuard({
    isDirty,
    onSave: persist,
    onDiscard: () => applySaved(settings),
  });

  const openDialog = (account: ManualPaymentAccount | null) => {
    setEditing(account);
    setDialogOpen(true);
  };

  const upsert = (account: ManualPaymentAccount) => {
    setAccounts((current) =>
      current.some((row) => row.id === account.id)
        ? current.map((row) => (row.id === account.id ? account : row))
        : [...current, account]
    );
  };

  return (
    <SuperAdminSettingsCard
      title="Bank transfer accounts"
      description="Where payers send money while online payments are off."
      icon={<Landmark className="text-muted-foreground size-4" aria-hidden />}
      onSubmit={() => void persist()}
      footer={
        <Button type="submit" className="min-h-[44px]" disabled={save.isPending || !isDirty}>
          {save.isPending ? 'Saving…' : 'Save'}
        </Button>
      }
    >
      {accounts.length === 0 ? (
        <p className="border-warning/40 bg-warning/10 rounded-xl border p-3 text-sm">
          Add at least one account. Until you do, payers stay on PayMongo.
        </p>
      ) : (
        <ul className="divide-border/60 -my-1 divide-y">
          {accounts.map((account) => (
            <li key={account.id} className="flex min-h-[56px] items-center gap-3 py-2">
              <div className="bg-muted text-muted-foreground flex size-10 shrink-0 items-center justify-center rounded-lg">
                {account.qrUrl && !brokenQr.has(account.qrUrl) ? (
                  <img
                    src={account.qrUrl}
                    alt=""
                    onError={() => {
                      const url = account.qrUrl;
                      if (url) setBrokenQr((urls) => new Set(urls).add(url));
                    }}
                    className="size-10 rounded-lg object-contain"
                  />
                ) : account.qrPath ? (
                  <QrCode className="size-4" aria-hidden />
                ) : (
                  <Landmark className="size-4" aria-hidden />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {account.label}
                  {account.type === 'bank' ||
                  account.label === MANUAL_ACCOUNT_TYPE_LABELS[account.type] ? null : (
                    <span className="text-muted-foreground font-normal">
                      {' '}
                      · {MANUAL_ACCOUNT_TYPE_LABELS[account.type]}
                    </span>
                  )}
                </p>
                <p className="text-muted-foreground truncate text-xs">
                  {account.accountName} · {account.accountNumber}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 shrink-0"
                aria-label={`Edit ${account.label}`}
                onClick={() => openDialog(account)}
              >
                <Pencil className="size-4" aria-hidden />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-11 shrink-0"
                aria-label={`Remove ${account.label}`}
                onClick={() =>
                  setAccounts((current) => current.filter((row) => row.id !== account.id))
                }
              >
                <Trash2 className="size-4" aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {accounts.length < MAX_ACCOUNTS ? (
        <Button
          type="button"
          variant="outline"
          className="min-h-[44px]"
          onClick={() => openDialog(null)}
        >
          <Plus className="size-4" aria-hidden />
          Add account
        </Button>
      ) : null}

      <SuperAdminSettingsRow
        stacked
        label="Instructions for payers"
        htmlFor="manual-payment-instructions"
        description="Optional. Shown under the accounts."
      >
        <Textarea
          id="manual-payment-instructions"
          rows={3}
          maxLength={MAX_INSTRUCTIONS}
          value={instructions}
          onChange={(event) => setInstructions(event.target.value)}
        />
      </SuperAdminSettingsRow>

      <ManualPaymentAccountDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        account={editing}
        onSave={upsert}
      />
    </SuperAdminSettingsCard>
  );
}
