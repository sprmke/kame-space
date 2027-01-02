/**
 * agent-settings — org-level switch and autonomy for AI agents (#846).
 *
 * GET   ?org_slug=<slug>   org.settings:view: settings, plan eligibility, 30-day numbers per action
 * PATCH ?org_slug=<slug>   org.settings.aiAssistant:edit: enabled, autonomy, notifyGuest,
 *                           disabledPropertyIds. Send only what changed, plus `expectedUpdatedAt`
 *                           (the `updatedAt` on screen); 409 `stale` when it is not the latest.
 */

import { buildActorContext, logActivity } from '../_shared/activityLog.ts';
import { getAgentAction } from '../_shared/agents/agentActions.ts';
import {
  AGENT_ACTION_TYPES,
  type AgentActionType,
  type AutonomyMode,
  isAutonomyMode,
} from '../_shared/agents/agentPolicy.ts';
import {
  AgentSettingsConflictError,
  getAgentOrgSettings,
  upsertAgentOrgSettings,
} from '../_shared/agents/agentSettings.ts';
import { loadActionStats } from '../_shared/agents/agentStats.ts';
import { resolveAiFeatureBlocker } from '../_shared/aiUsageService.ts';
import {
  jsonError,
  jsonResponse,
  jsonSuccess,
  jsonUpgradeHook,
  readJsonBody,
} from '../_shared/httpResponse.ts';
import { orgHasPropertyWithFeature } from '../_shared/planEntitlements.ts';
import {
  listPropertyIdsForOrganization,
  resolveOrgAccessContext,
} from '../_shared/propertyScope.ts';
import { serveAuthenticated } from '../_shared/serveEdge.ts';

function describeActions() {
  return AGENT_ACTION_TYPES.map((type) => {
    const def = getAgentAction(type);
    return { type, label: def.label, risk: def.risk, autoAllowed: def.autoAllowed };
  });
}

serveAuthenticated('agent-settings', async (req, user) => {
  if (req.method === 'GET') {
    const ctx = await resolveOrgAccessContext(req, 'org.settings:view');
    const [settings, planEligible, aiBlocker, stats] = await Promise.all([
      getAgentOrgSettings(ctx.org.id),
      orgHasPropertyWithFeature(ctx.org.id, 'aiDashboardAssistant'),
      resolveAiFeatureBlocker(ctx.org.id, 'agent_triage'),
      loadActionStats(ctx.org.id),
    ]);
    return jsonSuccess(req, {
      settings,
      planEligible,
      aiBlocker,
      actions: describeActions(),
      stats,
    });
  }

  if (req.method !== 'PATCH') return jsonError(req, 'Method not allowed', 405);

  const ctx = await resolveOrgAccessContext(req, 'org.settings.aiAssistant:edit');
  const body = await readJsonBody(req);

  if (typeof body.expectedUpdatedAt !== 'string' && body.expectedUpdatedAt !== null) {
    return jsonError(req, 'expectedUpdatedAt is required', 400);
  }
  if (body.enabled !== undefined && typeof body.enabled !== 'boolean') {
    return jsonError(req, 'enabled must be a boolean', 400);
  }
  if (body.notifyGuest !== undefined && typeof body.notifyGuest !== 'boolean') {
    return jsonError(req, 'notifyGuest must be a boolean', 400);
  }

  let autonomy: Partial<Record<AgentActionType, AutonomyMode>> | undefined;
  if (body.autonomy !== undefined) {
    if (!body.autonomy || typeof body.autonomy !== 'object' || Array.isArray(body.autonomy)) {
      return jsonError(req, 'autonomy must be an object', 400);
    }
    autonomy = {};
    for (const [type, mode] of Object.entries(body.autonomy as Record<string, unknown>)) {
      if (!(AGENT_ACTION_TYPES as readonly string[]).includes(type) || !isAutonomyMode(mode)) {
        return jsonError(req, `Unknown autonomy setting: ${type}`, 400);
      }
      if (mode === 'auto' && !getAgentAction(type as AgentActionType).autoAllowed) {
        return jsonError(req, 'This action always needs your approval', 400);
      }
      autonomy[type as AgentActionType] = mode;
    }
  }

  let disabledPropertyIds: string[] | undefined;
  if (body.disabledPropertyIds !== undefined) {
    if (
      !Array.isArray(body.disabledPropertyIds) ||
      body.disabledPropertyIds.some((id) => typeof id !== 'string')
    ) {
      return jsonError(req, 'disabledPropertyIds must be a list of ids', 400);
    }
    const own = new Set(await listPropertyIdsForOrganization(ctx.org.id));
    disabledPropertyIds = (body.disabledPropertyIds as string[]).filter((id) => own.has(id));
  }

  if (
    body.enabled === true &&
    !(await orgHasPropertyWithFeature(ctx.org.id, 'aiDashboardAssistant'))
  ) {
    return jsonUpgradeHook(req, 'AI agents are part of the Pro and Business plans', {
      feature: 'aiDashboardAssistant',
    });
  }

  const settings = await upsertAgentOrgSettings({
    expectedUpdatedAt: body.expectedUpdatedAt,
    organizationId: ctx.org.id,
    enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
    autonomy,
    notifyGuest: typeof body.notifyGuest === 'boolean' ? body.notifyGuest : undefined,
    disabledPropertyIds,
    updatedBy: user.id,
  }).catch((err: unknown) => {
    if (err instanceof AgentSettingsConflictError) return err;
    throw err;
  });
  if (settings instanceof Error)
    return jsonResponse(req, { success: false, error: settings.message, code: 'stale' }, 409);

  await logActivity({
    action: 'agent.settings_changed',
    organizationId: ctx.org.id,
    scope: 'org',
    actor: buildActorContext('dashboard', { orgAccess: ctx }, req),
    targetType: 'settings',
    targetId: ctx.org.id,
    targetLabel: ctx.org.name ?? 'the organization',
    metadata: {
      state:
        typeof body.enabled === 'boolean' ? (body.enabled ? 'turned on' : 'turned off') : undefined,
      fields: Object.keys(body).filter((field) => field !== 'expectedUpdatedAt'),
      autonomy: autonomy ?? undefined,
    },
  });

  return jsonSuccess(req, { settings });
});
