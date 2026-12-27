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
import type {
  Decision,
  DecisionFilter,
  DecisionScope,
  DeclineReason,
  MaintenanceDecision,
  MaintenanceDecisionPayload,
  MemoryDecision,
  MemoryDecisionPayload,
} from '@/features/dashboard/agents/lib/agentDecisionsApi';
import {
  DECISION_FILTER_OPTIONS,
  sortDecisions,
} from '@/features/dashboard/agents/lib/decisionLabels';

import { DecisionsListSkeleton } from '@/components/skeletons/DecisionsSkeletons';
import { SegmentedControl } from '@/components/ui/sliding-tabs';
import { friendlyToastError } from '@/lib/feedback/toastMessages';

type Props = {
  threadHref: (decision: Decision) => string | null;
  propertyName?: (decision: Decision) => string | null;
  scope: DecisionScope | null;
  filter: DecisionFilter;
  onFilterChange: (filter: DecisionFilter) => void;
  /** Optional narrowing on the org page (client side, the list is already scoped). */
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
  const query = useDecisions(scope, filter);
  const decideMutation = useDecide();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<MaintenanceDecision | null>(null);
  const [editingNote, setEditingNote] = useState<MemoryDecision | null>(null);
  const [declining, setDeclining] = useState<Decision | null>(null);
  const [revising, setRevising] = useState<Decision | null>(null);

  const rows = useMemo(() => {
    const all = query.data ?? [];
    const narrowed = propertyFilter ? all.filter((d) => d.propertyId === propertyFilter) : all;
    return sortDecisions(narrowed, filter);
  }, [query.data, propertyFilter, filter]);

  const run = async (
    decision: Decision,
    input: Parameters<typeof decideMutation.mutateAsync>[0],
    success: string
  ): Promise<boolean> => {
    setBusyId(decision.id);
    try {
      await decideMutation.mutateAsync(input);
      toast.success(success);
      return true;
    } catch (err) {
      toast.error(friendlyToastError(err, 'Could not save. Try again.'));
      return false;
    } finally {
      setBusyId(null);
    }
  };

  const approve = (
    decision: Decision,
    payload?: MaintenanceDecisionPayload | MemoryDecisionPayload
  ) =>
    run(
      decision,
      {
        action: 'approve',
        suggestionId: decision.id,
        expectedVersion: decision.payloadVersion,
        payload,
      },
      decision.actionType === 'memory.remember' ? 'Note saved' : 'Approved and added to maintenance'
    );

  const handleEditApprove = async (
    decision: MaintenanceDecision,
    payload: MaintenanceDecisionPayload
  ) => {
    const ok = await approve(decision, payload);
    if (ok) setEditing(null);
    return ok;
  };

  const noteTarget = useMemo<MemoryDialogTarget | null>(
    () =>
      editingNote
        ? {
            mode: 'edit',
            memory: {
              id: editingNote.id,
              scope: 'property',
              propertyId: editingNote.propertyId,
              conversationId: null,
              kind: editingNote.payload.kind,
              content: editingNote.payload.content,
              createdAt: editingNote.createdAt,
              updatedAt: editingNote.updatedAt,
            },
          }
        : null,
    [editingNote]
  );

  const handleNoteSave = async (save: MemoryDialogSave) => {
    if (!editingNote || save.mode !== 'edit') return false;
    const ok = await approve(editingNote, { content: save.content, kind: save.kind });
    if (ok) setEditingNote(null);
    return ok;
  };

  const openEdit = (decision: Decision) =>
    decision.actionType === 'memory.remember' ? setEditingNote(decision) : setEditing(decision);

  const handleDecline = async (decision: Decision, reason: DeclineReason, note: string) => {
    const ok = await run(
      decision,
      { action: 'decline', suggestionId: decision.id, reason, note: note || undefined },
      'Declined'
    );
    if (ok) setDeclining(null);
    return ok;
  };

  const handleRevise = async (decision: Decision, instruction: string) => {
    const ok = await run(
      decision,
      { action: 'revise', suggestionId: decision.id, instruction },
      'Draft updated'
    );
    if (ok) setRevising(null);
    return ok;
  };

  const handleUndo = (decision: Decision) =>
    void run(decision, { action: 'undo', suggestionId: decision.id }, 'Undone');

  return (
    <div className="space-y-3">
      <SegmentedControl
        value={filter}
        onChange={onFilterChange}
        options={DECISION_FILTER_OPTIONS}
        size="primary"
        aria-label="Decisions"
      />

      {query.isLoading && !query.data ? (
        <DecisionsListSkeleton />
      ) : query.isError && !query.data ? (
        <div className="surface-card flex flex-col items-center justify-center gap-3 px-4 py-8 text-center sm:py-14">
          <div className="icon-well-sm bg-destructive/10 inline-flex items-center justify-center">
            <AlertCircle className="text-destructive size-[18px]" aria-hidden />
          </div>
          <p className="text-section-title text-foreground font-bold">Could not load decisions</p>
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
              className="text-primary inline-flex min-h-[44px] items-center text-sm font-semibold"
            >
              {agentsEnabled ? 'AI agent settings' : 'Turn on in settings'}
            </Link>
          ) : null}
        </div>
      ) : (
        <ul className="space-y-3">
          {rows.map((decision) => (
            <li key={decision.id}>
              <DecisionCard
                decision={decision}
                propertyName={propertyName?.(decision) ?? null}
                threadHref={decision.can.openChat ? threadHref(decision) : null}
                canDecide={decision.can.decide}
                canUndoAction={decision.can.undo}
                busy={busyId === decision.id}
                onApprove={(d) => void approve(d)}
                onEdit={openEdit}
                onRevise={setRevising}
                onDecline={setDeclining}
                onUndo={handleUndo}
              />
            </li>
          ))}
        </ul>
      )}

      <DecisionEditDialog
        key={editing ? `edit-${editing.id}-${editing.payloadVersion}` : 'edit-closed'}
        decision={editing}
        onOpenChange={(open) => (open ? null : setEditing(null))}
        onApprove={handleEditApprove}
        saving={!!editing && busyId === editing.id}
      />
      <AgentMemoryDialog
        target={noteTarget}
        properties={[]}
        scopeLabel={() => (editingNote ? (propertyName?.(editingNote) ?? 'This property') : '')}
        saving={!!editingNote && busyId === editingNote.id}
        onOpenChange={(open) => (open ? null : setEditingNote(null))}
        onSave={handleNoteSave}
      />
      <DecisionDeclineDialog
        key={declining ? `decline-${declining.id}` : 'decline-closed'}
        decision={declining}
        onOpenChange={(open) => (open ? null : setDeclining(null))}
        onDecline={handleDecline}
        saving={!!declining && busyId === declining.id}
      />
      <DecisionReviseDialog
        key={revising ? `revise-${revising.id}` : 'revise-closed'}
        decision={revising}
        onOpenChange={(open) => (open ? null : setRevising(null))}
        onRevise={handleRevise}
        saving={!!revising && busyId === revising.id}
      />
    </div>
  );
}
