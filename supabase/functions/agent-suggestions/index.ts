/**
 * agent-suggestions — the host's Decisions inbox (#846).
 *
 * GET  ?property_id=<id>&filter=pending|done|declined   one property; each row has `can`
 * GET  ?org_slug=<slug>&filter=...                      every property the member may see
 * GET  ...&counts=1                                     {enabled, counts per property, total} (nav badge)
 * POST { action: approve | decline | revise | undo, suggestion_id, ... }
 *
 * Every decision re-checks the action's own Team permission leaf on the suggestion's property
 * and the plan gate; the suggestion id in the body is never trusted for scope.
 */

import { getAgentAction } from '../_shared/agents/agentActions.ts';
import {
  approveSuggestion,
  declineSuggestionAsHost,
  reviseSuggestionAsHost,
  undoSuggestionAsHost,
} from '../_shared/agents/agentDecisions.ts';
import {
  DECLINE_REASONS,
  type DeclineReason,
  isAgentActionType,
} from '../_shared/agents/agentPolicy.ts';
import { getAgentOrgSettings } from '../_shared/agents/agentSettings.ts';
import {
  countPendingSuggestions,
  getSuggestion,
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
  verifyOrgListAccess,
  verifyPropertyAccess,
} from '../_shared/orgAuth.ts';
import { catchPlanFeatureError, requirePropertyFeature } from '../_shared/planEntitlements.ts';
import { serveAuthenticated } from '../_shared/serveEdge.ts';

const FILTERS: readonly SuggestionListFilter[] = ['pending', 'done', 'declined'];
const MAINTENANCE_ACTION = getAgentAction('maintenance.create_item');
const MAINTENANCE_VIEW_PERMISSION = MAINTENANCE_ACTION.viewPermission;
const INBOX_VIEW_PERMISSION: TeamPermissionId = 'inbox:view';

type DecisionCapabilities = { decide: boolean; undo: boolean; openChat: boolean };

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
  let capabilitiesFor: () => Promise<(propertyId: string) => DecisionCapabilities>;

  if (propertyId) {
    const access = await verifyPropertyAccess(req, propertyId, MAINTENANCE_VIEW_PERMISSION, user);
    organizationId = access.org.id;
    propertyIds = [propertyId];
    const can: DecisionCapabilities = {
      decide: hasPropertyPermission(access.permissions, MAINTENANCE_ACTION.permission),
      undo: hasPropertyPermission(access.permissions, MAINTENANCE_ACTION.undoPermission),
      openChat: hasPropertyPermission(access.permissions, INBOX_VIEW_PERMISSION),
    };
    capabilitiesFor = () => Promise.resolve(() => can);
  } else if (orgSlug) {
    const { org } = await verifyOrgListAccess(req, undefined, orgSlug, user);
    organizationId = org.id;
    const idsWith = (leaf: TeamPermissionId) =>
      resolvePropertyIdsWithPermissionForOrgUser(user.id, org.id, leaf);
    propertyIds = await idsWith(MAINTENANCE_VIEW_PERMISSION);
    capabilitiesFor = async () => {
      const [decide, undo, openChat] = await Promise.all([
        idsWith(MAINTENANCE_ACTION.permission).then((ids) => new Set(ids)),
        idsWith(MAINTENANCE_ACTION.undoPermission).then((ids) => new Set(ids)),
        idsWith(INBOX_VIEW_PERMISSION).then((ids) => new Set(ids)),
      ]);
      return (id) => ({ decide: decide.has(id), undo: undo.has(id), openChat: openChat.has(id) });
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

  const [rows, can] = await Promise.all([
    listSuggestions({ organizationId, propertyIds, filter: readFilter(url) }),
    capabilitiesFor(),
  ]);
  return jsonSuccess(
    req,
    rows.map((row) => {
      const rowCan = can(row.property_id ?? '');
      return { ...serializeSuggestion(row, rowCan.openChat), can: rowCan };
    })
  );
}

function conflict(req: Request, err: SuggestionConflictError): Response {
  return jsonResponse(req, { success: false, error: err.message, code: err.code }, 409);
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
      const { row: done, guestNote } = await approveSuggestion({
        row,
        access,
        req,
        expectedVersion,
        editedPayload: edited,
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
      const revised = await reviseSuggestionAsHost({ row, access, req, instruction });
      return jsonSuccess(req, serializeSuggestion(revised, showGuestText));
    }

    if (action === 'undo') {
      const undone = await undoSuggestionAsHost({ row, access, req });
      return jsonSuccess(req, serializeSuggestion(undone, showGuestText));
    }

    return jsonError(req, 'Unknown action', 400);
  } catch (err) {
    if (err instanceof SuggestionConflictError) return conflict(req, err);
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
