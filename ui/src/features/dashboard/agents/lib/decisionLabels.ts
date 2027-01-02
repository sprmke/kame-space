import type {
  AutonomyMode,
  Decision,
  DecisionCertainty,
  DecisionFilter,
  DecisionPriority,
  DecisionStatus,
  DeclineReason,
} from '@/features/dashboard/agents/lib/agentDecisionsApi';

export const DECISIONS_TITLE = 'Decisions';

export const DECISION_FILTER_OPTIONS: { value: DecisionFilter; label: string }[] = [
  { value: 'pending', label: 'To review' },
  { value: 'done', label: 'Done' },
  { value: 'declined', label: 'Declined' },
];

export const PRIORITY_LABEL: Record<DecisionPriority, string> = {
  urgent: 'Urgent',
  high: 'High',
  normal: 'Normal',
  low: 'Low',
};

export const PRIORITY_OPTIONS = (['urgent', 'high', 'normal', 'low'] as const).map((value) => ({
  value,
  label: PRIORITY_LABEL[value],
}));

export const CERTAINTY_LABEL: Record<DecisionCertainty, string> = {
  clear: 'Clear',
  likely: 'Likely',
  unsure: 'Check this',
};

const DECLINE_REASON_OPTIONS: { value: DeclineReason; label: string }[] = [
  { value: 'not_an_issue', label: 'Not an issue' },
  { value: 'already_handled', label: 'Already handled' },
  { value: 'duplicate', label: 'Duplicate' },
  { value: 'wrong_details', label: 'Wrong details' },
  { value: 'other', label: 'Other' },
];

const NOTE_DECLINE_REASON_OPTIONS: { value: DeclineReason; label: string }[] = [
  { value: 'not_an_issue', label: 'Not needed' },
  { value: 'duplicate', label: 'Already saved' },
  { value: 'wrong_details', label: 'Not true' },
  { value: 'other', label: 'Other' },
];

export function declineReasonOptions(
  actionType: Decision['actionType'] | undefined
): { value: DeclineReason; label: string }[] {
  return actionType === 'memory.remember' ? NOTE_DECLINE_REASON_OPTIONS : DECLINE_REASON_OPTIONS;
}

export const AUTONOMY_OPTIONS: { value: AutonomyMode; label: string }[] = [
  { value: 'off', label: 'Off' },
  { value: 'suggest', label: 'Ask me' },
  { value: 'auto', label: 'Do it automatically' },
];

export const MAINTENANCE_CATEGORY_OPTIONS = [
  'Plumbing',
  'Electrical',
  'Aircon',
  'Appliance',
  'Cleaning',
  'Pest Control',
  'Repairs',
  'Safety',
  'Amenities',
  'Supplies',
  'Utilities',
  'Other',
] as const;

const STATUS_LABEL: Partial<Record<DecisionStatus, string>> = {
  executing: 'Working on it',
  executed: 'Approved',
  auto_executed: 'Done by AI',
  declined: 'Declined',
  expired: 'Expired',
  failed: 'Failed',
  superseded: 'No longer needed',
  undone: 'Undone',
};

export function decisionStatusLabel(status: DecisionStatus): string | null {
  return STATUS_LABEL[status] ?? null;
}

export function priorityBadgeClass(priority: DecisionPriority): string {
  switch (priority) {
    case 'urgent':
      return 'border-destructive/30 bg-destructive/5 text-destructive-strong';
    case 'high':
      return 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300';
    default:
      return 'border-border bg-muted/60 text-muted-foreground';
  }
}

export function canUndo(decision: Decision, now = Date.now()): boolean {
  return (
    (decision.status === 'executed' || decision.status === 'auto_executed') &&
    !!decision.undoUntil &&
    new Date(decision.undoUntil).getTime() > now
  );
}

/** What the host reads about the guest update after deciding; null when none was asked for. */
export function guestNoteOutcomeLabel(decision: Decision): string | null {
  switch (decision.result?.guest_note) {
    case 'sent':
      return 'Guest updated';
    case 'failed':
      return 'Guest update did not send';
    case 'no_permission':
    case 'no_conversation':
      return 'Guest not updated';
    default:
      return null;
  }
}

/** The guest chat a decision came from, for the "Open chat" link. Notes have none. */
export function decisionConversationId(decision: Decision): string | null {
  return decision.actionType === 'maintenance.create_item'
    ? (decision.payload.conversation_id ?? null)
    : null;
}
