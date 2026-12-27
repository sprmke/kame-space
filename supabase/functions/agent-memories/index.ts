/**
 * agent-memories — the notes AI agents read when they prepare a decision (#846, Phase 4).
 *
 * GET    ?org_slug=<slug>          org.settings:view: active notes (property notes only where the
 *                                  caller has maintenance:view, guest notes only where they can
 *                                  read the inbox), plus atLimit and editablePropertyIds
 * POST   ?org_slug=<slug>          org.settings.aiAssistant:edit: add a note
 *                                  { scope, propertyId?, conversationId?, kind, content }
 * PATCH  ?org_slug=<slug>&id=<id>  org.settings.aiAssistant:edit: { content?, kind? }
 * DELETE ?org_slug=<slug>&id=<id>  org.settings.aiAssistant:edit: archive the note
 */

import { buildActorContext, logActivity } from '../_shared/activityLog.ts';
import {
  type AgentMemoryRow,
  AgentMemoryError,
  archiveAgentMemory,
  canReadMemory,
  countActiveMemories,
  createAgentMemory,
  getAgentMemory,
  isMemoryKind,
  isMemoryScope,
  listAgentMemories,
  MAX_ACTIVE_MEMORIES_PER_ORG,
  serializeMemory,
  updateAgentMemory,
} from '../_shared/agents/agentMemory.ts';
import { jsonError, jsonSuccess, jsonUpgradeHook, readJsonBody } from '../_shared/httpResponse.ts';
import { hasOrgPermission } from '../_shared/orgTeamPermissions.ts';
import {
  createServiceClient,
  type OrgAccessContext,
  resolvePropertyIdsWithPermissionForOrgUser,
} from '../_shared/orgAuth.ts';
import { orgHasPropertyWithFeature } from '../_shared/planEntitlements.ts';
import {
  listPropertyIdsForOrganization,
  resolveOrgAccessContext,
} from '../_shared/propertyScope.ts';
import type { TeamPermissionId } from '../_shared/propertyTeamPermissions.ts';
import { serveAuthenticated } from '../_shared/serveEdge.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function memoryErrorResponse(req: Request, err: unknown): Response {
  if (err instanceof AgentMemoryError) {
    const status = err.code === 'not_found' ? 404 : err.code === 'limit_reached' ? 409 : 400;
    return jsonError(req, err.message, status);
  }
  throw err;
}

async function logMemoryChange(
  req: Request,
  ctx: OrgAccessContext,
  change: 'added' | 'edited' | 'archived',
  row: AgentMemoryRow
) {
  await logActivity({
    action: 'agent.memory_changed',
    organizationId: ctx.org.id,
    propertyId: row.property_id,
    actor: buildActorContext('dashboard', { orgAccess: ctx }, req),
    targetType: 'agent_memory',
    targetId: row.id,
    targetLabel: 'an AI note',
    metadata: { change, scope: row.scope_type, kind: row.kind },
  });
}

async function conversationBelongsTo(
  conversationId: string,
  organizationId: string,
  propertyId: string
): Promise<boolean> {
  const { data, error } = await createServiceClient()
    .from('social_conversations')
    .select('id')
    .eq('id', conversationId)
    .eq('organization_id', organizationId)
    .eq('property_id', propertyId)
    .maybeSingle();
  if (error) throw new Error(`social_conversations lookup: ${error.message}`);
  return Boolean(data);
}

/** Platform admins act on every property; everyone else on the ones their membership grants. */
function propertyIdsWith(ctx: OrgAccessContext, leaf: TeamPermissionId): Promise<string[]> {
  return ctx.accessKind === 'platform_admin'
    ? listPropertyIdsForOrganization(ctx.org.id)
    : resolvePropertyIdsWithPermissionForOrgUser(ctx.user.id, ctx.org.id, leaf);
}

serveAuthenticated('agent-memories', async (req, user) => {
  if (req.method === 'GET') {
    const ctx = await resolveOrgAccessContext(req, 'org.settings:view');
    const canEdit = hasOrgPermission(ctx.permissions, 'org.settings.aiAssistant:edit');
    const [guestPropertyIds, propertyIds, activeCount] = await Promise.all([
      propertyIdsWith(ctx, 'inbox:view'),
      propertyIdsWith(ctx, 'maintenance:view'),
      countActiveMemories(ctx.org.id),
    ]);
    const rows = await listAgentMemories({
      organizationId: ctx.org.id,
      access: { guestPropertyIds: new Set(guestPropertyIds), propertyIds: new Set(propertyIds) },
    });
    return jsonSuccess(req, {
      memories: rows.map(serializeMemory),
      atLimit: activeCount >= MAX_ACTIVE_MEMORIES_PER_ORG,
      limit: MAX_ACTIVE_MEMORIES_PER_ORG,
      canEdit,
      editablePropertyIds: canEdit ? propertyIds : [],
    });
  }

  if (!['POST', 'PATCH', 'DELETE'].includes(req.method)) {
    return jsonError(req, 'Method not allowed', 405);
  }

  const ctx = await resolveOrgAccessContext(req, 'org.settings.aiAssistant:edit');
  const [guestPropertyIds, workablePropertyIds] = await Promise.all(
    (['inbox:view', 'maintenance:view'] as const).map(
      async (leaf) => new Set(await propertyIdsWith(ctx, leaf))
    )
  );
  const cannotWorkOn = (propertyId: string | null) =>
    propertyId !== null && !workablePropertyIds.has(propertyId);

  if (req.method === 'POST') {
    const body = await readJsonBody(req);
    if (!isMemoryScope(body.scope)) return jsonError(req, 'Unknown scope', 400);
    if (!isMemoryKind(body.kind)) return jsonError(req, 'Unknown kind', 400);
    if (typeof body.content !== 'string') return jsonError(req, 'content must be text', 400);

    const propertyId = typeof body.propertyId === 'string' ? body.propertyId : null;
    const conversationId = typeof body.conversationId === 'string' ? body.conversationId : null;
    if (body.scope !== 'organization') {
      const own = new Set(await listPropertyIdsForOrganization(ctx.org.id));
      if (!propertyId || !own.has(propertyId)) return jsonError(req, 'Unknown property', 400);
      if (cannotWorkOn(propertyId)) return jsonError(req, 'No access to this property', 403);
    }
    if (body.scope === 'guest') {
      if (
        !propertyId ||
        !conversationId ||
        !UUID.test(conversationId) ||
        !guestPropertyIds.has(propertyId) ||
        !(await conversationBelongsTo(conversationId, ctx.org.id, propertyId))
      ) {
        return jsonError(req, 'Unknown conversation', 400);
      }
    }
    if (!(await orgHasPropertyWithFeature(ctx.org.id, 'aiDashboardAssistant'))) {
      return jsonUpgradeHook(req, 'AI agents are part of the Pro and Business plans', {
        feature: 'aiDashboardAssistant',
      });
    }

    try {
      const row = await createAgentMemory({
        organizationId: ctx.org.id,
        scope: body.scope,
        propertyId,
        conversationId,
        kind: body.kind,
        content: body.content,
        userId: user.id,
      });
      await logMemoryChange(req, ctx, 'added', row);
      return jsonSuccess(req, { memory: serializeMemory(row) });
    } catch (err) {
      return memoryErrorResponse(req, err);
    }
  }

  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!UUID.test(id)) return jsonError(req, 'id is required', 400);
  const existing = await getAgentMemory(ctx.org.id, id);
  if (
    !existing ||
    !canReadMemory(existing, { guestPropertyIds, propertyIds: workablePropertyIds })
  ) {
    return jsonError(req, 'Note not found', 404);
  }
  if (cannotWorkOn(existing.property_id)) {
    return jsonError(req, 'No access to this property', 403);
  }

  try {
    if (req.method === 'DELETE') {
      const row = await archiveAgentMemory({ organizationId: ctx.org.id, id, userId: user.id });
      await logMemoryChange(req, ctx, 'archived', row);
      return jsonSuccess(req, { memory: serializeMemory(row) });
    }

    const body = await readJsonBody(req);
    const { kind, content } = body;
    if (kind === undefined && content === undefined) {
      return jsonError(req, 'Nothing to change', 400);
    }
    if (kind !== undefined && !isMemoryKind(kind)) return jsonError(req, 'Unknown kind', 400);
    if (content !== undefined && typeof content !== 'string') {
      return jsonError(req, 'content must be text', 400);
    }
    const row = await updateAgentMemory({
      organizationId: ctx.org.id,
      id,
      content,
      kind,
      userId: user.id,
    });
    await logMemoryChange(req, ctx, 'edited', row);
    return jsonSuccess(req, { memory: serializeMemory(row) });
  } catch (err) {
    return memoryErrorResponse(req, err);
  }
});
