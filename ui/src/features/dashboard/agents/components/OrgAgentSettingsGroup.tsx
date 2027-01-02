import * as React from 'react';

import { Sparkles } from 'lucide-react';
import { toast } from 'sonner';

import { ChoicePicker } from '@/features/dashboard/agents/components/ChoicePicker';
import {
  useAgentSettings,
  useUpdateAgentSettings,
} from '@/features/dashboard/agents/hooks/useAgentSettings';
import type {
  AgentActionType,
  AgentSettings,
  AutonomyMode,
} from '@/features/dashboard/agents/lib/agentDecisionsApi';
import { AUTONOMY_OPTIONS } from '@/features/dashboard/agents/lib/decisionLabels';
import {
  AiSettingsFeatureGroup,
  AiSettingsStatusNote,
  AiSettingsToggleRow,
  AiSettingsUsageStat,
} from '@/features/dashboard/org/components/settings/AiSettingsChrome';
import { useAdminLayoutSuppressFab } from '@/features/dashboard/bookings/lib/adminLayoutFillMain';
import type { EdgeCallError } from '@/features/dashboard/org/lib/edgeClient';
import { useOrgSlugParam } from '@/features/dashboard/org/lib/adminApiScope';
import {
  AI_SETTINGS_AGENTS_GROUP_TITLE,
  AI_SETTINGS_AGENTS_TOGGLE_LABEL,
} from '@/features/dashboard/org/lib/aiSettingsLabels';
import { PlanGatedText } from '@/features/dashboard/plans/components/PlanUpgradeLink';

import { NeedsConnectionHint } from '@/components/pwa/NeedsConnectionHint';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { useConnectivity } from '@/hooks/useConnectivity';
import { useIsBelowLg } from '@/hooks/useMediaQuery';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { friendlyToastError } from '@/lib/feedback/toastMessages';

type Draft = Pick<AgentSettings, 'enabled' | 'autonomy' | 'notifyGuest' | 'disabledPropertyIds'>;

const ACTION_LABEL: Record<AgentActionType, string> = {
  'maintenance.create_item': 'Maintenance items from guest reports',
  'memory.remember': 'Notes from what you tell the AI',
};

function toDraft(settings: AgentSettings): Draft {
  return {
    enabled: settings.enabled,
    autonomy: { ...settings.autonomy },
    notifyGuest: settings.notifyGuest,
    disabledPropertyIds: [...settings.disabledPropertyIds],
  };
}

/** Only the fields, and the actions, that differ from what was loaded. */
function changesOf(draft: Draft, base: Draft): Partial<Draft> {
  const changes: Partial<Draft> = {};
  if (draft.enabled !== base.enabled) changes.enabled = draft.enabled;
  if (draft.notifyGuest !== base.notifyGuest) changes.notifyGuest = draft.notifyGuest;
  const modes = Object.entries(draft.autonomy).filter(
    ([type, mode]) => base.autonomy[type as AgentActionType] !== mode
  );
  if (modes.length > 0) changes.autonomy = Object.fromEntries(modes);
  const ids = (list: string[]) => [...list].sort().join();
  if (ids(draft.disabledPropertyIds) !== ids(base.disabledPropertyIds)) {
    changes.disabledPropertyIds = draft.disabledPropertyIds;
  }
  return changes;
}

/** This person's edits on top of settings someone else saved in between. */
function rebase(draft: Draft, base: Draft, latest: Draft): Draft {
  const changes = changesOf(draft, base);
  const kept = latest.disabledPropertyIds.filter(
    (id) => draft.disabledPropertyIds.includes(id) || !base.disabledPropertyIds.includes(id)
  );
  const added = draft.disabledPropertyIds.filter((id) => !base.disabledPropertyIds.includes(id));
  return {
    ...latest,
    ...changes,
    autonomy: { ...latest.autonomy, ...changes.autonomy },
    disabledPropertyIds: [...new Set([...kept, ...added])],
  };
}

type Props = {
  properties: { id: string; name: string }[];
  readOnly: boolean;
};

export function OrgAgentSettingsGroup({ properties, readOnly }: Props) {
  const orgSlug = useOrgSlugParam();
  const { data, isLoading, isError, refetch, isFetching } = useAgentSettings(orgSlug);
  const update = useUpdateAgentSettings(orgSlug);
  const [draft, setDraft] = React.useState<Draft | null>(null);
  /** The saved settings the draft started from; a save names this version. */
  const [baseline, setBaseline] = React.useState<AgentSettings | null>(null);
  const [loadedFor, setLoadedFor] = React.useState<string | null>(null);
  const { connected, reason: offlineReason } = useConnectivity();

  useAdminLayoutSuppressFab(useIsBelowLg());

  const changes = draft && baseline ? changesOf(draft, toDraft(baseline)) : {};
  const dirty = Object.keys(changes).length > 0;

  React.useEffect(() => {
    if (!data?.settings) return;
    // Newer settings replace what is on screen, but never an edit in progress.
    const current = loadedFor === orgSlug;
    if (current && (dirty || data.settings.updatedAt === baseline?.updatedAt)) return;
    setDraft(toDraft(data.settings));
    setBaseline(data.settings);
    setLoadedFor(orgSlug);
  }, [data, orgSlug, loadedFor, dirty, baseline]);

  const handleSave = async (): Promise<boolean> => {
    if (!draft || !baseline) return false;
    try {
      const { settings } = await update.mutateAsync({
        ...changes,
        expectedUpdatedAt: baseline.updatedAt,
      });
      setDraft(toDraft(settings));
      setBaseline(settings);
      toast.success('AI agent settings saved');
      return true;
    } catch (err) {
      toast.error(friendlyToastError(err, 'Could not save AI agent settings'));
      if ((err as EdgeCallError).code === 'stale') {
        const latest = (await refetch()).data?.settings;
        if (latest) {
          setDraft(rebase(draft, toDraft(baseline), toDraft(latest)));
          setBaseline(latest);
        }
      }
      return false;
    }
  };

  useUnsavedChangesGuard({ isDirty: dirty && !readOnly, onSave: handleSave });

  if (isError || (data && !data.settings)) {
    return (
      <AiSettingsFeatureGroup title={AI_SETTINGS_AGENTS_GROUP_TITLE} icon={Sparkles}>
        <AiSettingsStatusNote>Could not load AI agent settings.</AiSettingsStatusNote>
        <Button
          type="button"
          variant="outline"
          className="min-h-[44px] lg:min-h-10"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          Try again
        </Button>
      </AiSettingsFeatureGroup>
    );
  }
  if (isLoading || !data || !draft || loadedFor !== orgSlug) {
    return (
      <AiSettingsFeatureGroup title={AI_SETTINGS_AGENTS_GROUP_TITLE} icon={Sparkles}>
        <div className="border-border/50 bg-muted/20 flex min-h-[44px] items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
          <span className="text-foreground text-sm font-medium leading-snug">
            {AI_SETTINGS_AGENTS_TOGGLE_LABEL}
          </span>
          <Skeleton className="h-6 w-11 rounded-full" aria-hidden />
        </div>
        <div className="space-y-4">
          {Object.entries(ACTION_LABEL).map(([type, label]) => (
            <div
              key={type}
              className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between"
            >
              <span className="text-foreground text-sm font-medium">{label}</span>
              <Skeleton className="h-11 w-full rounded-md lg:h-10 lg:w-44" aria-hidden />
            </div>
          ))}
        </div>
      </AiSettingsFeatureGroup>
    );
  }

  const planLocked = !data.planEligible;
  const edit = (patch: Partial<Draft>) =>
    setDraft((current) => (current ? { ...current, ...patch } : current));

  return (
    <AiSettingsFeatureGroup title={AI_SETTINGS_AGENTS_GROUP_TITLE} icon={Sparkles}>
      {planLocked ? (
        <AiSettingsStatusNote>
          <PlanGatedText text="Not included in your plan. Upgrade" feature="aiDashboardAssistant" />
        </AiSettingsStatusNote>
      ) : null}

      <AiSettingsToggleRow
        id="org-ai-agents-enabled"
        label={AI_SETTINGS_AGENTS_TOGGLE_LABEL}
        checked={draft.enabled}
        disabled={readOnly || (planLocked && !draft.enabled)}
        onCheckedChange={(enabled) => edit({ enabled })}
      />

      {draft.enabled ? (
        <div className="space-y-4">
          {data.actions.map((action) => {
            const mode: AutonomyMode = draft.autonomy[action.type] ?? 'suggest';
            const stats = data.stats[action.type];
            const options = action.autoAllowed
              ? AUTONOMY_OPTIONS
              : AUTONOMY_OPTIONS.filter((o) => o.value !== 'auto');
            return (
              <div key={action.type} className="space-y-2">
                <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                  <label
                    htmlFor={`agent-autonomy-${action.type}`}
                    className="text-foreground text-sm font-medium"
                  >
                    {ACTION_LABEL[action.type] ?? action.label}
                  </label>
                  <ChoicePicker
                    id={`agent-autonomy-${action.type}`}
                    label={ACTION_LABEL[action.type] ?? action.label}
                    value={mode}
                    options={options}
                    disabled={readOnly}
                    onChange={(value) =>
                      edit({ autonomy: { ...draft.autonomy, [action.type]: value } })
                    }
                  />
                </div>
                {stats && stats.prepared > 0 ? (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <AiSettingsUsageStat label="Prepared" value={String(stats.prepared)} />
                    <AiSettingsUsageStat
                      label="Approved as is"
                      value={String(stats.approvedUnchanged)}
                    />
                    <AiSettingsUsageStat label="Edited" value={String(stats.approvedEdited)} />
                    <AiSettingsUsageStat label="Declined" value={String(stats.declined)} />
                  </div>
                ) : null}
                {stats?.canPromote && mode === 'suggest' && action.autoAllowed ? (
                  <AiSettingsStatusNote>
                    You approve most of these as is. You can let AI do them automatically.
                  </AiSettingsStatusNote>
                ) : null}
              </div>
            );
          })}

          <label className="flex min-h-[44px] items-center gap-2 text-sm">
            <Checkbox
              checked={draft.notifyGuest}
              disabled={readOnly}
              onCheckedChange={(checked) => edit({ notifyGuest: checked === true })}
            />
            Let guests know when you approve a fix
          </label>

          {properties.length > 1 ? (
            <div className="space-y-2">
              <p className="text-muted-foreground text-xs font-medium">
                Turn off on specific properties
              </p>
              <div
                className="border-border/60 max-h-72 space-y-0.5 overflow-y-auto overscroll-contain rounded-lg border p-1.5"
                role="group"
                aria-label="Properties without AI agents"
              >
                {properties.map((property) => (
                  <label
                    key={property.id}
                    className="flex min-h-[44px] items-center gap-2 rounded-md px-2 text-sm"
                  >
                    <Checkbox
                      checked={draft.disabledPropertyIds.includes(property.id)}
                      disabled={readOnly}
                      onCheckedChange={(checked) =>
                        edit({
                          disabledPropertyIds: checked
                            ? [...draft.disabledPropertyIds, property.id]
                            : draft.disabledPropertyIds.filter((id) => id !== property.id),
                        })
                      }
                      aria-label={`Turn off AI agents on ${property.name}`}
                    />
                    {property.name}
                  </label>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {dirty && !readOnly ? (
        <div className="space-y-2">
          <NeedsConnectionHint reason={offlineReason} />
          <Button
            type="button"
            className="min-h-[44px]"
            disabled={update.isPending || !connected}
            onClick={() => void handleSave()}
          >
            {update.isPending ? 'Saving…' : 'Save AI agent settings'}
          </Button>
        </div>
      ) : null}
    </AiSettingsFeatureGroup>
  );
}
