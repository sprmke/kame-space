import { Link } from 'react-router-dom';

import { format } from 'date-fns';
import { CalendarDays, MessageSquare, Repeat, Sparkles, Wrench } from 'lucide-react';

import { MemoryDecisionCard } from '@/features/dashboard/agents/components/MemoryDecisionCard';
import type { DecideInput, Decision } from '@/features/dashboard/agents/lib/agentDecisionsApi';
import {
  CERTAINTY_LABEL,
  PRIORITY_LABEL,
  canUndo,
  decisionStatusLabel,
  guestNoteOutcomeLabel,
  priorityBadgeClass,
} from '@/features/dashboard/agents/lib/decisionLabels';
import { recurrenceIntervalLabel } from '@/features/dashboard/finance/lib/recurrence';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { formatManilaDateTime } from '@/utils/format/dates';

export type DecisionCardActions = {
  onApprove: (decision: Decision) => void;
  onEdit: (decision: Decision) => void;
  onRevise: (decision: Decision) => void;
  onDecline: (decision: Decision) => void;
  onUndo: (decision: Decision) => void;
};

type Props = DecisionCardActions & {
  decision: Decision;
  /** Shown on the org page, where one list covers several properties. */
  propertyName?: string | null;
  /** Inbox thread for the evidence link, when the host can open the inbox. */
  threadHref?: string | null;
  canDecide: boolean;
  canUndoAction: boolean;
  busyAction: DecideInput['action'] | null;
};

function formatYmd(ymd: string): string {
  const date = new Date(`${ymd}T12:00:00`);
  return Number.isNaN(date.getTime()) ? ymd : format(date, 'EEE, MMM d');
}

export function DecisionCard(props: Props) {
  const { decision } = props;
  if (decision.actionType === 'memory.remember') {
    return <MemoryDecisionCard {...props} decision={decision} />;
  }
  const {
    propertyName,
    threadHref,
    canDecide,
    canUndoAction,
    busyAction,
    onApprove,
    onEdit,
    onRevise,
    onDecline,
    onUndo,
  } = props;
  const payload = decision.payload;
  const pending = decision.status === 'pending';
  const statusLabel = decisionStatusLabel(decision.status);
  const repeats = recurrenceIntervalLabel(payload.recurrence_interval);
  const quote = decision.evidence.find((e) => e.excerpt);
  const guestOutcome = guestNoteOutcomeLabel(decision);
  const guestUpdate = pending && payload.notify_guest ? payload.guest_note : null;
  const undoable = canUndoAction && canUndo(decision);
  const busy = busyAction !== null;

  return (
    <article
      className="surface-card space-y-3 p-3 sm:p-4"
      aria-labelledby={`decision-${decision.id}-title`}
      data-testid="decision-card"
    >
      <div className="flex items-start gap-3">
        <div className="icon-well-sm bg-primary/10 text-primary inline-flex shrink-0 items-center justify-center">
          <Wrench className="size-[18px]" aria-hidden />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={cn(
                'inline-flex h-5 items-center rounded-full border px-2 text-[11px] font-semibold',
                priorityBadgeClass(decision.priority)
              )}
            >
              {PRIORITY_LABEL[decision.priority]}
            </span>
            {pending ? (
              <span className="border-border text-muted-foreground inline-flex h-5 items-center rounded-full border px-2 text-[11px] font-medium">
                {CERTAINTY_LABEL[decision.certainty]}
              </span>
            ) : null}
            {statusLabel ? (
              <span className="bg-muted text-foreground inline-flex h-5 items-center rounded-full px-2 text-[11px] font-medium">
                {statusLabel}
              </span>
            ) : null}
            <span className="text-muted-foreground inline-flex items-center gap-1 text-[11px] font-medium">
              <Sparkles className="size-3" aria-hidden />
              AI
            </span>
          </div>
          <h3
            id={`decision-${decision.id}-title`}
            className="text-foreground text-card-title leading-snug"
          >
            {decision.title}
          </h3>
          {propertyName ? <p className="text-muted-foreground text-xs">{propertyName}</p> : null}
        </div>
      </div>

      {decision.rationale ? (
        <p className="text-muted-foreground text-sm leading-relaxed">{decision.rationale}</p>
      ) : null}

      {quote ? (
        <blockquote className="border-border bg-muted/30 text-foreground rounded-lg border-l-2 px-3 py-2 text-sm">
          <span
            className={cn('block break-words', quote.kind !== 'guest_report' && 'line-clamp-3')}
          >
            {quote.excerpt}
          </span>
          {threadHref ? (
            <Link
              to={threadHref}
              className="text-brand-ink inline-flex min-h-[44px] items-center gap-1 text-xs font-semibold"
            >
              <MessageSquare className="size-3.5" aria-hidden />
              Open chat
            </Link>
          ) : null}
        </blockquote>
      ) : null}

      <dl className="text-foreground grid grid-cols-1 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2">
        <div className="flex items-center gap-2">
          <dt className="sr-only">Date</dt>
          <CalendarDays className="text-muted-foreground size-4 shrink-0" aria-hidden />
          <dd>{formatYmd(payload.scheduled_on)}</dd>
        </div>
        <div className="flex items-center gap-2">
          <dt className="sr-only">Category</dt>
          <Wrench className="text-muted-foreground size-4 shrink-0" aria-hidden />
          <dd>{payload.category}</dd>
        </div>
        {repeats ? (
          <div className="flex items-center gap-2">
            <dt className="sr-only">Repeats</dt>
            <Repeat className="text-muted-foreground size-4 shrink-0" aria-hidden />
            <dd>{repeats}</dd>
          </div>
        ) : null}
        {pending && payload.notes ? (
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-muted-foreground text-xs font-medium">Notes</dt>
            <dd className="whitespace-pre-line break-words">{payload.notes}</dd>
          </div>
        ) : null}
        {guestUpdate && (decision.can.messageGuest || canDecide) ? (
          <div className="min-w-0 sm:col-span-2">
            <dt className="text-muted-foreground text-xs font-medium">Message to the guest</dt>
            <dd className="break-words">
              {decision.can.messageGuest ? guestUpdate : 'Not sent. You cannot message guests.'}
            </dd>
          </div>
        ) : null}
      </dl>

      {!pending && decision.decidedAt ? (
        <p className="text-muted-foreground text-xs">
          {formatManilaDateTime(decision.decidedAt)}
          {guestOutcome ? ` · ${guestOutcome}` : null}
        </p>
      ) : null}

      {pending && canDecide ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <Button
            type="button"
            className="min-h-[44px] lg:min-h-10"
            disabled={busy}
            loading={busyAction === 'approve'}
            onClick={() => onApprove(decision)}
          >
            Approve
          </Button>
          <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
            <Button
              type="button"
              variant="outline"
              className="min-h-[44px] lg:min-h-10"
              disabled={busy}
              onClick={() => onEdit(decision)}
            >
              Edit
            </Button>
            <Button
              type="button"
              variant="outline"
              className="min-h-[44px] lg:min-h-10"
              disabled={busy}
              onClick={() => onRevise(decision)}
            >
              Tell AI
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="min-h-[44px] lg:min-h-10"
              disabled={busy}
              onClick={() => onDecline(decision)}
            >
              Decline
            </Button>
          </div>
        </div>
      ) : null}

      {undoable ? (
        <Button
          type="button"
          variant="outline"
          className="min-h-[44px] lg:min-h-10"
          disabled={busy}
          loading={busyAction === 'undo'}
          onClick={() => onUndo(decision)}
        >
          Undo
        </Button>
      ) : null}
    </article>
  );
}
