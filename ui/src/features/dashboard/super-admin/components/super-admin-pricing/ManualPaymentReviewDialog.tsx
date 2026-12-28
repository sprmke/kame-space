import { useEffect, useRef, useState } from 'react';

import { ExternalLink, FileText, Loader2 } from 'lucide-react';

import type { EdgeCallError } from '@/features/dashboard/org/lib/edgeClient';
import {
  superAdminApprovalDialogBodyClass,
  superAdminApprovalDialogContentClass,
  superAdminApprovalDialogFooterClass,
  superAdminApprovalDialogHeaderClass,
  superAdminApprovalFooterButtonClass,
  SuperAdminApprovalInfoRow,
  superAdminApprovalSectionTitleClass,
} from '@/features/dashboard/super-admin/components/super-admin-approvals/SuperAdminApprovalDialogLayout';
import { ManualReceiptStatusBadge } from '@/features/dashboard/super-admin/components/super-admin-pricing/ManualReceiptStatusBadge';
import {
  type ManualPaymentReceipt,
  useManualPaymentReceipt,
  useReviewManualPayment,
} from '@/features/dashboard/super-admin/hooks/useManualPaymentReviews';
import {
  formatSuperAdminDate,
  formatSuperAdminDateTime,
} from '@/features/dashboard/super-admin/lib/superAdminDates';

import { UnsavedChangesDialog } from '@/components/forms/UnsavedChangesDialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ResponsiveModal,
  ResponsiveModalContent,
  ResponsiveModalFooter,
  ResponsiveModalHeader,
  ResponsiveModalTitle,
} from '@/components/ui/responsive-modal';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { useGuardedClose } from '@/hooks/useGuardedClose';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/utils/format/currency';

const REJECT_PRESETS = [
  'The amount sent is less than the amount due. We will refund what arrived. Send the full amount again.',
  'We did not receive this payment.',
  'The receipt is hard to read. Upload a clearer photo.',
  'This was sent to an account that is not ours.',
];

const OUTCOME_LABELS: Record<NonNullable<ManualPaymentReceipt['outcome']>, string> = {
  confirmed: 'Payment applied',
  needs_refund: 'Slot was released: refund the guest',
  kept_as_credit: 'Kept as account credit',
};

type Mode = 'view' | 'approve' | 'reject';

function payingFor(receipt: ManualPaymentReceipt): string {
  if (receipt.kind === 'org_subscription') return 'Plan billing';
  const booking = receipt.booking;
  const parts = [booking?.parkingLabel, booking?.guestName].filter(Boolean);
  return parts.length ? `Parking · ${parts.join(' · ')}` : 'Parking reservation';
}

export function ManualPaymentReviewDialog({
  receiptId,
  onOpenChange,
}: {
  receiptId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const open = receiptId != null;
  const {
    data: receipt,
    isLoading,
    refetch,
    isRefetching,
    isRefetchError,
  } = useManualPaymentReceipt(receiptId);
  const review = useReviewManualPayment();
  const [mode, setMode] = useState<Mode>('view');
  const [amountInput, setAmountInput] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [alreadyReviewed, setAlreadyReviewed] = useState(false);
  const [retried, setRetried] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode('view');
    setAmountInput(null);
    setNote('');
    setReason('');
    setAlreadyReviewed(false);
    setRetried(false);
  }, [open, receiptId]);

  const reviewedElsewhere = receipt != null && receipt.status !== 'submitted';
  useEffect(() => {
    if (!reviewedElsewhere) return;
    setMode('view');
    setAmountInput(null);
    setNote('');
    setReason('');
  }, [reviewedElsewhere]);

  const expectedAmount = receipt ? String(receipt.amountExpected) : '';
  const amount = amountInput ?? expectedAmount;

  const isDirty = reason.trim() !== '' || note.trim() !== '' || amount !== expectedAmount;

  const submit = async () => {
    if (!receipt) return;
    try {
      if (mode === 'approve') {
        await review.mutateAsync({
          action: 'approve',
          receiptId: receipt.id,
          amountReceived: Number(amount),
          note: note.trim() || undefined,
        });
      } else if (mode === 'reject') {
        await review.mutateAsync({
          action: 'reject',
          receiptId: receipt.id,
          reason: reason.trim(),
        });
      } else {
        return;
      }
    } catch (error) {
      if ((error as EdgeCallError).code === 'already_reviewed') {
        setAlreadyReviewed(true);
        setMode('view');
        setAmountInput(null);
        setNote('');
        setReason('');
      }
      return;
    }
    onOpenChange(false);
  };

  const { onOpenChange: guardedOpenChange, dialogProps } = useGuardedClose({
    open,
    onOpenChange,
    isDirty,
  });

  const short = receipt ? receipt.amountClaimed < receipt.amountExpected : false;
  const amountValue = Number(amount);
  const amountOk =
    receipt != null &&
    Number.isFinite(amountValue) &&
    Math.round(amountValue * 100) >= Math.round(receipt.amountExpected * 100);
  const amountUnusual = receipt != null && amountOk && amountValue > receipt.amountExpected * 1.5;
  const reasonOk = reason.replace(/\s+/g, ' ').trim().length >= 4;
  const isImage = receipt?.mimeType.startsWith('image/') ?? false;

  return (
    <>
      <ResponsiveModal open={open} onOpenChange={guardedOpenChange}>
        <ResponsiveModalContent
          className={superAdminApprovalDialogContentClass}
          sheetLayout="split"
        >
          <ResponsiveModalHeader className={superAdminApprovalDialogHeaderClass}>
            <div className="flex flex-wrap items-center gap-2">
              <ResponsiveModalTitle>Payment receipt</ResponsiveModalTitle>
              {receipt ? <ManualReceiptStatusBadge status={receipt.status} /> : null}
            </div>
          </ResponsiveModalHeader>

          <div className={superAdminApprovalDialogBodyClass}>
            {isLoading ? (
              <div className="space-y-5" role="status" aria-label="Loading">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-muted/50 rounded-xl p-3">
                    <p className="text-muted-foreground text-xs">Amount due</p>
                    <Skeleton className="mt-1 h-7 w-24" />
                  </div>
                  <div className="bg-muted/50 rounded-xl p-3">
                    <p className="text-muted-foreground text-xs">Payer says they sent</p>
                    <Skeleton className="mt-1 h-7 w-24" />
                  </div>
                </div>
                <Skeleton className="h-80 w-full rounded-xl" />
                <div className="space-y-2.5">
                  {['For', 'Organization', 'Reference', 'Paid on', 'Uploaded', 'Payer'].map(
                    (label) => (
                      <div
                        key={label}
                        className="flex min-w-0 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-3"
                      >
                        <span className="text-muted-foreground w-[7.5rem] shrink-0 text-xs font-medium">
                          {label}
                        </span>
                        <Skeleton className="h-4 w-32" />
                      </div>
                    )
                  )}
                </div>
              </div>
            ) : !receipt ? (
              <div className="space-y-3">
                <p className="text-destructive-strong text-sm">Could not load this receipt.</p>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[44px]"
                  disabled={isRefetching}
                  onClick={() => void refetch()}
                >
                  Try again
                </Button>
              </div>
            ) : (
              <div className="space-y-5">
                {alreadyReviewed ? (
                  <div className="bg-muted/50 flex items-center justify-between gap-3 rounded-xl p-3">
                    <p role="alert" className="text-sm">
                      This receipt was already reviewed.
                    </p>
                    {receipt.status === 'submitted' ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="min-h-[44px] shrink-0"
                        disabled={isRefetching}
                        onClick={() => void refetch()}
                      >
                        Refresh
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-muted/50 rounded-xl p-3">
                    <p className="text-muted-foreground text-xs">Amount due</p>
                    <p className="text-lg font-semibold tabular-nums">
                      {formatMoney(receipt.amountExpected)}
                    </p>
                  </div>
                  <div
                    className={cn(
                      'rounded-xl p-3',
                      short ? 'border-warning/40 bg-warning/10 border' : 'bg-muted/50'
                    )}
                  >
                    <p className="text-muted-foreground text-xs">Payer says they sent</p>
                    <p className="text-lg font-semibold tabular-nums">
                      {formatMoney(receipt.amountClaimed)}
                    </p>
                  </div>
                </div>

                {receipt.fileUrl ? (
                  isImage ? (
                    <ReceiptImage
                      key={receipt.fileUrl}
                      url={receipt.fileUrl}
                      retrying={isRefetching}
                      retryFailed={isRefetchError}
                      onRetry={() => {
                        setRetried(true);
                        void refetch();
                      }}
                      focusOnLoad={retried}
                    />
                  ) : (
                    <Button asChild variant="outline" className="min-h-[44px] w-full">
                      <a href={receipt.fileUrl} target="_blank" rel="noreferrer">
                        <FileText className="size-4" aria-hidden />
                        Open receipt PDF
                        <ExternalLink className="size-3.5" aria-hidden />
                      </a>
                    </Button>
                  )
                ) : (
                  <p className="text-muted-foreground text-sm">
                    The receipt file is not available.
                  </p>
                )}

                <dl className="space-y-2.5">
                  <SuperAdminApprovalInfoRow label="For" value={payingFor(receipt)} />
                  <SuperAdminApprovalInfoRow
                    label="Organization"
                    value={receipt.organization?.name ?? '-'}
                  />
                  <SuperAdminApprovalInfoRow label="Reference" value={receipt.referenceNumber} />
                  <SuperAdminApprovalInfoRow
                    label="Paid on"
                    value={formatSuperAdminDate(receipt.paidOn)}
                  />
                  <SuperAdminApprovalInfoRow
                    label="Uploaded"
                    value={formatSuperAdminDateTime(receipt.createdAt)}
                  />
                  <SuperAdminApprovalInfoRow label="Payer" value={receipt.payerEmail ?? '-'} />
                  {receipt.payerNote ? (
                    <SuperAdminApprovalInfoRow label="Note" value={receipt.payerNote} />
                  ) : null}
                </dl>

                {receipt.status !== 'submitted' ? (
                  <div className="space-y-2.5">
                    <p className={superAdminApprovalSectionTitleClass}>Review</p>
                    <dl className="space-y-2.5">
                      <SuperAdminApprovalInfoRow
                        label="Reviewed"
                        value={`${formatSuperAdminDateTime(receipt.reviewedAt)}${
                          receipt.reviewerEmail ? ` by ${receipt.reviewerEmail}` : ''
                        }`}
                      />
                      {receipt.amountReceived != null ? (
                        <SuperAdminApprovalInfoRow
                          label="Received"
                          value={formatMoney(receipt.amountReceived)}
                        />
                      ) : null}
                      {receipt.outcome ? (
                        <SuperAdminApprovalInfoRow
                          label="Result"
                          value={OUTCOME_LABELS[receipt.outcome]}
                        />
                      ) : null}
                      {receipt.reviewNote ? (
                        <SuperAdminApprovalInfoRow
                          label={receipt.status === 'rejected' ? 'Reason' : 'Note'}
                          value={receipt.reviewNote}
                        />
                      ) : null}
                    </dl>
                  </div>
                ) : null}

                {mode === 'approve' && receipt.status === 'submitted' && !alreadyReviewed ? (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="manual-amount-received">Amount received</Label>
                      <Input
                        id="manual-amount-received"
                        type="number"
                        inputMode="decimal"
                        min={0}
                        step="0.01"
                        value={amount}
                        aria-invalid={!amountOk}
                        aria-describedby={
                          amountOk
                            ? amountUnusual
                              ? 'manual-amount-warning'
                              : undefined
                            : 'manual-amount-error'
                        }
                        onChange={(event) => setAmountInput(event.target.value)}
                      />
                      {!amountOk ? (
                        <p
                          id="manual-amount-error"
                          role="alert"
                          className="text-destructive-strong text-xs"
                        >
                          Must be at least {formatMoney(receipt.amountExpected)}. If less arrived,
                          reject it and refund what arrived.
                        </p>
                      ) : null}
                      {amountUnusual ? (
                        <p
                          id="manual-amount-warning"
                          role="status"
                          className="text-xs font-medium text-amber-800 dark:text-amber-300"
                        >
                          That is much more than the {formatMoney(receipt.amountExpected)} due.
                          Check the amount before you confirm.
                        </p>
                      ) : null}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="manual-approve-note">Note (optional)</Label>
                      <Textarea
                        id="manual-approve-note"
                        rows={2}
                        maxLength={500}
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                      />
                    </div>
                  </div>
                ) : null}

                {mode === 'reject' && receipt.status === 'submitted' && !alreadyReviewed ? (
                  <div className="space-y-3">
                    <p className="text-sm font-medium">Why? The payer sees this.</p>
                    <div className="flex flex-wrap gap-2">
                      {REJECT_PRESETS.map((preset) => (
                        <Button
                          key={preset}
                          type="button"
                          variant={reason === preset ? 'default' : 'outline'}
                          aria-pressed={reason === preset}
                          size="sm"
                          className="h-auto min-h-[44px] whitespace-normal text-left"
                          onClick={() => setReason(preset)}
                        >
                          {preset}
                        </Button>
                      ))}
                    </div>
                    <Textarea
                      aria-label="Reason"
                      rows={3}
                      maxLength={500}
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                    />
                  </div>
                ) : null}
              </div>
            )}
          </div>

          {receipt?.status === 'submitted' && !alreadyReviewed ? (
            <ResponsiveModalFooter className={superAdminApprovalDialogFooterClass}>
              {mode === 'view' ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    className={superAdminApprovalFooterButtonClass}
                    onClick={() => setMode('reject')}
                  >
                    Reject
                  </Button>
                  <Button
                    type="button"
                    className={superAdminApprovalFooterButtonClass}
                    onClick={() => setMode('approve')}
                  >
                    Approve
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    className={superAdminApprovalFooterButtonClass}
                    disabled={review.isPending}
                    onClick={() => setMode('view')}
                  >
                    Back
                  </Button>
                  <Button
                    type="button"
                    variant={mode === 'reject' ? 'destructive' : 'default'}
                    className={superAdminApprovalFooterButtonClass}
                    disabled={review.isPending || (mode === 'approve' ? !amountOk : !reasonOk)}
                    onClick={() => void submit()}
                  >
                    {review.isPending ? (
                      <Loader2 className="size-4 animate-spin" aria-hidden />
                    ) : null}
                    {mode === 'approve' ? 'Confirm payment' : 'Reject receipt'}
                  </Button>
                </>
              )}
            </ResponsiveModalFooter>
          ) : null}
        </ResponsiveModalContent>
      </ResponsiveModal>
      <UnsavedChangesDialog {...dialogProps} />
    </>
  );
}

function ReceiptImage({
  url,
  retrying,
  retryFailed,
  onRetry,
  focusOnLoad,
}: {
  url: string;
  retrying: boolean;
  retryFailed: boolean;
  onRetry: () => void;
  focusOnLoad: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const linkRef = useRef<HTMLAnchorElement>(null);

  if (failed) {
    return (
      <div className="border-border bg-muted/30 flex h-80 flex-col items-center justify-center gap-3 rounded-xl border p-4 text-center">
        <p className="text-muted-foreground text-sm" role="status">
          {retryFailed && !retrying
            ? 'Could not load the receipt again. Try once more.'
            : 'Could not show the receipt image.'}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button
            type="button"
            variant="outline"
            className="min-h-[44px]"
            disabled={retrying}
            onClick={onRetry}
          >
            {retrying ? 'Loading…' : 'Load again'}
          </Button>
          <Button asChild variant="outline" className="min-h-[44px]">
            <a href={url} target="_blank" rel="noreferrer">
              Open receipt
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <a
      ref={linkRef}
      href={url}
      target="_blank"
      rel="noreferrer"
      className="border-border bg-muted/30 focus-ring flex h-80 items-center justify-center overflow-hidden rounded-xl border"
    >
      <img
        src={url}
        alt="Payment receipt"
        onLoad={() => {
          if (focusOnLoad) linkRef.current?.focus();
        }}
        onError={() => setFailed(true)}
        className="max-h-full w-auto max-w-full object-contain"
      />
    </a>
  );
}
