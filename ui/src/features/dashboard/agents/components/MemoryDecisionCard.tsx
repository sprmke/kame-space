import { BookMarked, Sparkles } from 'lucide-react';

import type { DecisionCardActions } from '@/features/dashboard/agents/components/DecisionCard';
import type {
  DecideInput,
  MemoryDecision,
} from '@/features/dashboard/agents/lib/agentDecisionsApi';
import { canUndo, decisionStatusLabel } from '@/features/dashboard/agents/lib/decisionLabels';
import { MEMORY_KIND_LABEL } from '@/features/dashboard/agents/lib/memoryLabels';

import { Button } from '@/components/ui/button';
import { useConnectivity } from '@/hooks/useConnectivity';
import { formatManilaDateTime } from '@/utils/format/dates';

type Props = Omit<DecisionCardActions, 'onRevise'> & {
  decision: MemoryDecision;
  propertyName?: string | null;
  canDecide: boolean;
  canUndoAction: boolean;
  busyAction: DecideInput['action'] | null;
};

function noteLabel(content: string, propertyName: string | null | undefined): string {
  const text = content.replace(/\s+/g, ' ').trim();
  return propertyName ? `Note for ${propertyName}: ${text}` : `Note: ${text}`;
}

/** A note the AI wants to keep, from something the host told it. Saving adds it to What the AI knows. */
export function MemoryDecisionCard({
  decision,
  propertyName,
  canDecide,
  canUndoAction,
  busyAction,
  onApprove,
  onEdit,
  onDecline,
  onUndo,
}: Props) {
  const pending = decision.status === 'pending';
  const statusLabel = decisionStatusLabel(decision.status);
  const undoable = canUndoAction && canUndo(decision);
  const { connected } = useConnectivity();
  const busy = busyAction !== null || !connected;

  return (
    <article
      className="surface-card space-y-3 p-3 sm:p-4"
      aria-label={noteLabel(decision.payload.content, propertyName)}
      data-testid="decision-card"
    >
      <div className="flex items-start gap-3">
        <div className="icon-well-sm bg-primary/10 text-primary inline-flex shrink-0 items-center justify-center">
          <BookMarked className="size-[18px]" aria-hidden />
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="border-border text-foreground inline-flex h-5 items-center rounded-full border px-2 text-[11px] font-semibold">
              {MEMORY_KIND_LABEL[decision.payload.kind]}
            </span>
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
            className="text-foreground text-card-title leading-snug"
            aria-label={`Remember this: ${decision.payload.content}`}
          >
            Remember this
          </h3>
          {propertyName ? <p className="text-muted-foreground text-xs">{propertyName}</p> : null}
        </div>
      </div>

      <blockquote className="border-border bg-muted/30 text-foreground whitespace-pre-line break-words rounded-lg border-l-2 px-3 py-2 text-sm">
        {decision.payload.content}
      </blockquote>

      {decision.summary ? (
        <p className="text-muted-foreground text-sm">{decision.summary}</p>
      ) : null}

      {!pending && decision.decidedAt ? (
        <p className="text-muted-foreground text-xs">{formatManilaDateTime(decision.decidedAt)}</p>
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
            Save note
          </Button>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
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
