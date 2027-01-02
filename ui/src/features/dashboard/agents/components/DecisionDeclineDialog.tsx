import { useState } from 'react';

import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import { Loader2 } from 'lucide-react';

import type { Decision, DeclineReason } from '@/features/dashboard/agents/lib/agentDecisionsApi';
import { declineReasonOptions } from '@/features/dashboard/agents/lib/decisionLabels';

import { AdminDialogShell } from '@/components/AdminDialogShell';
import { UnsavedChangesDialog } from '@/components/forms/UnsavedChangesDialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { useConnectivity } from '@/hooks/useConnectivity';
import { useGuardedClose } from '@/hooks/useGuardedClose';
import { cn } from '@/lib/utils';

type Props = {
  decision: Decision | null;
  onOpenChange: (open: boolean) => void;
  onDecline: (decision: Decision, reason: DeclineReason, note: string) => Promise<boolean>;
  saving: boolean;
};

export function DecisionDeclineDialog({ decision, onOpenChange, onDecline, saving }: Props) {
  const { connected } = useConnectivity();
  const open = !!decision;
  const [reason, setReason] = useState<DeclineReason | null>(null);
  const [note, setNote] = useState('');

  const handleSave = async (): Promise<boolean> => {
    if (!decision || !reason) return false;
    return onDecline(decision, reason, note.trim());
  };

  const {
    onOpenChange: guardedOpenChange,
    requestClose,
    dialogProps,
  } = useGuardedClose({
    open,
    onOpenChange,
    isDirty: reason !== null || note.trim().length > 0,
    onSave: handleSave,
    onDiscard: () => {
      setReason(null);
      setNote('');
    },
  });

  return (
    <>
      <AdminDialogShell
        open={open}
        onOpenChange={guardedOpenChange}
        title="Decline"
        sizeClassName="max-w-[min(calc(100vw-1.5rem),28rem)] sm:max-w-[28rem]"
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
              disabled={saving || !connected || !reason}
              onClick={() => void handleSave()}
            >
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  <span className="sr-only">Saving</span>
                </>
              ) : (
                'Decline'
              )}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <RadioGroup
            aria-label="Reason"
            value={reason ?? ''}
            onValueChange={(value) => setReason(value as DeclineReason)}
            className="flex flex-wrap gap-2"
          >
            {declineReasonOptions(decision?.actionType).map((option) => (
              <RadioGroupPrimitive.Item
                key={option.value}
                value={option.value}
                className={cn(
                  'min-h-[44px] rounded-full border px-3.5 text-sm font-medium transition-colors',
                  'focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-2',
                  'border-border bg-card text-foreground hover:bg-muted',
                  'data-[state=checked]:border-primary-strong data-[state=checked]:bg-primary-strong data-[state=checked]:text-primary-foreground'
                )}
              >
                {option.label}
              </RadioGroupPrimitive.Item>
            ))}
          </RadioGroup>
          <div className="space-y-1.5">
            <Label htmlFor="decision-decline-note">Note (optional)</Label>
            <Textarea
              id="decision-decline-note"
              value={note}
              maxLength={500}
              rows={3}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>
      </AdminDialogShell>
      <UnsavedChangesDialog {...dialogProps} />
    </>
  );
}
