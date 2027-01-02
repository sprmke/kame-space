import { useState } from 'react';

import { Loader2 } from 'lucide-react';

import type { Decision } from '@/features/dashboard/agents/lib/agentDecisionsApi';

import { AdminDialogShell } from '@/components/AdminDialogShell';
import { UnsavedChangesDialog } from '@/components/forms/UnsavedChangesDialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useConnectivity } from '@/hooks/useConnectivity';
import { useGuardedClose } from '@/hooks/useGuardedClose';

const MAX_INSTRUCTION = 500;

type Props = {
  decision: Decision | null;
  onOpenChange: (open: boolean) => void;
  onRevise: (decision: Decision, instruction: string) => Promise<boolean>;
  saving: boolean;
};

export function DecisionReviseDialog({ decision, onOpenChange, onRevise, saving }: Props) {
  const { connected } = useConnectivity();
  const open = !!decision;
  const [instruction, setInstruction] = useState('');
  const trimmed = instruction.trim();

  const handleSave = async (): Promise<boolean> => {
    if (!decision || trimmed.length < 2) return false;
    const ok = await onRevise(decision, trimmed);
    if (ok) setInstruction('');
    return ok;
  };

  const {
    onOpenChange: guardedOpenChange,
    requestClose,
    dialogProps,
  } = useGuardedClose({
    open,
    onOpenChange,
    isDirty: trimmed.length > 0,
    onSave: handleSave,
    onDiscard: () => setInstruction(''),
  });

  return (
    <>
      <AdminDialogShell
        open={open}
        onOpenChange={guardedOpenChange}
        title="Tell AI what to change"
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
              disabled={saving || !connected || trimmed.length < 2}
              onClick={() => void handleSave()}
            >
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  <span className="sr-only">Saving</span>
                </>
              ) : (
                'Update draft'
              )}
            </Button>
          </>
        }
      >
        <div className="space-y-1.5">
          <Label htmlFor="decision-revise-instruction">What should change?</Label>
          <Textarea
            id="decision-revise-instruction"
            value={instruction}
            maxLength={MAX_INSTRUCTION}
            rows={4}
            placeholder="Move it to Monday and make it high priority"
            onChange={(e) => setInstruction(e.target.value)}
          />
          <p className="text-muted-foreground text-xs">
            The draft updates and still waits for your approval.
          </p>
        </div>
      </AdminDialogShell>
      <UnsavedChangesDialog {...dialogProps} />
    </>
  );
}
