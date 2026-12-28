import { useState } from 'react';

import { useSearchParams } from 'react-router-dom';

import { AlertTriangle, ChevronDown, ChevronRight, FileCheck } from 'lucide-react';

import { SuperAdminEmptyState } from '@/features/dashboard/super-admin/components/shared/SuperAdminEmptyState';
import { SuperAdminPage } from '@/features/dashboard/super-admin/components/shared/SuperAdminPage';
import { ManualPaymentReviewDialog } from '@/features/dashboard/super-admin/components/super-admin-pricing/ManualPaymentReviewDialog';
import { ManualReceiptStatusBadge } from '@/features/dashboard/super-admin/components/super-admin-pricing/ManualReceiptStatusBadge';
import {
  type ManualPaymentReceipt,
  type ManualReceiptKindFilter,
  type ManualReceiptStatusFilter,
  useManualPaymentReviews,
} from '@/features/dashboard/super-admin/hooks/useManualPaymentReviews';
import { formatSuperAdminDateTime } from '@/features/dashboard/super-admin/lib/superAdminDates';

import { MobileChoiceItem, MobileChoiceSheet } from '@/components/mobile/MobileChoiceSheet';
import { SuperAdminPaymentReviewsRowsSkeleton } from '@/components/skeletons/SuperAdminSkeletons';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SegmentedControl } from '@/components/ui/sliding-tabs';
import { useIsBelowLg } from '@/hooks/useMediaQuery';
import { appPageTitle, usePageTitle } from '@/lib/pageTitle';
import { formatMoney } from '@/utils/format/currency';

const STATUS_VALUES: ManualReceiptStatusFilter[] = ['submitted', 'approved', 'rejected', 'all'];
const KIND_VALUES: ManualReceiptKindFilter[] = ['all', 'parking_booking', 'org_subscription'];

const KIND_LABELS: Record<ManualReceiptKindFilter, string> = {
  all: 'All payments',
  parking_booking: 'Parking',
  org_subscription: 'Plans',
};

function isOneOf<T extends string>(value: string | null, allowed: readonly T[]): value is T {
  return allowed.some((entry) => entry === value);
}

function pick<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return isOneOf(value, allowed) ? value : fallback;
}

function KindFilter({
  value,
  onChange,
}: {
  value: ManualReceiptKindFilter;
  onChange: (value: ManualReceiptKindFilter) => void;
}) {
  const isMobile = useIsBelowLg();
  const [sheetOpen, setSheetOpen] = useState(false);

  if (isMobile) {
    return (
      <>
        <Button
          type="button"
          variant="outline"
          aria-label={`Payment type: ${KIND_LABELS[value]}`}
          aria-haspopup="dialog"
          aria-expanded={sheetOpen}
          className="min-h-11 justify-between"
          onClick={() => setSheetOpen(true)}
        >
          {KIND_LABELS[value]}
          <ChevronDown className="size-4" aria-hidden />
        </Button>
        <MobileChoiceSheet open={sheetOpen} onOpenChange={setSheetOpen} title="Payment type">
          {KIND_VALUES.map((option) => (
            <MobileChoiceItem
              key={option}
              label={KIND_LABELS[option]}
              selected={value === option}
              onSelect={() => {
                onChange(option);
                setSheetOpen(false);
              }}
            />
          ))}
        </MobileChoiceSheet>
      </>
    );
  }

  return (
    <Select value={value} onValueChange={(next) => onChange(pick(next, KIND_VALUES, 'all'))}>
      <SelectTrigger aria-label="Payment type" className="min-h-11 sm:w-44">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {KIND_VALUES.map((option) => (
          <SelectItem key={option} value={option}>
            {KIND_LABELS[option]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function ReceiptRow({
  receipt,
  showStatus,
  onSelect,
}: {
  receipt: ManualPaymentReceipt;
  showStatus: boolean;
  onSelect: () => void;
}) {
  const short = receipt.amountClaimed < receipt.amountExpected;
  const subject =
    receipt.kind === 'org_subscription'
      ? (receipt.organization?.name ?? 'Plan billing')
      : (receipt.booking?.guestName ?? receipt.booking?.parkingLabel ?? 'Parking reservation');
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        className="surface-card hover:bg-muted/40 focus-ring flex min-h-[64px] w-full items-center gap-3 p-3 text-left transition-colors sm:p-4"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-semibold tabular-nums">
              {formatMoney(receipt.amountExpected)}
            </span>
            <span className="text-muted-foreground text-xs">
              {receipt.kind === 'org_subscription' ? 'Plan' : 'Parking'}
            </span>
            {showStatus ? <ManualReceiptStatusBadge status={receipt.status} /> : null}
            {short && receipt.status === 'submitted' ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-800 dark:text-amber-300">
                <AlertTriangle className="size-3.5" aria-hidden />
                Says {formatMoney(receipt.amountClaimed)}
              </span>
            ) : null}
          </div>
          <p className="truncate text-sm">{subject}</p>
          <p className="text-muted-foreground truncate text-xs">
            Ref {receipt.referenceNumber} · {formatSuperAdminDateTime(receipt.createdAt)}
          </p>
        </div>
        <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
      </button>
    </li>
  );
}

export function SuperAdminPaymentReviewsPage() {
  usePageTitle(appPageTitle('Payment reviews'));
  const [searchParams, setSearchParams] = useSearchParams();
  const status = pick(searchParams.get('status'), STATUS_VALUES, 'submitted');
  const kind = pick(searchParams.get('kind'), KIND_VALUES, 'all');
  const selectedId = searchParams.get('receipt');
  const query = useManualPaymentReviews(status, kind);
  const receipts = query.data?.pages.flatMap((page) => page.receipts) ?? [];
  const pendingCount = query.data?.pages[0]?.pendingCount ?? 0;

  const setParam = (key: 'status' | 'kind' | 'receipt', value: string | null, fallback = '') => {
    setSearchParams(
      (prev) => {
        const sp = new URLSearchParams(prev);
        if (value == null || value === fallback) sp.delete(key);
        else sp.set(key, value);
        return sp;
      },
      { replace: true }
    );
  };

  return (
    <SuperAdminPage
      title="Payment reviews"
      subtitle="Bank transfer and e-wallet receipts from guests and hosts."
      error={query.data ? null : query.error}
      errorMessage="Could not load payment receipts."
      onRetry={() => void query.refetch()}
      toolbar={
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <SegmentedControl
            aria-label="Receipt status"
            listClassName="max-lg:h-12"
            value={status}
            onChange={(next) => setParam('status', next, 'submitted')}
            options={[
              {
                value: 'submitted',
                label: pendingCount > 0 ? `Waiting (${pendingCount})` : 'Waiting',
              },
              { value: 'approved', label: 'Approved' },
              { value: 'rejected', label: 'Rejected' },
              { value: 'all', label: 'All' },
            ]}
          />
          <KindFilter value={kind} onChange={(next) => setParam('kind', next, 'all')} />
        </div>
      }
    >
      {query.isLoading ? (
        <SuperAdminPaymentReviewsRowsSkeleton />
      ) : receipts.length === 0 ? (
        <SuperAdminEmptyState
          icon={FileCheck}
          title={status === 'submitted' ? 'No receipts waiting' : 'No receipts here'}
        />
      ) : (
        <ul className="space-y-2">
          {receipts.map((receipt) => (
            <ReceiptRow
              key={receipt.id}
              receipt={receipt}
              showStatus={status !== 'submitted'}
              onSelect={() => setParam('receipt', receipt.id)}
            />
          ))}
        </ul>
      )}

      {query.isFetchNextPageError ? (
        <p role="alert" className="text-destructive-strong text-center text-sm">
          Could not load more receipts.
        </p>
      ) : null}

      {query.hasNextPage ? (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            className="min-h-[44px]"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {query.isFetchingNextPage
              ? 'Loading…'
              : query.isFetchNextPageError
                ? 'Try again'
                : 'Load more'}
          </Button>
        </div>
      ) : null}

      <ManualPaymentReviewDialog
        receiptId={selectedId}
        onOpenChange={(open) => {
          if (!open) setParam('receipt', null);
        }}
      />
    </SuperAdminPage>
  );
}
