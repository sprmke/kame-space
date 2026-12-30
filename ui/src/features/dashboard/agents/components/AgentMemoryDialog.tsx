import { useEffect, useState } from 'react';

import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import { Loader2 } from 'lucide-react';

import { ChoicePicker } from '@/features/dashboard/agents/components/ChoicePicker';
import {
  AGENT_MEMORY_MAX_LENGTH,
  AGENT_MEMORY_MIN_LENGTH,
  clampMemory,
  memoryLength,
  type AgentMemoryKind,
  type NewAgentMemory,
} from '@/features/dashboard/agents/lib/agentMemoriesApi';
import {
  ALL_PROPERTIES_SCOPE,
  isMemoryKind,
  MEMORY_KIND_OPTIONS,
} from '@/features/dashboard/agents/lib/memoryLabels';

import { AdminDialogShell } from '@/components/AdminDialogShell';
import { UnsavedChangesDialog } from '@/components/forms/UnsavedChangesDialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { useConnectivity } from '@/hooks/useConnectivity';
import { useGuardedClose } from '@/hooks/useGuardedClose';
import { cn } from '@/lib/utils';

/** Edit carries what the sheet shows, so a saved note and a proposed one open the same way. */
export type MemoryDialogTarget =
  | { mode: 'new' }
  | { mode: 'edit'; id: string; content: string; kind: AgentMemoryKind; appliesToLabel: string };

export type MemoryDialogSave =
  | { mode: 'new'; input: NewAgentMemory }
  | { mode: 'edit'; id: string; content: string; kind: AgentMemoryKind };

type Props = {
  target: MemoryDialogTarget | null;
  /** Choices for Applies to when adding a note. */
  properties?: { id: string; name: string }[];
  saving: boolean;
  onOpenChange: (open: boolean) => void;
  onSave: (save: MemoryDialogSave) => Promise<boolean>;
};

type Draft = { content: string; kind: AgentMemoryKind; appliesTo: string };

function initialDraft(target: MemoryDialogTarget | null): Draft {
  if (target?.mode === 'edit') {
    return {
      content: target.content,
      kind: target.kind,
      appliesTo: ALL_PROPERTIES_SCOPE,
    };
  }
  return { content: '', kind: 'fact', appliesTo: ALL_PROPERTIES_SCOPE };
}

export function AgentMemoryDialog({
  target,
  properties = [],
  saving,
  onOpenChange,
  onSave,
}: Props) {
  const { connected } = useConnectivity();
  const open = !!target;
  const [shown, setShown] = useState(target);
  const [draft, setDraft] = useState<Draft>(() => initialDraft(target));
  const [baseline, setBaseline] = useState<Draft>(() => initialDraft(target));

  useEffect(() => {
    if (!target) return;
    const next = initialDraft(target);
    setShown(target);
    setDraft(next);
    setBaseline(next);
  }, [target]);

  const view = target ?? shown;

  const trimmed = draft.content.replace(/\s+/g, ' ').trim();
  const valid = memoryLength(trimmed) >= AGENT_MEMORY_MIN_LENGTH;
  const dirty =
    trimmed !== baseline.content ||
    draft.kind !== baseline.kind ||
    draft.appliesTo !== baseline.appliesTo;

  const handleSave = async (): Promise<boolean> => {
    if (!target || !valid || saving) return false;
    if (target.mode === 'edit') {
      return onSave({ mode: 'edit', id: target.id, content: trimmed, kind: draft.kind });
    }
    const allProperties = draft.appliesTo === ALL_PROPERTIES_SCOPE;
    return onSave({
      mode: 'new',
      input: {
        scope: allProperties ? 'organization' : 'property',
        propertyId: allProperties ? null : draft.appliesTo,
        kind: draft.kind,
        content: trimmed,
      },
    });
  };

  const {
    onOpenChange: guardedOpenChange,
    requestClose,
    dialogProps,
  } = useGuardedClose({
    open,
    onOpenChange,
    isDirty: dirty,
    onSave: handleSave,
    onDiscard: () => setDraft(baseline),
  });

  const scopeOptions = [
    { value: ALL_PROPERTIES_SCOPE, label: 'All properties' },
    ...properties.map((p) => ({ value: p.id, label: p.name })),
  ];

  return (
    <>
      <AdminDialogShell
        open={open}
        onOpenChange={(next) => {
          if (!saving) guardedOpenChange(next);
        }}
        title={view?.mode === 'edit' ? 'Edit note' : 'Add note'}
        sizeClassName="max-w-[min(calc(100vw-1.5rem),32rem)] sm:max-w-[32rem]"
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
              disabled={saving || !connected || !valid || (view?.mode === 'edit' && !dirty)}
              onClick={() => void handleSave()}
            >
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  <span className="sr-only">Saving</span>
                </>
              ) : (
                'Save note'
              )}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="agent-memory-content">Note</Label>
            <Textarea
              id="agent-memory-content"
              value={draft.content}
              rows={4}
              disabled={saving}
              aria-describedby="agent-memory-content-help"
              placeholder="Our plumber is Mang Jun. Call him first for leaks."
              onChange={(e) => {
                const content = clampMemory(e.target.value);
                setDraft((d) => ({ ...d, content }));
              }}
            />
            <div
              id="agent-memory-content-help"
              className="text-muted-foreground flex justify-between gap-2 text-xs"
            >
              <span>
                {trimmed.length > 0 && !valid
                  ? `At least ${AGENT_MEMORY_MIN_LENGTH} characters`
                  : ''}
              </span>
              <span className="tabular-nums">
                {memoryLength(draft.content)}/{AGENT_MEMORY_MAX_LENGTH}
              </span>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label id="agent-memory-kind-label">Type</Label>
            <RadioGroup
              aria-labelledby="agent-memory-kind-label"
              value={draft.kind}
              disabled={saving}
              onValueChange={(value) => {
                if (isMemoryKind(value)) setDraft((d) => ({ ...d, kind: value }));
              }}
              className="flex flex-wrap gap-2"
            >
              {MEMORY_KIND_OPTIONS.map((option) => (
                <RadioGroupPrimitive.Item
                  key={option.value}
                  value={option.value}
                  className={cn(
                    "relative h-9 rounded-full border px-3.5 text-sm font-medium transition-colors before:absolute before:-inset-y-1 before:inset-x-0 before:content-['']",
                    'focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-2',
                    'border-border bg-card text-foreground hover:bg-muted',
                    'data-[state=checked]:border-primary-strong data-[state=checked]:bg-primary-strong data-[state=checked]:text-primary-foreground'
                  )}
                >
                  {option.label}
                </RadioGroupPrimitive.Item>
              ))}
            </RadioGroup>
          </div>

          <div className="space-y-1.5">
            {view?.mode === 'edit' ? (
              <>
                <p className="text-foreground text-sm font-medium leading-snug">Applies to</p>
                <p className="text-foreground text-sm">{view.appliesToLabel}</p>
              </>
            ) : (
              <>
                <Label htmlFor="agent-memory-scope">Applies to</Label>
                <ChoicePicker
                  id="agent-memory-scope"
                  label="Applies to"
                  value={draft.appliesTo}
                  options={scopeOptions}
                  disabled={saving}
                  triggerClassName="w-full"
                  onChange={(appliesTo) => setDraft((d) => ({ ...d, appliesTo }))}
                />
              </>
            )}
          </div>
        </div>
      </AdminDialogShell>
      <UnsavedChangesDialog {...dialogProps} />
    </>
  );
}
