/**
 * agent-tokens: a signed-in person manages their own agent access tokens.
 *
 * GET                                           active tokens (never the token itself)
 * POST { action: 'create', name, access, expiresInDays? }   returns the token once
 * POST { action: 'revoke', id }
 *
 * Auth: browser session only. Not in the agent registry, so a token cannot manage tokens.
 * activity-log: N/A, a token belongs to a person, not to an organization. The agent_tokens row
 * keeps who, when and revoked; agent_write_events keeps every write made with it.
 * posthog: N/A, no conversion.
 */

import {
  createAgentToken,
  listAgentTokens,
  revokeAgentToken,
} from '../_shared/agentAccess/tokenService.ts';
import {
  jsonError,
  jsonSuccess,
  parseAction,
  readJsonBody,
  requireHttpMethod,
} from '../_shared/httpResponse.ts';
import { identityFromRequest, rateLimitGate } from '../_shared/rateLimit.ts';
import { serveAuthenticated } from '../_shared/serveEdge.ts';

serveAuthenticated('agent-tokens', async (req, user) => {
  if (req.method === 'GET') return jsonSuccess(req, { tokens: await listAgentTokens(user.id) });

  requireHttpMethod(req, 'POST');
  const body = await readJsonBody(req);

  switch (parseAction(body)) {
    case 'create': {
      const limited = await rateLimitGate(req, {
        scope: 'agent-token-create',
        identity: identityFromRequest(req, user),
        limit: 10,
        windowSec: 3600,
      });
      if (limited) return limited;
      return jsonSuccess(req, await createAgentToken(user.id, body));
    }
    case 'revoke':
      await revokeAgentToken(user.id, body.id);
      return jsonSuccess(req, { revoked: true });
    default:
      return jsonError(req, 'Unknown action');
  }
});
