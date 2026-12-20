import { useState } from 'react';

import { Minus, Plus } from 'lucide-react';

import { SettingsManageButton } from '@/features/dashboard/org/components/property-settings/PropertySettingsFields';
import {
  BED_COUNT_MAX,
  BEDS_TOTAL_MAX,
  BED_TYPE_IDS,
  BED_TYPE_LABELS,
  bedSummaryLabel,
  bedsSleepCapacity,
  normalizeBeds,
  type BedTypeId,
  type PropertyBed,
} from '@/features/dashboard/org/lib/propertyListingDetails';

import { UnsavedChangesDialog } from '@/components/forms/UnsavedChangesDialog';
import { Button } from '@/components/ui/button';
import {
  ResponsiveModal,
  ResponsiveModalContent,
  ResponsiveModalFooter,
  ResponsiveModalHeader,
  ResponsiveModalTitle,
} from '@/components/ui/responsive-modal';
import { useGuardedClose } from '@/hooks/useGuardedClose';

type Props = {
  value: PropertyBed[] | null;
  /** Starting point when beds are not set yet (from the unit type). */
  suggested: PropertyBed[];
  maxGuests: number;
  disabled?: boolean;
  /** Setup Guide: edit inline instead of in a Manage sheet. */
  embedded?: boolean;
  onChange: (next: PropertyBed[] | null) => void;
};

function countOf(beds: readonly PropertyBed[] | null, type: BedTypeId): number {
  return beds?.find((bed) => bed.type === type)?.count ?? 0;
}

function withCount(beds: readonly PropertyBed[] | null, type: BedTypeId, count: number) {
  const others = (beds ?? []).filter((bed) => bed.type !== type);
  return normalizeBeds(count > 0 ? [...others, { type, count }] : others);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function BedCounters({
  beds,
  maxGuests,
  disabled,
  onChange,
}: {
  beds: PropertyBed[] | null;
  maxGuests: number;
  disabled?: boolean;
  onChange: (next: PropertyBed[] | null) => void;
}) {
  const sleeps = bedsSleepCapacity(beds);
  const total = (beds ?? []).reduce((sum, bed) => sum + bed.count, 0);
  const atTotalLimit = total >= BEDS_TOTAL_MAX;
  return (
    <div className="space-y-1">
      <ul className="divide-border/60 divide-y">
        {BED_TYPE_IDS.map((type) => {
          const count = countOf(beds, type);
          const label = capitalize(BED_TYPE_LABELS[type].one);
          return (
            <li key={type} className="flex min-h-[52px] items-center justify-between gap-3 py-1">
              <span className="text-sm">{label}</span>
              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-11 rounded-full"
                  disabled={disabled || count === 0}
                  aria-label={`Remove a ${BED_TYPE_LABELS[type].one}`}
                  onClick={() => onChange(withCount(beds, type, count - 1))}
                >
                  <Minus className="size-4" aria-hidden />
                </Button>
                <span
                  className="w-8 text-center text-sm font-medium tabular-nums"
                  aria-live="polite"
                >
                  {count}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  className="size-11 rounded-full"
                  disabled={disabled || count >= BED_COUNT_MAX || atTotalLimit}
                  aria-label={`Add a ${BED_TYPE_LABELS[type].one}`}
                  onClick={() => onChange(withCount(beds, type, count + 1))}
                >
                  <Plus className="size-4" aria-hidden />
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
      {atTotalLimit ? (
        <p className="text-muted-foreground pt-1 text-xs">Up to {BEDS_TOTAL_MAX} beds in total</p>
      ) : null}
      {sleeps > 0 ? (
        <p className="text-muted-foreground pt-1 text-xs">
          {sleeps < maxGuests
            ? `Sleeps about ${sleeps}, fewer than your max of ${maxGuests} guests`
            : `Sleeps about ${sleeps}`}
        </p>
      ) : null}
    </div>
  );
}

export function PropertyBedsField({
  value,
  suggested,
  maxGuests,
  disabled,
  embedded = false,
  onChange,
}: Props) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<PropertyBed[] | null>(null);
  const [sessionBaseline, setSessionBaseline] = useState<PropertyBed[] | null>(null);
  const summary = bedSummaryLabel(value);

  const openManage = () => {
    const start = value ?? normalizeBeds(suggested);
    setSession(start);
    setSessionBaseline(start);
    setOpen(true);
  };

  const closeClean = () => {
    setOpen(false);
    setSession(null);
    setSessionBaseline(null);
  };

  const apply = (): boolean => {
    onChange(session);
    closeClean();
    return true;
  };

  const sessionDirty = open && JSON.stringify(session) !== JSON.stringify(sessionBaseline);
  const { onOpenChange: guardedOpenChange, dialogProps } = useGuardedClose({
    open,
    onOpenChange: (next) => {
      if (next) openManage();
      else closeClean();
    },
    isDirty: sessionDirty,
    onSave: apply,
  });

  if (embedded) {
    if (!value) {
      return (
        <div className="bg-muted/40 flex min-h-[44px] items-center justify-between gap-3 rounded-lg border px-3 py-2">
          <span className="text-muted-foreground text-sm">Not set</span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-[44px]"
            disabled={disabled}
            onClick={() => onChange(normalizeBeds(suggested))}
          >
            Add beds
          </Button>
        </div>
      );
    }
    return (
      <BedCounters beds={value} maxGuests={maxGuests} disabled={disabled} onChange={onChange} />
    );
  }

  return (
    <>
      <div className="bg-muted/40 flex min-h-0 w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 sm:gap-3 sm:px-4 sm:py-3">
        <p className={summary ? 'min-w-0 text-sm font-medium' : 'text-muted-foreground text-sm'}>
          {summary || 'Not set'}
        </p>
        <SettingsManageButton disabled={disabled} onClick={openManage} />
      </div>

      <ResponsiveModal open={open} onOpenChange={guardedOpenChange}>
        <ResponsiveModalContent
          sheetLayout="split"
          className="flex max-h-[min(92dvh,44rem)] w-[min(calc(100vw-1.5rem),28rem)] max-w-none flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(95vw,28rem)] sm:p-0"
        >
          <ResponsiveModalHeader className="border-border/60 shrink-0 space-y-0 border-b px-4 py-3 sm:px-5">
            <ResponsiveModalTitle className="pr-8 text-base sm:text-lg">Beds</ResponsiveModalTitle>
          </ResponsiveModalHeader>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-2 sm:px-5">
            <BedCounters beds={session} maxGuests={maxGuests} onChange={setSession} />
          </div>
          <ResponsiveModalFooter className="border-border/60 shrink-0 border-t px-4 py-3 sm:px-5">
            <Button
              type="button"
              className="min-h-[44px] w-full sm:ml-auto sm:w-auto"
              onClick={apply}
            >
              Done
            </Button>
          </ResponsiveModalFooter>
        </ResponsiveModalContent>
      </ResponsiveModal>

      <UnsavedChangesDialog {...dialogProps} />
    </>
  );
}
