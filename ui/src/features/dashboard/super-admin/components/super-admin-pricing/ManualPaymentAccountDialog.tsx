import { useEffect, useRef, useState } from 'react';

import { ImagePlus, X } from 'lucide-react';

import {
  type ManualPaymentAccount,
  useUploadManualPaymentQr,
} from '@/features/dashboard/super-admin/hooks/usePlatformPaymentSettings';

import { AdminDialogShell } from '@/components/AdminDialogShell';
import { UnsavedChangesDialog } from '@/components/forms/UnsavedChangesDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SegmentedControl } from '@/components/ui/sliding-tabs';
import { useGuardedClose } from '@/hooks/useGuardedClose';
import {
  MANUAL_ACCOUNT_TYPE_LABELS,
  MANUAL_PAYMENT_ACCOUNT_TYPES,
  type ManualPaymentAccountType,
} from '@/lib/payments/manualPayment';

const ACCOUNT_NUMBER_RE = /^[0-9A-Za-z -]{4,40}$/;
const collapseSpaces = (value: string) => value.replace(/\s+/g, ' ').trim();
const QR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

type Draft = Omit<ManualPaymentAccount, 'id'>;

const EMPTY_DRAFT: Draft = {
  type: 'gcash',
  label: 'GCash',
  accountName: '',
  accountNumber: '',
  qrPath: null,
  qrUrl: null,
};

function newAccountId(): string {
  return `acct-${crypto.randomUUID().slice(0, 8)}`;
}

type DraftField = 'label' | 'accountName' | 'accountNumber';

function draftError(draft: Draft): { field: DraftField; message: string } | null {
  if (!draft.label.trim()) return { field: 'label', message: 'Add the bank or wallet name' };
  if (!draft.accountName.trim()) return { field: 'accountName', message: 'Add the account name' };
  if (!ACCOUNT_NUMBER_RE.test(draft.accountNumber.trim())) {
    return {
      field: 'accountNumber',
      message: 'Use 4 to 40 letters, digits, spaces or hyphens',
    };
  }
  return null;
}

const ERROR_ID = 'manual-account-error';

export function ManualPaymentAccountDialog({
  open,
  onOpenChange,
  account,
  onSave,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The account being edited, or null to add one. */
  account: ManualPaymentAccount | null;
  onSave: (account: ManualPaymentAccount) => void;
}) {
  const upload = useUploadManualPaymentQr();
  const fileInput = useRef<HTMLInputElement>(null);
  const [accountId, setAccountId] = useState(() => account?.id ?? newAccountId());
  const [draft, setDraft] = useState<Draft>(account ?? EMPTY_DRAFT);
  const [showError, setShowError] = useState(false);

  useEffect(() => {
    if (!open) return;
    setAccountId(account?.id ?? newAccountId());
    setDraft(account ?? EMPTY_DRAFT);
    setShowError(false);
  }, [open, account]);

  const initial = account ?? EMPTY_DRAFT;
  const isDirty =
    draft.type !== initial.type ||
    draft.label !== initial.label ||
    draft.accountName !== initial.accountName ||
    draft.accountNumber !== initial.accountNumber ||
    draft.qrPath !== initial.qrPath;
  const error = draftError(draft);
  const invalid = (field: DraftField) =>
    showError && error?.field === field
      ? { 'aria-invalid': true, 'aria-describedby': ERROR_ID }
      : {};

  const commit = (): boolean => {
    if (upload.isPending) return false;
    if (error) {
      setShowError(true);
      return false;
    }
    onSave({
      id: accountId,
      ...draft,
      label: collapseSpaces(draft.label),
      accountName: collapseSpaces(draft.accountName),
      accountNumber: collapseSpaces(draft.accountNumber),
    });
    onOpenChange(false);
    return true;
  };

  const { onOpenChange: guardedOpenChange, dialogProps } = useGuardedClose({
    open,
    onOpenChange,
    isDirty,
    onSave: commit,
  });
  const handleOpenChange = (next: boolean) => {
    if (!next && upload.isPending) return;
    guardedOpenChange(next);
  };

  const setType = (type: ManualPaymentAccountType) => {
    setDraft((current) => ({
      ...current,
      type,
      label:
        current.label === MANUAL_ACCOUNT_TYPE_LABELS[current.type] || !current.label
          ? type === 'bank'
            ? ''
            : MANUAL_ACCOUNT_TYPE_LABELS[type]
          : current.label,
    }));
  };

  const pickQr = async (file: File | undefined) => {
    if (!file) return;
    upload.mutate(
      { accountId, file },
      {
        onSuccess: (result) =>
          setDraft((current) => ({ ...current, qrPath: result.qrPath, qrUrl: result.qrUrl })),
      }
    );
  };

  return (
    <>
      <AdminDialogShell
        open={open}
        onOpenChange={handleOpenChange}
        title={account ? 'Edit account' : 'Add account'}
        footer={
          <Button
            type="button"
            className="min-h-[44px] w-full sm:w-auto"
            disabled={upload.isPending}
            onClick={() => void commit()}
          >
            {account ? 'Done' : 'Add account'}
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <p className="text-sm font-medium">Type</p>
            <SegmentedControl
              aria-label="Account type"
              listClassName="max-lg:h-12"
              value={draft.type}
              onChange={setType}
              fullWidth
              equalSegments
              options={MANUAL_PAYMENT_ACCOUNT_TYPES.map((type) => ({
                value: type,
                label: MANUAL_ACCOUNT_TYPE_LABELS[type],
              }))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="manual-account-label">
              {draft.type === 'bank' ? 'Bank' : 'Wallet'}
            </Label>
            <Input
              id="manual-account-label"
              maxLength={40}
              placeholder={draft.type === 'bank' ? 'BPI' : undefined}
              {...invalid('label')}
              value={draft.label}
              onChange={(event) => setDraft({ ...draft, label: event.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="manual-account-name">Account name</Label>
            <Input
              id="manual-account-name"
              maxLength={80}
              autoComplete="off"
              {...invalid('accountName')}
              value={draft.accountName}
              onChange={(event) => setDraft({ ...draft, accountName: event.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="manual-account-number">
              {draft.type === 'bank' ? 'Account number' : 'Mobile number'}
            </Label>
            <Input
              id="manual-account-number"
              maxLength={40}
              inputMode={draft.type === 'bank' ? 'text' : 'numeric'}
              autoComplete="off"
              {...invalid('accountNumber')}
              value={draft.accountNumber}
              onChange={(event) => setDraft({ ...draft, accountNumber: event.target.value })}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="manual-account-qr">QR code (optional)</Label>
            <input
              ref={fileInput}
              id="manual-account-qr"
              type="file"
              accept={QR_TYPES.join(',')}
              className="sr-only"
              onChange={(event) => {
                void pickQr(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
            {draft.qrPath ? (
              <div className="flex items-center gap-3">
                {draft.qrUrl ? (
                  <img
                    src={draft.qrUrl}
                    alt="QR code"
                    className="border-border size-20 rounded-lg border object-contain"
                  />
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="min-h-[44px]"
                  onClick={() => setDraft({ ...draft, qrPath: null, qrUrl: null })}
                >
                  <X className="size-4" aria-hidden />
                  Remove
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="min-h-[44px]"
                disabled={upload.isPending}
                onClick={() => fileInput.current?.click()}
              >
                <ImagePlus className="size-4" aria-hidden />
                {upload.isPending ? 'Uploading…' : 'Upload QR'}
              </Button>
            )}
          </div>
          {showError && error ? (
            <p id={ERROR_ID} role="alert" className="text-destructive-strong text-sm">
              {error.message}
            </p>
          ) : null}
        </div>
      </AdminDialogShell>
      <UnsavedChangesDialog {...dialogProps} />
    </>
  );
}
