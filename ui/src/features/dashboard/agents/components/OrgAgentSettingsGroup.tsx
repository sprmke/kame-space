import * as React from 'react';

import { Sparkles } from 'lucide-react';
import { toast } from 'sonner';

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
import { useOrgSlugParam } from '@/features/dashboard/org/lib/adminApiScope';
import {
  AI_SETTINGS_AGENTS_GROUP_TITLE,
  AI_SETTINGS_AGENTS_TOGGLE_LABEL,
} from '@/features/dashboard/org/lib/aiSettingsLabels';
import { PlanGatedText } from '@/features/dashboard/plans/components/PlanUpgradeLink';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useUnsavedChangesGuard } from '@/hooks/useUnsavedChangesGuard';
import { friendlyToastError } from '@/lib/feedback/toastMessages';

type Draft = Pick<AgentSettings, 'enabled' | 'autonomy' | 'notifyGuest' | 'disabledPropertyIds'>;

const ACTION_LABEL: Record<AgentActionType, string> = {
  'maintenance.create_item': 'Maintenance items from guest reports',
};

function toDraft(settings: AgentSettings): Draft {
  return {
    enabled: settings.enabled,
    autonomy: { ...settings.autonomy },
    notifyGuest: settings.notifyGuest,
    disabledPropertyIds: [...settings.disabledPropertyIds],
  };
}

function draftKey(draft: Draft): string {
  return JSON.stringify({
    ...draft,
    disabledPropertyIds: [...draft.disabledPropertyIds].sort(),
  });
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
  const [baseline, setBaseline] = React.useState<Draft | null>(null);

  React.useEffect(() => {
    if (!data?.settings) return;
    const next = toDraft(data.settings);
    setDraft((current) => current ?? next);
    setBaseline((current) => current ?? next);
  }, [data]);

  const dirty = !!draft && !!baseline && draftKey(draft) !== draftKey(baseline);

  const handleSave = async (): Promise<boolean> => {
    if (!draft) return false;
    try {
      const { settings } = await update.mutateAsync(draft);
      const next = toDraft(settings);
      setDraft(next);
      setBaseline(next);
      toast.success('AI agent settings saved');
      return true;
    } catch (err) {
      toast.error(friendlyToastError(err, 'Could not save AI agent settings'));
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
          className="min-h-[44px] sm:min-h-10"
          disabled={isFetching}
          onClick={() => void refetch()}
        >
          Try again
        </Button>
      </AiSettingsFeatureGroup>
    );
  }
  if (isLoading || !data || !draft) {
    return (
      <AiSettingsFeatureGroup title={AI_SETTINGS_AGENTS_GROUP_TITLE} icon={Sparkles}>
        <div className="bg-muted h-11 animate-pulse rounded-lg" aria-hidden />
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
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <label
                    htmlFor={`agent-autonomy-${action.type}`}
                    className="text-foreground text-sm font-medium"
                  >
                    {ACTION_LABEL[action.type] ?? action.label}
                  </label>
                  <Select
                    value={mode}
                    disabled={readOnly}
                    onValueChange={(value) =>
                      edit({
                        autonomy: { ...draft.autonomy, [action.type]: value as AutonomyMode },
                      })
                    }
                  >
                    <SelectTrigger
                      id={`agent-autonomy-${action.type}`}
                      className="h-10 min-h-[44px] w-full sm:min-h-10 sm:w-56"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {options.map((option) => (
                        <SelectItem key={option.value} value={option.value}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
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
            Let guests know when a fix is scheduled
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
        <Button
          type="button"
          className="min-h-[44px]"
          disabled={update.isPending}
          onClick={() => void handleSave()}
        >
          {update.isPending ? 'Saving…' : 'Save AI agent settings'}
        </Button>
      ) : null}
    </AiSettingsFeatureGroup>
  );
}
