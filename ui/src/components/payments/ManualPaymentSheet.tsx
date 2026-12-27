import { useEffect, useRef, useState } from 'react';

import { Check, Copy, FileUp, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';

import { AdminDialogShell } from '@/components/AdminDialogShell';
import { UnsavedChangesDialog } from '@/components/forms/UnsavedChangesDialog';
import { PaymentMethodChooser } from '@/components/payments/PaymentMethodChooser';
import { RejectedReceiptNotice } from '@/components/payments/RejectedReceiptNotice';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useGuardedClose } from '@/hooks/useGuardedClose';
import { manilaTodayIso } from '@/lib/date/manilaPeriod';
import {
  MANUAL_ACCOUNT_TYPE_LABELS,
  type ManualCheckout,
  type ManualPaymentAccount,
  type ManualPaymentKind,
  RECEIPT_ACCEPT,
  RECEIPT_UPLOAD_FAILED,
  receiptFileError,
  submitManualPayment,
} from '@/lib/payments/manualPayment';
import { formatMoney } from '@/utils/format/currency';

function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="size-11 shrink-0"
      aria-label={copied ? `${label[0].toUpperCase()}${label.slice(1)} copied` : `Copy ${label}`}
      onClick={() => {
        void navigator.clipboard.writeText(value).then(
          () => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          },
          () => toast.error('Could not copy. Select the number instead.')
        );
      }}
    >
      {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      <span className="sr-only" aria-live="polite">
        {copied ? 'Copied' : ''}
      </span>
    </Button>
  );
}

function AccountCard({ account }: { account: ManualPaymentAccount }) {
  return (
    <li className="border-border/70 flex gap-3 rounded-xl border p-3">
      {account.qrUrl ? (
        <a href={account.qrUrl} target="_blank" rel="noreferrer" className="shrink-0">
          <img
            src={account.qrUrl}
            alt={`${account.label} QR code`}
            className="border-border size-20 rounded-lg border bg-white object-contain"
          />
        </a>
      ) : null}
      <div className="min-w-0 flex-1">
        <p className="text-muted-foreground text-xs">
          {account.type === 'bank' ? account.label : MANUAL_ACCOUNT_TYPE_LABELS[account.type]}
        </p>
        <p className="text-foreground truncate text-sm font-medium">{account.accountName}</p>
        <div className="flex items-center gap-1">
          <p className="text-foreground min-w-0 truncate font-mono text-sm tabular-nums">
            {account.accountNumber}
          </p>
          <CopyButton value={account.accountNumber.replace(/\s+/g, '')} label="account number" />
        </div>
      </div>
    </li>
  );
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: ManualPaymentKind;
  checkout: ManualCheckout | null;
  /** Called after the receipt is uploaded, to refresh the caller's status. */
  onSubmitted: () => void;
};

/**
 * Bank transfer / e-wallet payment while online payments are off: where to send the money,
 * then the reference number and receipt the reviewer needs. Bottom sheet on phones.
 */
type PaymentField = 'reference' | 'amount' | 'date' | 'file';

const FIELD_CONTROL_IDS: Record<PaymentField, string> = {
  reference: 'manual-pay-reference',
  amount: 'manual-pay-amount',
  date: 'manual-pay-date',
  file: 'manual-pay-file-button',
};

export function ManualPaymentSheet({ open, onOpenChange, kind, checkout, onSubmitted }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(manilaTodayIso());
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<PaymentField | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const initialAmount = checkout ? String(checkout.amountPhp) : '';
  const [initialPaidOn, setInitialPaidOn] = useState(paidOn);

  useEffect(() => {
    if (!open) return;
    const today = manilaTodayIso();
    setReference('');
    setPaidOn(today);
    setInitialPaidOn(today);
    setAmount(initialAmount);
    setNote('');
    setFile(null);
    setError(null);
    setInvalidField(null);
  }, [open, initialAmount]);

  const isDirty =
    reference.trim() !== '' ||
    file !== null ||
    note.trim() !== '' ||
    amount !== initialAmount ||
    paidOn !== initialPaidOn;
  const accounts = checkout?.payment.accounts ?? [];
  const rejected = checkout?.receipt?.status === 'rejected' ? checkout.receipt : null;

  const validate = ():
    | { ok: true; file: File; amount: number }
    | { ok: false; field: PaymentField; error: string } => {
    const amountValue = Number(amount);
    if (!reference.trim()) {
      return {
        ok: false,
        field: 'reference',
        error: 'Enter the reference number from your receipt.',
      };
    }
    if (!Number.isFinite(amountValue) || amountValue <= 0) {
      return { ok: false, field: 'amount', error: 'Enter the amount you sent.' };
    }
    if (!paidOn || paidOn > manilaTodayIso()) {
      return { ok: false, field: 'date', error: 'Pick the date you sent the payment.' };
    }
    if (!file) return { ok: false, field: 'file', error: 'Attach a photo or PDF of your receipt.' };
    return { ok: true, file, amount: amountValue };
  };

  const showFieldError = (field: PaymentField, message: string | null) => {
    setError(message);
    setInvalidField(message ? field : null);
    if (!message) return;
    const control = document.getElementById(FIELD_CONTROL_IDS[field]);
    control?.scrollIntoView({ block: 'center' });
    control?.focus({ preventScroll: true });
  };

  const clearFieldError = (field: PaymentField) => {
    if (invalidField !== field) return;
    setInvalidField(null);
    setError(null);
  };

  const fieldProps = (field: PaymentField) =>
    invalidField === field
      ? { 'aria-invalid': true, 'aria-describedby': `${FIELD_CONTROL_IDS[field]}-error` }
      : {};

  const fieldError = (field: PaymentField) =>
    invalidField === field && error ? (
      <p
        id={`${FIELD_CONTROL_IDS[field]}-error`}
        role="alert"
        className="text-destructive-strong text-xs"
      >
        {error}
      </p>
    ) : null;

  const submit = async (): Promise<boolean> => {
    if (!checkout || submitting) return false;
    const valid = validate();
    if (!valid.ok) {
      showFieldError(valid.field, valid.error);
      return false;
    }
    setSubmitting(true);
    setError(null);
    setInvalidField(null);
    try {
      await submitManualPayment({
        kind,
        transactionId: checkout.transactionId,
        reference: reference.trim(),
        paidOn,
        amount: valid.amount,
        note: note.trim() || undefined,
        file: valid.file,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : RECEIPT_UPLOAD_FAILED);
      return false;
    } finally {
      setSubmitting(false);
    }
    toast.success('Receipt sent. We will confirm your payment once it is checked.');
    onOpenChange(false);
    onSubmitted();
    return true;
  };

  const { onOpenChange: guardedOpenChange, dialogProps } = useGuardedClose({
    open,
    onOpenChange,
    isDirty,
    onSave: submit,
  });

  const pickFile = (next: File | undefined) => {
    if (!next) return;
    const problem = receiptFileError(next);
    showFieldError('file', problem);
    setFile(problem ? null : next);
  };

  return (
    <>
      <AdminDialogShell
        open={open}
        onOpenChange={guardedOpenChange}
        title="Pay by bank transfer"
        sizeClassName="max-w-[min(calc(100vw-1.5rem),32rem)] sm:max-w-[min(90vw,32rem)]"
        heightClassName="max-h-[min(92dvh,48rem)] max-lg:h-[min(92dvh,48rem)]"
        footer={
          <Button
            type="button"
            className="min-h-[44px] w-full"
            disabled={submitting || !checkout || accounts.length === 0}
            onClick={() => void submit()}
          >
            {submitting ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
            Send receipt
          </Button>
        }
      >
        {checkout ? (
          <div className="space-y-5">
            <PaymentMethodChooser />

            <div className="bg-muted/50 rounded-xl p-3">
              <p className="text-muted-foreground text-xs">Send exactly</p>
              <p className="text-foreground text-2xl font-semibold tabular-nums">
                {formatMoney(checkout.amountPhp)}
              </p>
            </div>

            {rejected ? <RejectedReceiptNotice reason={rejected.rejectionReason} /> : null}

            <div className="space-y-2">
              <p className="text-sm font-medium">1. Send it to one of these</p>
              {accounts.length > 0 ? (
                <ul className="space-y-2">
                  {accounts.map((account) => (
                    <AccountCard key={account.id} account={account} />
                  ))}
                </ul>
              ) : (
                <p className="text-muted-foreground text-sm">
                  Payment details are not ready yet. Try again later or contact support.
                </p>
              )}
              {checkout.payment.instructions ? (
                <p className="text-muted-foreground text-sm">{checkout.payment.instructions}</p>
              ) : null}
            </div>

            <div className="space-y-3">
              <p className="text-sm font-medium">2. Tell us about your payment</p>
              <div className="space-y-1.5">
                <Label htmlFor="manual-pay-reference">Reference number</Label>
                <Input
                  id="manual-pay-reference"
                  autoComplete="off"
                  maxLength={64}
                  value={reference}
                  {...fieldProps('reference')}
                  onChange={(event) => {
                    setReference(event.target.value);
                    clearFieldError('reference');
                  }}
                />
                {fieldError('reference')}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="manual-pay-amount">Amount sent</Label>
                  <Input
                    id="manual-pay-amount"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    value={amount}
                    {...fieldProps('amount')}
                    onChange={(event) => {
                      setAmount(event.target.value);
                      clearFieldError('amount');
                    }}
                  />
                  {fieldError('amount')}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="manual-pay-date">Date sent</Label>
                  <Input
                    id="manual-pay-date"
                    type="date"
                    max={manilaTodayIso()}
                    value={paidOn}
                    {...fieldProps('date')}
                    onChange={(event) => {
                      setPaidOn(event.target.value);
                      clearFieldError('date');
                    }}
                  />
                  {fieldError('date')}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="manual-pay-file">Receipt</Label>
                <input
                  ref={fileInput}
                  id="manual-pay-file"
                  type="file"
                  accept={RECEIPT_ACCEPT}
                  className="sr-only"
                  onChange={(event) => {
                    pickFile(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
                {file ? (
                  <div className="border-border/70 flex min-h-[44px] items-center gap-2 rounded-xl border px-3">
                    <FileUp className="text-muted-foreground size-4 shrink-0" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="size-11 shrink-0"
                      aria-label="Remove receipt"
                      onClick={() => setFile(null)}
                    >
                      <X className="size-4" aria-hidden />
                    </Button>
                  </div>
                ) : (
                  <Button
                    id={FIELD_CONTROL_IDS.file}
                    type="button"
                    variant="outline"
                    className="min-h-[44px] w-full"
                    {...fieldProps('file')}
                    onClick={() => fileInput.current?.click()}
                  >
                    <FileUp className="size-4" aria-hidden />
                    Add photo or PDF
                  </Button>
                )}
                {fieldError('file')}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="manual-pay-note">Note (optional)</Label>
                <Textarea
                  id="manual-pay-note"
                  rows={2}
                  maxLength={500}
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </div>
              {error && !invalidField ? (
                <p className="text-destructive-strong text-sm" role="alert">
                  {error}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </AdminDialogShell>
      <UnsavedChangesDialog {...dialogProps} />
    </>
  );
}
