/**
 * agent-suggestions — the host's Decisions inbox (#846).
 *
 * GET  ?property_id=<id>&filter=pending|done|declined   one property
 * GET  ?org_slug=<slug>[&property_id=<id>]&filter=...   every property the member may see, or one
 *      both return {decisions (each with `can`), nextCursor}; pass it back as &cursor=
 * GET  ...&counts=1                                     {enabled, counts per property, total} (nav badge)
 * POST { action: approve | decline | revise | undo, suggestion_id, ... }
 *      approve also sends `shown` {scheduled_on, guest_note}: 409 `changed` when that is not what runs
 *
 * Every decision re-checks the action's own Team permission leaf on the suggestion's property,
 * its org leaf when it has one (AI notes), and the plan gate; the suggestion id in the body is
 * never trusted for scope.
 */

import { getAgentAction, MEMORY_LIMIT_MESSAGE } from '../_shared/agents/agentActions.ts';
import {
  capabilityCheck,
  type CapabilityCheck,
  DECISION_PROPERTY_LEAVES,
  INBOX_VIEW_PERMISSION,
} from '../_shared/agents/agentCapabilities.ts';
import {
  approveSuggestion,
  declineSuggestionAsHost,
  reviseSuggestionAsHost,
  type ShownApproval,
  undoSuggestionAsHost,
} from '../_shared/agents/agentDecisions.ts';
import { AgentMemoryError } from '../_shared/agents/agentMemory.ts';
import {
  DECLINE_REASONS,
  type DeclineReason,
  isAgentActionType,
} from '../_shared/agents/agentPolicy.ts';
import { getAgentOrgSettings } from '../_shared/agents/agentSettings.ts';
import {
  countPendingSuggestions,
  getSuggestion,
  listCursorFilter,
  listSuggestions,
  serializeSuggestion,
  type SuggestionListFilter,
  SuggestionConflictError,
} from '../_shared/agents/agentSuggestions.ts';
import { jsonError, jsonResponse, jsonSuccess, readJsonBody } from '../_shared/httpResponse.ts';
import {
  hasPropertyPermission,
  type TeamPermissionId,
} from '../_shared/propertyTeamPermissions.ts';
import {
  type AuthenticatedUser,
  resolvePropertyIdsWithPermissionForOrgUser,
  orgPermissionsForUser,
  verifyOrgAccess,
  verifyOrgListAccess,
  verifyPropertyAccess,
} from '../_shared/orgAuth.ts';
import { catchPlanFeatureError, requirePropertyFeature } from '../_shared/planEntitlements.ts';
import { listPropertyIdsForOrganization } from '../_shared/propertyScope.ts';
import { serveAuthenticated } from '../_shared/serveEdge.ts';

const FILTERS: readonly SuggestionListFilter[] = ['pending', 'done', 'declined'];
const MAINTENANCE_VIEW_PERMISSION = getAgentAction('maintenance.create_item').viewPermission;

function readFilter(url: URL): SuggestionListFilter {
  const raw = url.searchParams.get('filter');
  return (FILTERS as readonly string[]).includes(raw ?? '')
    ? (raw as SuggestionListFilter)
    : 'pending';
}

async function handleGet(req: Request, user: AuthenticatedUser): Promise<Response> {
  const url = new URL(req.url);
  const propertyId = url.searchParams.get('property_id')?.trim() || null;
  const orgSlug = url.searchParams.get('org_slug')?.trim() || null;
  let organizationId: string;
  let propertyIds: string[];
  let capabilitiesFor: () => Promise<CapabilityCheck>;

  if (propertyId && !orgSlug) {
    const access = await verifyPropertyAccess(req, propertyId, MAINTENANCE_VIEW_PERMISSION, user);
    organizationId = access.org.id;
    propertyIds = [propertyId];
    capabilitiesFor = async () =>
      capabilityCheck(
        (leaf) => hasPropertyPermission(access.permissions, leaf),
        await orgPermissionsForUser(access.user, access.org)
      );
  } else if (orgSlug) {
    const { org, canListAllProperties } = await verifyOrgListAccess(req, undefined, orgSlug, user);
    organizationId = org.id;
    // Owners, platform admins and all-listings members hold every leaf on every property.
    const allIds = canListAllProperties ? await listPropertyIdsForOrganization(org.id) : null;
    const idsWith = async (leaf: TeamPermissionId) =>
      allIds ?? (await resolvePropertyIdsWithPermissionForOrgUser(user.id, org.id, leaf));
    propertyIds = (await idsWith(MAINTENANCE_VIEW_PERMISSION)).filter(
      (id) => !propertyId || id === propertyId
    );
    capabilitiesFor = async () => {
      const [byLeaf, orgPermissions] = await Promise.all([
        Promise.all(
          DECISION_PROPERTY_LEAVES.map(
            async (leaf) => [leaf, new Set(await idsWith(leaf))] as const
          )
        ).then((pairs) => new Map(pairs)),
        orgPermissionsForUser(user, org),
      ]);
      return capabilityCheck((leaf, id) => byLeaf.get(leaf)?.has(id) ?? false, orgPermissions);
    };
  } else {
    return jsonError(req, 'property_id or org_slug is required', 400);
  }

  if (url.searchParams.get('counts') === '1') {
    const [counts, settings] = await Promise.all([
      countPendingSuggestions({ organizationId, propertyIds }),
      getAgentOrgSettings(organizationId),
    ]);
    const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
    return jsonSuccess(req, { enabled: settings.enabled, counts, total });
  }

  const filter = readFilter(url);
  const cursor = url.searchParams.get('cursor');
  if (cursor && !listCursorFilter(filter, cursor)) return jsonError(req, 'Unknown cursor', 400);
  const [{ rows, nextCursor }, can] = await Promise.all([
    listSuggestions({ organizationId, propertyIds, filter, cursor }),
    capabilitiesFor(),
  ]);
  return jsonSuccess(req, {
    decisions: rows.map((row) => {
      const rowCan = can(row.action_type, row.property_id ?? '');
      return { ...serializeSuggestion(row, rowCan.openChat), can: rowCan };
    }),
    nextCursor,
  });
}

function conflict(req: Request, err: SuggestionConflictError): Response {
  const details = err.savedVersion ? { payloadVersion: err.savedVersion } : undefined;
  return jsonResponse(req, { success: false, error: err.message, code: err.code, details }, 409);
}

/** What the host's screen said would happen; the approval runs exactly that or nothing. */
function readShown(value: unknown): ShownApproval | null {
  const shown = value as Partial<ShownApproval> | null | undefined;
  if (typeof shown?.scheduled_on !== 'string') return null;
  return {
    scheduled_on: shown.scheduled_on,
    guest_note: typeof shown.guest_note === 'string' ? shown.guest_note : null,
  };
}

async function handlePost(req: Request, user: AuthenticatedUser): Promise<Response> {
  const body = await readJsonBody(req);
  const action = typeof body.action === 'string' ? body.action : '';
  const suggestionId = typeof body.suggestion_id === 'string' ? body.suggestion_id : '';
  if (!suggestionId) return jsonError(req, 'suggestion_id is required', 400);

  const row = await getSuggestion(suggestionId);
  if (!row || !row.property_id || !isAgentActionType(row.action_type)) {
    return jsonError(req, 'Decision not found', 404);
  }
  const def = getAgentAction(row.action_type);
  const leaf = action === 'undo' ? def.undoPermission : def.permission;
  const access = await verifyPropertyAccess(req, row.property_id, leaf, user);
  if (access.org.id !== row.organization_id) return jsonError(req, 'Decision not found', 404);
  if (def.orgPermission) {
    await verifyOrgAccess(req, { orgId: row.organization_id }, def.orgPermission);
  }

  const showGuestText = hasPropertyPermission(access.permissions, INBOX_VIEW_PERMISSION);
  try {
    if (action === 'approve' || action === 'revise') {
      await requirePropertyFeature(row.property_id, def.planFeature);
    }

    if (action === 'approve') {
      const expectedVersion = Number(body.expected_version);
      if (!Number.isInteger(expectedVersion))
        return jsonError(req, 'expected_version is required', 400);
      const edited =
        body.payload && typeof body.payload === 'object' && !Array.isArray(body.payload)
          ? (body.payload as Record<string, unknown>)
          : null;
      const shown = readShown(body.shown);
      if (!shown && row.action_type === 'maintenance.create_item') {
        return jsonError(req, 'shown is required', 400);
      }
      const { row: done, guestNote } = await approveSuggestion({
        row,
        access,
        req,
        expectedVersion,
        editedPayload: edited,
        shown,
      });
      return jsonSuccess(req, serializeSuggestion(done, showGuestText), { guestNote });
    }

    if (action === 'decline') {
      const reason = body.reason;
      if (!(DECLINE_REASONS as readonly unknown[]).includes(reason)) {
        return jsonError(req, 'A valid reason is required', 400);
      }
      const note = typeof body.note === 'string' ? body.note : null;
      const declined = await declineSuggestionAsHost({
        row,
        access,
        req,
        reason: reason as DeclineReason,
        note,
      });
      return jsonSuccess(req, serializeSuggestion(declined, showGuestText));
    }

    if (action === 'revise') {
      if (!def.revisable) return jsonError(req, 'Edit this one instead', 400);
      const instruction = typeof body.instruction === 'string' ? body.instruction.trim() : '';
      if (instruction.length < 2 || instruction.length > 500) {
        return jsonError(req, 'Tell the AI what to change (up to 500 characters)', 400);
      }
      if (row.status !== 'pending') {
        return conflict(
          req,
          new SuggestionConflictError('already_handled', 'Someone already handled this.')
        );
      }
      const canRemember = capabilityCheck(
        (leaf) => hasPropertyPermission(access.permissions, leaf),
        await orgPermissionsForUser(access.user, access.org)
      )('memory.remember', row.property_id).decide;
      const { row: revised, note } = await reviseSuggestionAsHost({
        row,
        access,
        req,
        instruction,
        canRemember,
      });
      return jsonSuccess(req, {
        ...serializeSuggestion(revised, showGuestText),
        noteProposed: !!note,
      });
    }

    if (action === 'undo') {
      const undone = await undoSuggestionAsHost({ row, access, req });
      return jsonSuccess(req, serializeSuggestion(undone, showGuestText));
    }

    return jsonError(req, 'Unknown action', 400);
  } catch (err) {
    if (err instanceof SuggestionConflictError) return conflict(req, err);
    if (err instanceof AgentMemoryError) {
      const limit = err.code === 'limit_reached';
      return conflict(
        req,
        new SuggestionConflictError(
          limit ? 'memory_limit' : err.code,
          limit ? MEMORY_LIMIT_MESSAGE : err.message
        )
      );
    }
    const planResponse = catchPlanFeatureError(req, err);
    if (planResponse) return planResponse;
    throw err;
  }
}

serveAuthenticated('agent-suggestions', async (req, user) => {
  if (req.method === 'GET') return handleGet(req, user);
  if (req.method === 'POST') return handlePost(req, user);
  return jsonError(req, 'Method not allowed', 405);
});
