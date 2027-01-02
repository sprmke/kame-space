import * as React from 'react';

import { BookMarked, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import {
  AgentMemoryDialog,
  type MemoryDialogSave,
  type MemoryDialogTarget,
} from '@/features/dashboard/agents/components/AgentMemoryDialog';
import {
  useAgentMemories,
  useAgentMemoryMutation,
} from '@/features/dashboard/agents/hooks/useAgentMemories';
import { useAgentSettings } from '@/features/dashboard/agents/hooks/useAgentSettings';
import type { AgentMemory } from '@/features/dashboard/agents/lib/agentMemoriesApi';
import { MEMORY_KIND_LABEL } from '@/features/dashboard/agents/lib/memoryLabels';
import {
  AiSettingsFeatureGroup,
  AiSettingsStatusNote,
} from '@/features/dashboard/org/components/settings/AiSettingsChrome';
import { useOrgSlugParam } from '@/features/dashboard/org/lib/adminApiScope';
import { AI_SETTINGS_MEMORY_GROUP_TITLE } from '@/features/dashboard/org/lib/aiSettingsLabels';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button, buttonVariants } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useConnectivity } from '@/hooks/useConnectivity';
import { friendlyToastError } from '@/lib/feedback/toastMessages';
import { cn } from '@/lib/utils';

type Props = {
  properties: { id: string; name: string }[];
};

type Section = {
  key: string;
  title: string;
  propertyName: string;
  propertyId: string;
  memories: AgentMemory[];
};

/** All properties first, then each property by name with its guests right after it. */
function sectionOrder(a: Section, b: Section): number {
  if (a.key === 'org' || b.key === 'org') return a.key === 'org' ? -1 : 1;
  return (
    a.propertyName.localeCompare(b.propertyName) ||
    a.propertyId.localeCompare(b.propertyId) ||
    a.key.localeCompare(b.key)
  );
}

function groupMemories(
  memories: AgentMemory[],
  propertyName: (id: string | null) => string
): Section[] {
  const sections = new Map<string, Section>();
  for (const memory of memories) {
    const name = memory.scope === 'organization' ? '' : propertyName(memory.propertyId);
    const key =
      memory.scope === 'organization'
        ? 'org'
        : `${memory.scope === 'property' ? 'p' : 'q'}:${memory.propertyId}`;
    const title =
      memory.scope === 'organization'
        ? 'All properties'
        : memory.scope === 'property'
          ? name
          : `Guests at ${name}`;
    const section = sections.get(key) ?? {
      key,
      title,
      propertyName: name,
      propertyId: memory.propertyId ?? '',
      memories: [],
    };
    section.memories.push(memory);
    sections.set(key, section);
  }
  return [...sections.values()].sort(sectionOrder);
}

export function AgentMemoriesGroup({ properties }: Props) {
  const orgSlug = useOrgSlugParam();
  const settings = useAgentSettings(orgSlug);
  const agentsOn = settings.data?.settings?.enabled === true;
  const { data, isLoading, isError, refetch, isFetching } = useAgentMemories(orgSlug, agentsOn);
  const mutation = useAgentMemoryMutation(orgSlug);
  const { connected } = useConnectivity();
  const [target, setTarget] = React.useState<MemoryDialogTarget | null>(null);
  const [removing, setRemoving] = React.useState<AgentMemory | null>(null);

  if (!agentsOn) return null;

  const propertyName = (id: string | null) =>
    properties.find((p) => p.id === id)?.name ?? 'A property';
  const scopeLabel = (memory: AgentMemory) =>
    memory.scope === 'organization'
      ? 'All properties'
      : memory.scope === 'property'
        ? propertyName(memory.propertyId)
        : `One guest at ${propertyName(memory.propertyId)}`;

  const canEdit = data?.canEdit === true && settings.data?.planEligible === true;
  const atLimit = data?.atLimit === true;
  const editable = new Set(data?.editablePropertyIds ?? []);
  const canEditNote = (memory: AgentMemory) =>
    canEdit && (memory.scope === 'organization' || editable.has(memory.propertyId ?? ''));

  const handleSave = async (save: MemoryDialogSave): Promise<boolean> => {
    try {
      if (save.mode === 'new') await mutation.mutateAsync({ kind: 'create', input: save.input });
      else {
        await mutation.mutateAsync({
          kind: 'update',
          id: save.id,
          patch: { content: save.content, kind: save.kind },
        });
      }
      toast.success('Note saved');
      setTarget(null);
      return true;
    } catch (err) {
      toast.error(friendlyToastError(err, 'Could not save the note'));
      return false;
    }
  };

  const handleRemove = async () => {
    if (!removing) return;
    try {
      await mutation.mutateAsync({ kind: 'archive', id: removing.id });
      toast.success('Note removed');
    } catch (err) {
      toast.error(friendlyToastError(err, 'Could not remove the note'));
    } finally {
      setRemoving(null);
    }
  };

  const addButton =
    canEdit && !atLimit ? (
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="settings-action gap-1.5"
        disabled={!connected}
        onClick={() => setTarget({ mode: 'new' })}
      >
        <Plus className="size-3.5" aria-hidden />
        Add note
      </Button>
    ) : null;

  return (
    <AiSettingsFeatureGroup
      title={AI_SETTINGS_MEMORY_GROUP_TITLE}
      icon={BookMarked}
      headerAction={addButton}
    >
      <AiSettingsStatusNote>
        The AI adds these notes to the decisions it prepares.
      </AiSettingsStatusNote>

      {isError ? (
        <div className="space-y-2">
          <AiSettingsStatusNote>Could not load notes.</AiSettingsStatusNote>
          <Button
            type="button"
            variant="outline"
            className="min-h-[44px] lg:min-h-10"
            disabled={isFetching}
            onClick={() => void refetch()}
          >
            Try again
          </Button>
        </div>
      ) : isLoading || !data ? (
        <div className="space-y-2" role="status" aria-busy="true">
          <span className="sr-only">Loading notes</span>
          <Skeleton className="h-4 w-24" aria-hidden />
          {[0, 1].map((row) => (
            <div
              key={row}
              className="border-border/60 space-y-1.5 rounded-lg border p-3"
              aria-hidden
            >
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-[22px] w-16 rounded-full" />
            </div>
          ))}
        </div>
      ) : data.memories.length === 0 ? (
        atLimit ? null : (
          <p className="text-muted-foreground text-sm">No notes yet</p>
        )
      ) : (
        <div className="space-y-4">
          {groupMemories(data.memories, propertyName).map((section) => (
            <section key={section.key} className="space-y-2" aria-label={section.title}>
              <h4 className="text-muted-foreground text-xs font-medium">{section.title}</h4>
              <ul className="space-y-2">
                {section.memories.map((memory) => (
                  <li
                    key={memory.id}
                    className="border-border/60 flex items-start gap-2 rounded-lg border p-3"
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-foreground whitespace-pre-line break-words text-sm">
                        {memory.content}
                      </p>
                      <Badge variant="outline">{MEMORY_KIND_LABEL[memory.kind]}</Badge>
                    </div>
                    {canEditNote(memory) ? (
                      <div className="flex shrink-0 gap-3">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="admin-overflow-trigger sm:before:content-['']"
                          aria-label="Edit note"
                          disabled={mutation.isPending || !connected}
                          onClick={() =>
                            setTarget({
                              mode: 'edit',
                              id: memory.id,
                              content: memory.content,
                              kind: memory.kind,
                              appliesToLabel: scopeLabel(memory),
                            })
                          }
                        >
                          <Pencil className="size-4" aria-hidden />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="admin-overflow-trigger sm:before:content-['']"
                          aria-label="Remove note"
                          disabled={mutation.isPending || !connected}
                          onClick={() => setRemoving(memory)}
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </Button>
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {atLimit && canEdit ? (
        <AiSettingsStatusNote>
          Your organization has {data.limit} notes.{' '}
          {data.memories.some(canEditNote)
            ? 'Remove one to add another.'
            : 'Ask an admin to remove one.'}
        </AiSettingsStatusNote>
      ) : null}

      <AgentMemoryDialog
        target={target}
        properties={properties.filter((p) => editable.has(p.id))}
        saving={mutation.isPending}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        onSave={handleSave}
      />

      <AlertDialog open={!!removing} onOpenChange={(open) => (open ? null : setRemoving(null))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove this note?</AlertDialogTitle>
            <AlertDialogDescription>The AI stops using it.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="min-h-[44px] lg:min-h-10">Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={cn(
                buttonVariants({ variant: 'destructive' }),
                '!bg-destructive-strong hover:!bg-destructive-strong/90 dark:!bg-destructive dark:hover:!bg-destructive/90 min-h-[44px] !bg-none lg:min-h-10'
              )}
              onClick={() => void handleRemove()}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AiSettingsFeatureGroup>
  );
}
