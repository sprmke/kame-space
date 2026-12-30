import { useMemo, useState } from 'react';

import { Link } from 'react-router-dom';

import { AlertCircle, RefreshCw, Sparkles } from 'lucide-react';
import { toast } from 'sonner';

import { DecisionCard } from '@/features/dashboard/agents/components/DecisionCard';
import { DecisionDeclineDialog } from '@/features/dashboard/agents/components/DecisionDeclineDialog';
import { DecisionEditDialog } from '@/features/dashboard/agents/components/DecisionEditDialog';
import { DecisionReviseDialog } from '@/features/dashboard/agents/components/DecisionReviseDialog';
import {
  AgentMemoryDialog,
  type MemoryDialogSave,
  type MemoryDialogTarget,
} from '@/features/dashboard/agents/components/AgentMemoryDialog';
import { useDecide, useDecisions } from '@/features/dashboard/agents/hooks/useDecisions';
import {
  type DecidedRow,
  type DecideInput,
  type Decision,
  type DecisionFilter,
  type DecisionScope,
  type DeclineReason,
  type MaintenanceDecision,
  type MaintenanceDecisionPayload,
  type MemoryDecision,
  type MemoryDecisionPayload,
  isChangedDecision,
  savedDraftVersion,
  type ShownApproval,
} from '@/features/dashboard/agents/lib/agentDecisionsApi';
import { DECISION_FILTER_OPTIONS } from '@/features/dashboard/agents/lib/decisionLabels';
import { guestMessageToSend } from '@/features/dashboard/agents/lib/guestNote';
import { parseDecisionFilter } from '@/features/dashboard/agents/lib/decisionsPageState';

import type { EdgeCallError } from '@/features/dashboard/org/lib/edgeClient';
import { useAdminLayoutSuppressFab } from '@/features/dashboard/bookings/lib/adminLayoutFillMain';

import { NeedsConnectionHint } from '@/components/pwa/NeedsConnectionHint';
import { DecisionsListSkeleton } from '@/components/skeletons/DecisionsSkeletons';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useConnectivity } from '@/hooks/useConnectivity';
import { useIsBelowLg } from '@/hooks/useMediaQuery';
import { friendlyToastError } from '@/lib/feedback/toastMessages';

type Props = {
  threadHref: (decision: Decision) => string | null;
  propertyName?: (decision: Decision) => string | null;
  scope: DecisionScope | null;
  filter: DecisionFilter;
  onFilterChange: (filter: DecisionFilter) => void;
  /** Optional narrowing to one property on the org page. */
  propertyFilter?: string | null;
  /** Settings link shown when nothing is waiting. */
  settingsHref?: string | null;
  agentsEnabled: boolean;
};

const EMPTY_COPY: Record<DecisionFilter, string> = {
  pending: 'Nothing to review',
  done: 'Nothing done yet',
  declined: 'Nothing declined',
};

/** Approve is at the bottom of a long card on a phone; take the host back to what changed. */
const bringIntoView = (el: HTMLElement | null) => el?.scrollIntoView?.({ block: 'center' });

export function DecisionsPanel({
  scope,
  filter,
  onFilterChange,
  propertyFilter,
  settingsHref,
  agentsEnabled,
  threadHref,
  propertyName,
}: Props) {
  const query = useDecisions(scope, filter, propertyFilter ?? null);
  const decideMutation = useDecide();
  /** One entry per card with a request running. */
  const [busy, setBusy] = useState<Record<string, DecideInput['action'] | null>>({});
  const { reason: offlineReason } = useConnectivity();
  const [editing, setEditing] = useState<MaintenanceDecision | null>(null);
  const [editingNote, setEditingNote] = useState<MemoryDecision | null>(null);
  const [noteTarget, setNoteTarget] = useState<MemoryDialogTarget | null>(null);
  const [declining, setDeclining] = useState<Decision | null>(null);
  const [revising, setRevising] = useState<Decision | null>(null);
  /** The card whose approval was refused because it no longer matched the screen. */
  const [changedId, setChangedId] = useState<string | null>(null);

  useAdminLayoutSuppressFab(useIsBelowLg());

  const rows = useMemo(() => {
    // A row that moved between two page loads can be on both; show it once.
    const all = query.data?.pages.flatMap((page) => page.decisions) ?? [];
    return [...new Map(all.map((d) => [d.id, d])).values()];
  }, [query.data]);

  const run = async (
    decision: Decision,
    input: Parameters<typeof decideMutation.mutateAsync>[0],
    success: string,
    onError?: (err: unknown) => void
  ): Promise<DecidedRow | null> => {
    const mark = (action: DecideInput['action'] | null) =>
      setBusy((current) => ({ ...current, [decision.id]: action }));
    mark(input.action);
    setChangedId(null);
    try {
      const row = await decideMutation.mutateAsync(input);
      toast.success(success);
      return row;
    } catch (err) {
      toast.error(friendlyToastError(err, 'Could not save. Try again.'));
      if (isChangedDecision(err)) setChangedId(decision.id);
      onError?.(err);
      return null;
    } finally {
      mark(null);
    }
  };

  const approve = (
    decision: Decision,
    options: {
      payload?: MaintenanceDecisionPayload | MemoryDecisionPayload;
      shown?: ShownApproval;
      onError?: (err: unknown) => void;
    } = {}
  ) =>
    run(
      decision,
      {
        action: 'approve',
        suggestionId: decision.id,
        expectedVersion: decision.payloadVersion,
        payload: options.payload,
        shown:
          options.shown ??
          (decision.actionType === 'maintenance.create_item'
            ? {
                scheduled_on: decision.payload.scheduled_on,
                guest_note: guestMessageToSend(decision.payload, decision.can),
              }
            : undefined),
      },
      decision.actionType === 'memory.remember'
        ? 'Note saved'
        : 'Approved and added to maintenance',
      options.onError
    );

  const handleEditApprove = async (
    decision: MaintenanceDecision,
    payload: MaintenanceDecisionPayload,
    shown: ShownApproval
  ) => {
    // Past midnight the sheet shows the new message by itself. Someone else's change closes it.
    const onError = (err: unknown) => {
      if ((err as EdgeCallError).code === 'stale') setEditing(null);
    };
    const ok = !!(await approve(decision, { payload, shown, onError }));
    if (ok) setEditing(null);
    return ok;
  };

  const handleNoteSave = async (save: MemoryDialogSave) => {
    if (!editingNote) return false;
    const { content, kind } = save.mode === 'edit' ? save : save.input;
    // The draft stays on the version it was opened from, so it can never overwrite someone
    // else's edit. It moves on only when the server says this host's own text was saved.
    const onError = (err: unknown) => {
      const payloadVersion = savedDraftVersion(err);
      if (payloadVersion) setEditingNote({ ...editingNote, payloadVersion });
    };
    const ok = !!(await approve(editingNote, { payload: { content, kind }, onError }));
    if (ok) closeNote();
    return ok;
  };

  const closeNote = () => {
    setEditingNote(null);
    setNoteTarget(null);
  };

  const openEdit = (decision: Decision) => {
    if (decision.actionType !== 'memory.remember') {
      setEditing(decision);
      return;
    }
    setEditingNote(decision);
    setNoteTarget({
      mode: 'edit',
      id: decision.id,
      content: decision.payload.content,
      kind: decision.payload.kind,
      appliesToLabel: propertyName?.(decision) ?? 'This property',
    });
  };

  const handleDecline = async (decision: Decision, reason: DeclineReason, note: string) => {
    const ok = !!(await run(
      decision,
      { action: 'decline', suggestionId: decision.id, reason, note: note || undefined },
      'Declined'
    ));
    if (ok) setDeclining(null);
    return ok;
  };

  const handleRevise = async (decision: Decision, instruction: string) => {
    const revised = await run(
      decision,
      { action: 'revise', suggestionId: decision.id, instruction },
      'Draft updated'
    );
    if (!revised) return false;
    setRevising(null);
    if (revised.noteProposed) toast.success('The AI also suggested a note');
    return true;
  };

  const handleUndo = (decision: Decision) =>
    void run(decision, { action: 'undo', suggestionId: decision.id }, 'Undone');

  return (
    <>
      <Tabs value={filter} onValueChange={(next) => onFilterChange(parseDecisionFilter(next))}>
        <TabsList className="segment-shell" aria-label="Decisions">
          {DECISION_FILTER_OPTIONS.map((option) => (
            <TabsTrigger
              key={option.value}
              value={option.value}
              className="h-full py-0 text-[13px] before:absolute before:-inset-y-2.5 before:inset-x-0 before:content-[''] lg:text-sm"
            >
              {option.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value={filter} className="mt-3 space-y-3">
          {query.isLoading && !query.data ? (
            <DecisionsListSkeleton />
          ) : query.isError && !query.data ? (
            <div className="surface-card flex flex-col items-center justify-center gap-3 px-4 py-8 text-center sm:py-14">
              <div className="icon-well-sm bg-destructive/10 inline-flex items-center justify-center">
                <AlertCircle className="text-destructive size-[18px]" aria-hidden />
              </div>
              <p className="text-section-title text-foreground font-bold">
                Could not load decisions
              </p>
              <button
                type="button"
                className="border-border bg-card text-foreground hover:bg-muted inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold"
                onClick={() => void query.refetch()}
              >
                <RefreshCw className="size-4" aria-hidden />
                Try again
              </button>
            </div>
          ) : rows.length === 0 ? (
            <div className="surface-card flex flex-col items-center justify-center gap-2 px-4 py-8 text-center sm:py-14">
              <div className="icon-well-sm bg-muted/80 inline-flex items-center justify-center">
                <Sparkles className="text-muted-foreground size-[18px]" aria-hidden />
              </div>
              <p className="text-section-title text-foreground font-bold">
                {agentsEnabled ? EMPTY_COPY[filter] : 'AI agents are off'}
              </p>
              {settingsHref && (!agentsEnabled || filter === 'pending') ? (
                <Link
                  to={settingsHref}
                  className="text-brand-ink inline-flex min-h-[44px] items-center text-sm font-semibold"
                >
                  {agentsEnabled ? 'AI agent settings' : 'Turn on in settings'}
                </Link>
              ) : null}
            </div>
          ) : (
            <>
              <NeedsConnectionHint reason={offlineReason} />
              <ul className="space-y-3">
                {rows.map((decision) => (
                  <li key={decision.id}>
                    {changedId === decision.id ? (
                      <p
                        ref={bringIntoView}
                        role="alert"
                        className="text-foreground mb-1.5 text-sm font-semibold"
                      >
                        This changed. Look again.
                      </p>
                    ) : null}
                    <DecisionCard
                      decision={decision}
                      propertyName={propertyName?.(decision) ?? null}
                      threadHref={decision.can.openChat ? threadHref(decision) : null}
                      canDecide={decision.can.decide}
                      canUndoAction={decision.can.undo}
                      busyAction={busy[decision.id] ?? null}
                      onApprove={(d) => void approve(d)}
                      onEdit={openEdit}
                      onRevise={setRevising}
                      onDecline={setDeclining}
                      onUndo={handleUndo}
                    />
                  </li>
                ))}
              </ul>
              {query.isFetchNextPageError ? (
                <p role="alert" className="text-muted-foreground text-center text-sm">
                  Could not load more.
                </p>
              ) : null}
              {query.hasNextPage ? (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[44px] w-full lg:mx-auto lg:flex lg:min-h-10 lg:w-auto"
                  loading={query.isFetchingNextPage}
                  onClick={() => void query.fetchNextPage()}
                >
                  {query.isFetchNextPageError ? 'Try again' : 'Show more'}
                </Button>
              ) : null}
            </>
          )}
        </TabsContent>
      </Tabs>

      <DecisionEditDialog
        key={editing ? `edit-${editing.id}-${editing.payloadVersion}` : 'edit-closed'}
        decision={editing}
        onOpenChange={(open) => (open ? null : setEditing(null))}
        onApprove={handleEditApprove}
        saving={!!editing && !!busy[editing.id]}
      />
      <AgentMemoryDialog
        target={noteTarget}
        saving={!!editingNote && !!busy[editingNote.id]}
        onOpenChange={(open) => (open ? null : closeNote())}
        onSave={handleNoteSave}
      />
      <DecisionDeclineDialog
        key={declining ? `decline-${declining.id}` : 'decline-closed'}
        decision={declining}
        onOpenChange={(open) => (open ? null : setDeclining(null))}
        onDecline={handleDecline}
        saving={!!declining && !!busy[declining.id]}
      />
      <DecisionReviseDialog
        key={revising ? `revise-${revising.id}` : 'revise-closed'}
        decision={revising}
        onOpenChange={(open) => (open ? null : setRevising(null))}
        onRevise={handleRevise}
        saving={!!revising && !!busy[revising.id]}
      />
    </>
  );
}
