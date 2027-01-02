/**
 * agent-manifest: GET what the calling agent token can do.
 *
 * Lists every operation of the registry the token's scopes allow, with its query keys and body
 * fields. Auth: agent token only. Read only. activity-log: N/A. posthog: N/A.
 */

import { authorizeAgentRequest, readAgentToken } from '../_shared/agentAccess/agentAuth.ts';
import { AGENT_OPERATIONS, manifestOperation } from '../_shared/agentAccess/registry.ts';
import { jsonError, jsonResponse } from '../_shared/httpResponse.ts';
import { serveAuthenticated } from '../_shared/serveEdge.ts';

serveAuthenticated('agent-manifest', async (req) => {
  if (readAgentToken(req) === null) return jsonError(req, 'An agent token is required', 401);
  const agent = await authorizeAgentRequest(req);
  return jsonResponse(req, {
    app: 'kame-space',
    version: 1,
    account: { id: agent.user.id, label: agent.name },
    scopes: agent.scopes,
    operations: AGENT_OPERATIONS.filter((operation) => agent.scopes.includes(operation.access)).map(
      manifestOperation
    ),
  });
});
