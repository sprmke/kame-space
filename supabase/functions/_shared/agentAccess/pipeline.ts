/**
 * What the serve wrappers run for a request that carries an agent token, before and after the
 * function's own handler: authorize, rate limit, record the write, run, strip fields.
 */

import { handleEdgeError, jsonError } from '../httpResponse.ts';
import { createServiceClient } from '../orgAuth.ts';
import { checkRateLimit } from '../rateLimit.ts';
import { type AgentContext, authorizeAgentRequest, carryAgentContext } from './agentAuth.ts';
import { redactForAgent } from './redact.ts';

const REQUESTS_PER_MINUTE = 120;

async function rateLimited(req: Request, agent: AgentContext): Promise<Response | null> {
  const decision = await checkRateLimit({
    scope: 'agent-token',
    identity: `agent:${agent.tokenId}`,
    limit: REQUESTS_PER_MINUTE,
    windowSec: 60,
  });
  if (decision.allowed) return null;
  const response = jsonError(req, 'Too many requests. Please wait a moment and try again.', 429);
  response.headers.set('Retry-After', String(decision.retryAfterSec));
  return response;
}

/** Written before the handler runs, so a write that cannot be recorded does not happen. */
async function recordWriteStart(agent: AgentContext): Promise<number | null> {
  const { data, error } = await createServiceClient()
    .from('agent_write_events')
    .insert({
      token_id: agent.tokenId,
      user_id: agent.user.id,
      operation: agent.operation.id,
      method: agent.operation.method,
      path: `/${agent.operation.fn}`,
    })
    .select('id')
    .single();
  if (error) console.error('[agentAccess] write event not recorded:', error.message);
  return data?.id ?? null;
}

async function recordWriteStatus(eventId: number, status: number): Promise<void> {
  const { error } = await createServiceClient()
    .from('agent_write_events')
    .update({ status })
    .eq('id', eventId);
  if (error) console.error('[agentAccess] write status not recorded:', error.message);
}

/** Idempotency keys are shared by every caller of the app; keep an agent's keys its own. */
function withOwnIdempotencyKey(req: Request, agent: AgentContext): Request {
  const key = req.headers.get('idempotency-key')?.trim();
  if (!key) return req;
  const headers = new Headers(req.headers);
  headers.set('idempotency-key', `agent:${agent.tokenId}:${key}`);
  return carryAgentContext(req, new Request(req, { headers }));
}

async function redactResponse(
  req: Request,
  response: Response,
  access: 'read' | 'write'
): Promise<Response> {
  if (!response.ok) return response;
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    // A write has already run here, so its answer must not read as a refusal.
    return access === 'write'
      ? jsonError(req, 'The change was made, but its answer cannot be shown to agent tokens', 502)
      : jsonError(req, 'This response is not available to agent tokens', 403);
  }
  const headers = new Headers(response.headers);
  headers.delete('content-length');
  headers.delete('etag');
  return new Response(JSON.stringify(redactForAgent(body)), { status: response.status, headers });
}

export async function runAgentRequest(
  req: Request,
  mountedName: string,
  handler: (req: Request) => Promise<Response>
): Promise<Response> {
  try {
    const agent = await authorizeAgentRequest(req, mountedName);
    const limited = await rateLimited(req, agent);
    if (limited) return limited;

    if (agent.operation.access === 'read') {
      return await redactResponse(req, await handler(req), 'read');
    }

    const eventId = await recordWriteStart(agent);
    if (eventId === null) {
      return jsonError(req, 'Could not record this change, so it was not made. Try again.', 503);
    }
    const response = await handler(withOwnIdempotencyKey(req, agent));
    await recordWriteStatus(eventId, response.status);
    return await redactResponse(req, response, 'write');
  } catch (error) {
    return handleEdgeError(req, error, mountedName, 'Unauthorized');
  }
}
