import { useState } from 'react';

import { Loader2 } from 'lucide-react';

import type {
  MaintenanceDecision,
  DecisionPriority,
  MaintenanceDecisionPayload,
  ShownApproval,
} from '@/features/dashboard/agents/lib/agentDecisionsApi';
import {
  MAINTENANCE_CATEGORY_OPTIONS,
  PRIORITY_OPTIONS,
} from '@/features/dashboard/agents/lib/decisionLabels';
import { maintenanceGuestNote } from '@/features/dashboard/agents/lib/guestNote';

import { AdminDialogShell } from '@/components/AdminDialogShell';
import { UnsavedChangesDialog } from '@/components/forms/UnsavedChangesDialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { IsoDateInput } from '@/components/ui/iso-date-input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useConnectivity } from '@/hooks/useConnectivity';
import { useGuardedClose } from '@/hooks/useGuardedClose';
import { manilaTodayIso } from '@/lib/date/manilaPeriod';

type Props = {
  decision: MaintenanceDecision | null;
  onOpenChange: (open: boolean) => void;
  /** Resolves true when the approval went through. */
  onApprove: (
    decision: MaintenanceDecision,
    payload: MaintenanceDecisionPayload,
    shown: ShownApproval
  ) => Promise<boolean>;
  saving: boolean;
};

function samePayload(a: MaintenanceDecisionPayload, b: MaintenanceDecisionPayload): boolean {
  return (
    a.label === b.label &&
    a.category === b.category &&
    a.priority === b.priority &&
    a.scheduled_on === b.scheduled_on &&
    (a.notes ?? '') === (b.notes ?? '') &&
    !!a.notify_guest === !!b.notify_guest
  );
}

export function DecisionEditDialog({ decision, onOpenChange, onApprove, saving }: Props) {
  const { connected } = useConnectivity();
  const open = !!decision;
  const [draft, setDraft] = useState<MaintenanceDecisionPayload | null>(() =>
    decision ? { ...decision.payload } : null
  );

  const baseline = decision?.payload ?? null;
  const isDirty = !!draft && !!baseline && !samePayload(draft, baseline);
  const today = manilaTodayIso();
  const validDate =
    !!draft && /^\d{4}-\d{2}-\d{2}$/.test(draft.scheduled_on) && draft.scheduled_on >= today;
  const valid = !!draft && draft.label.trim().length >= 2 && validDate;
  const canMessageGuest = !!draft?.conversation_id && !!decision?.can.messageGuest;
  /** The message that goes out: always built from the date and today, never typed. */
  const guestNote =
    draft && canMessageGuest && draft.notify_guest && validDate
      ? maintenanceGuestNote(draft.scheduled_on, today)
      : null;

  const handleSave = async (): Promise<boolean> => {
    if (!decision || !draft || !valid) return false;
    return onApprove(
      decision,
      {
        ...draft,
        label: draft.label.trim(),
        notes: draft.notes?.trim() || null,
        ...(guestNote ? { guest_note: guestNote } : {}),
      },
      { scheduled_on: draft.scheduled_on, guest_note: guestNote }
    );
  };

  const {
    onOpenChange: guardedOpenChange,
    requestClose,
    dialogProps,
  } = useGuardedClose({
    open,
    onOpenChange,
    isDirty,
    onSave: handleSave,
    onDiscard: () => setDraft(baseline ? { ...baseline } : null),
  });

  const update = (patch: Partial<MaintenanceDecisionPayload>) =>
    setDraft((current) => (current ? { ...current, ...patch } : current));

  return (
    <>
      <AdminDialogShell
        open={open}
        onOpenChange={guardedOpenChange}
        title="Edit before approving"
        sizeClassName="max-w-[min(calc(100vw-1.5rem),32rem)] sm:max-w-[32rem]"
        heightClassName="max-h-[min(92dvh,44rem)]"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              className="min-h-[44px] lg:min-h-10"
              disabled={saving}
              onClick={requestClose}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="min-h-[44px] lg:min-h-10"
              disabled={saving || !connected || !valid}
              onClick={() => void handleSave()}
            >
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  <span className="sr-only">Saving</span>
                </>
              ) : (
                'Approve with changes'
              )}
            </Button>
          </>
        }
      >
        {draft ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="decision-edit-label">Task</Label>
              <Input
                id="decision-edit-label"
                value={draft.label}
                maxLength={120}
                onChange={(e) => update({ label: e.target.value })}
                className="h-11 lg:h-10"
              />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="decision-edit-category">Category</Label>
                <Select
                  value={draft.category}
                  onValueChange={(value) => update({ category: value })}
                >
                  <SelectTrigger
                    id="decision-edit-category"
                    className="h-10 min-h-[44px] lg:min-h-10"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-[104]">
                    {MAINTENANCE_CATEGORY_OPTIONS.map((option) => (
                      <SelectItem key={option} value={option} className="min-h-[44px] lg:min-h-0">
                        {option}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="decision-edit-priority">Priority</Label>
                <Select
                  value={draft.priority}
                  onValueChange={(value) => update({ priority: value as DecisionPriority })}
                >
                  <SelectTrigger
                    id="decision-edit-priority"
                    className="h-10 min-h-[44px] lg:min-h-10"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="z-[104]">
                    {PRIORITY_OPTIONS.map((option) => (
                      <SelectItem
                        key={option.value}
                        value={option.value}
                        className="min-h-[44px] lg:min-h-0"
                      >
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="decision-edit-date">Date</Label>
              <IsoDateInput
                id="decision-edit-date"
                value={draft.scheduled_on}
                min={today}
                className="h-11 lg:h-10"
                onChange={(e) => update({ scheduled_on: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="decision-edit-notes">Notes</Label>
              <Textarea
                id="decision-edit-notes"
                value={draft.notes ?? ''}
                maxLength={2000}
                rows={3}
                onChange={(e) => update({ notes: e.target.value })}
              />
            </div>
            {canMessageGuest ? (
              <label className="flex min-h-[44px] items-center gap-2 text-sm">
                <Checkbox
                  checked={!!draft.notify_guest}
                  onCheckedChange={(checked) => update({ notify_guest: checked === true })}
                />
                Let the guest know
              </label>
            ) : null}
            {guestNote ? (
              <p
                className="border-border bg-muted/30 text-foreground rounded-lg border-l-2 px-3 py-2 text-sm"
                aria-live="polite"
              >
                {guestNote}
              </p>
            ) : null}
          </div>
        ) : null}
      </AdminDialogShell>
      <UnsavedChangesDialog {...dialogProps} />
    </>
  );
}
