/**
 * Agent token authentication (#933).
 *
 * `authorizeAgentRequest` is the only way a `kame_agt_` bearer becomes a user. It resolves the
 * token, then checks the operation registry, so a function nobody listed is refused here even
 * if its own code would have accepted the user. The result is remembered per `Request`: one
 * lookup per request, nothing kept between requests, so a revoked token stops at once.
 *
 * The user handed to handlers carries the real user id and a synthetic email that cannot match
 * ADMIN_ALLOWED_EMAILS or SUPER_ADMIN_EMAILS. Ownership and membership decide everything.
 */

import { readJsonBody } from '../httpResponse.ts';
import { createServiceClient } from '../orgAuth.ts';
import { type AgentOperation, type AgentScope, matchOperation, operationsFor } from './registry.ts';

export const AGENT_TOKEN_PREFIX = 'kame_agt_';
const AGENT_TOKEN_RE = /^kame_agt_[A-Za-z0-9_-]{43}$/;
/** Shown in the settings list: the fixed prefix and 6 more characters. */
const DISPLAY_PREFIX_LENGTH = AGENT_TOKEN_PREFIX.length + 6;
const LAST_USED_INTERVAL_MS = 60_000;

export type AgentContext = {
  tokenId: string;
  name: string;
  scopes: AgentScope[];
  user: { id: string; email: string };
  operation: AgentOperation;
};

type AgentTokenRow = {
  id: string;
  user_id: string;
  name: string;
  token_prefix: string;
  scopes: AgentScope[];
  expires_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
};

function refuse(status: 401 | 403 | 503, error: string): Response {
  return new Response(JSON.stringify({ success: false, error }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

/** The agent token of a request, or null when the bearer is something else. */
export function readAgentToken(req: Request): string | null {
  const bearer = /^bearer\s+(.*)$/i.exec(req.headers.get('Authorization') ?? '')?.[1].trim() ?? '';
  return bearer.toLowerCase().startsWith(AGENT_TOKEN_PREFIX) ? bearer : null;
}

/** For helpers that must never accept an agent token (admin and super admin checks). */
export function refuseAgentToken(req: Request): void {
  if (readAgentToken(req) !== null) {
    throw refuse(403, 'Agent tokens cannot use this endpoint');
  }
}

export async function hashAgentToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function generateAgentToken(): Promise<{
  token: string;
  hash: string;
  prefix: string;
}> {
  const secret = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
  const token = `${AGENT_TOKEN_PREFIX}${secret}`;
  return {
    token,
    hash: await hashAgentToken(token),
    prefix: token.slice(0, DISPLAY_PREFIX_LENGTH),
  };
}

export function agentEmail(tokenPrefix: string): string {
  return `agent+${tokenPrefix.slice(AGENT_TOKEN_PREFIX.length)}@agents.kame.invalid`;
}

/** `/functions/v1/<name>` on the gateway, `/<name>` inside the runtime. Anything longer is null. */
export function functionNameFromUrl(url: string): string | null {
  const path = new URL(url).pathname.replace(/^\/functions\/v1(?=\/)/, '');
  return /^\/([a-z0-9-]+)\/?$/.exec(path)?.[1] ?? null;
}

async function loadLiveToken(token: string): Promise<AgentTokenRow> {
  const invalid = () => refuse(401, 'Invalid or expired agent token');
  if (!AGENT_TOKEN_RE.test(token)) throw invalid();

  const supabase = createServiceClient();
  const { data, error } = await supabase
    .from('agent_tokens')
    .select('id, user_id, name, token_prefix, scopes, expires_at, last_used_at, revoked_at')
    .eq('token_hash', await hashAgentToken(token))
    .maybeSingle();
  if (error) {
    console.error('[agentAuth] token lookup failed:', error.message);
    throw refuse(503, 'Could not check the agent token. Try again.');
  }

  const row = data as AgentTokenRow | null;
  const now = Date.now();
  if (!row || row.revoked_at || !(new Date(row.expires_at).getTime() > now)) throw invalid();

  if (!row.last_used_at || now - new Date(row.last_used_at).getTime() > LAST_USED_INTERVAL_MS) {
    const { error: touchError } = await supabase
      .from('agent_tokens')
      .update({ last_used_at: new Date(now).toISOString() })
      .eq('id', row.id);
    if (touchError) console.warn('[agentAuth] last_used_at not saved:', touchError.message);
  }
  return row;
}

async function authorize(req: Request, mountedName?: string): Promise<AgentContext> {
  const row = await loadLiveToken(readAgentToken(req) ?? '');

  const fn = functionNameFromUrl(req.url);
  const candidates =
    fn && (mountedName === undefined || mountedName === fn) ? operationsFor(fn, req.method) : [];
  if (candidates.length === 0) throw refuse(403, 'This endpoint is not available to agent tokens');

  if (!candidates.some((operation) => row.scopes.includes(operation.access))) {
    throw refuse(403, 'This token can only read');
  }

  const needsBody = candidates.some((operation) => operation.body);
  if (needsBody && req.bodyUsed) {
    throw refuse(403, 'This endpoint is not available to agent tokens');
  }
  const match = matchOperation(
    candidates,
    new URL(req.url).searchParams,
    needsBody ? await readJsonBody(req.clone()) : undefined
  );
  if (!match.ok) throw refuse(403, match.reason);
  if (!row.scopes.includes(match.operation.access)) throw refuse(403, 'This token can only read');

  return {
    tokenId: row.id,
    name: row.name,
    scopes: row.scopes,
    user: { id: row.user_id, email: agentEmail(row.token_prefix) },
    operation: match.operation,
  };
}

const contexts = new WeakMap<Request, Promise<AgentContext>>();

/**
 * Resolve and authorize the agent behind a request, or throw a 401 / 403 Response.
 * `mountedName` is the name the function was mounted under; the serve wrappers pass it so the
 * URL alone never decides which function is being called.
 */
export function authorizeAgentRequest(req: Request, mountedName?: string): Promise<AgentContext> {
  const known = contexts.get(req);
  if (known) return known;
  const context = authorize(req, mountedName);
  contexts.set(req, context);
  return context;
}

/** Same agent, new `Request` object (the pipeline rewrites one header). */
export function carryAgentContext(from: Request, to: Request): Request {
  const context = contexts.get(from);
  if (context) contexts.set(to, context);
  return to;
}
