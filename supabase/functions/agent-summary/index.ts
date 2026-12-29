/**
 * agent-summary: GET upcoming stays, what needs action and open threads for an agent token.
 * Query: ?property_id= (optional, one listing).
 *
 * No guest names, contacts or message text. Auth: agent token only. Read only.
 * activity-log: N/A. posthog: N/A.
 */

import { readAgentToken } from '../_shared/agentAccess/agentAuth.ts';
import { buildAgentSummary } from '../_shared/agentAccess/summary.ts';
import { jsonError, jsonResponse } from '../_shared/httpResponse.ts';
import { verifyPropertyAccess } from '../_shared/orgAuth.ts';
import { readPropertyIdFromUrl } from '../_shared/propertyScope.ts';
import { serveAuthenticated } from '../_shared/serveEdge.ts';

serveAuthenticated('agent-summary', async (req, user) => {
  if (readAgentToken(req) === null) return jsonError(req, 'An agent token is required', 401);

  const propertyId = readPropertyIdFromUrl(new URL(req.url));
  if (propertyId) await verifyPropertyAccess(req, propertyId, 'bookings:view', user);

  return jsonResponse(req, await buildAgentSummary(user, propertyId));
});
