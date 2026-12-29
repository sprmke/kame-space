/** Create, list and revoke the caller's own agent tokens. Browser sessions only. */

import { badRequest, EdgeError } from '../httpResponse.ts';
import { createServiceClient } from '../orgAuth.ts';
import { generateAgentToken } from './agentAuth.ts';
import type { AgentScope } from './registry.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_EXPIRY_DAYS = 180;
const MAX_EXPIRY_DAYS = 365;
const MAX_ACTIVE_TOKENS = 20;
const LISTED_TOKENS = 100;
const NAME_MAX_LENGTH = 60;
const TOKEN_COLUMNS =
  'id, name, token_prefix, scopes, expires_at, last_used_at, revoked_at, created_at';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type TokenRow = {
  id: string;
  name: string;
  token_prefix: string;
  scopes: AgentScope[];
  expires_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
};

function serializeToken(row: TokenRow) {
  return {
    id: row.id,
    name: row.name,
    prefix: row.token_prefix,
    scopes: row.scopes,
    expiresAt: row.expires_at,
    lastUsedAt: row.last_used_at,
    revokedAt: row.revoked_at,
    createdAt: row.created_at,
  };
}

export type AgentTokenDto = ReturnType<typeof serializeToken>;

export function parseCreateInput(body: Record<string, unknown>): {
  name: string;
  scopes: AgentScope[];
  expiresInDays: number;
} {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name) throw badRequest('Name is required');
  if (name.length > NAME_MAX_LENGTH) {
    throw badRequest(`Name must be ${NAME_MAX_LENGTH} characters or fewer`);
  }
  if (body.access !== 'read' && body.access !== 'write') {
    throw badRequest('Access must be read or write');
  }
  const expiresInDays = body.expiresInDays ?? DEFAULT_EXPIRY_DAYS;
  if (
    typeof expiresInDays !== 'number' ||
    !Number.isInteger(expiresInDays) ||
    expiresInDays < 1 ||
    expiresInDays > MAX_EXPIRY_DAYS
  ) {
    throw badRequest(`Expiry must be 1 to ${MAX_EXPIRY_DAYS} days`);
  }
  return { name, scopes: body.access === 'write' ? ['read', 'write'] : ['read'], expiresInDays };
}

export async function listAgentTokens(userId: string): Promise<AgentTokenDto[]> {
  const { data, error } = await createServiceClient()
    .from('agent_tokens')
    .select(TOKEN_COLUMNS)
    .eq('user_id', userId)
    .is('revoked_at', null)
    .order('created_at', { ascending: false })
    .limit(LISTED_TOKENS);
  if (error) throw new EdgeError(500, 'Could not load agent tokens');
  return ((data ?? []) as TokenRow[]).map(serializeToken);
}

export async function createAgentToken(
  userId: string,
  body: Record<string, unknown>
): Promise<{ token: string; agentToken: AgentTokenDto }> {
  const input = parseCreateInput(body);
  const supabase = createServiceClient();

  const now = Date.now();
  const activeTokens = async () => {
    const { count, error } = await supabase
      .from('agent_tokens')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .is('revoked_at', null)
      .gt('expires_at', new Date(now).toISOString());
    if (error || count === null) throw new EdgeError(500, 'Could not create the token');
    return count;
  };
  const atLimit = () =>
    new EdgeError(409, 'Revoke a token before you create another one', 'agent_token_limit');
  if ((await activeTokens()) >= MAX_ACTIVE_TOKENS) throw atLimit();

  const { token, hash, prefix } = await generateAgentToken();
  const { data, error } = await supabase
    .from('agent_tokens')
    .insert({
      user_id: userId,
      name: input.name,
      token_hash: hash,
      token_prefix: prefix,
      scopes: input.scopes,
      created_at: new Date(now).toISOString(),
      expires_at: new Date(now + input.expiresInDays * DAY_MS).toISOString(),
    })
    .select(TOKEN_COLUMNS)
    .single();
  if (error) {
    console.error('[agent-tokens] create failed:', error.message);
    throw new EdgeError(500, 'Could not create the token');
  }

  // Creates at the same moment can all pass the first count, so count again with this one in.
  // Until this returns nobody has the token, so taking it back is safe.
  const undo = () =>
    supabase
      .from('agent_tokens')
      .delete()
      .eq('id', (data as TokenRow).id);
  let total: number;
  try {
    total = await activeTokens();
  } catch (countError) {
    await undo();
    throw countError;
  }
  if (total > MAX_ACTIVE_TOKENS) {
    await undo();
    throw atLimit();
  }
  return { token, agentToken: serializeToken(data as TokenRow) };
}

export async function revokeAgentToken(userId: string, tokenId: unknown): Promise<void> {
  if (typeof tokenId !== 'string' || !UUID_RE.test(tokenId))
    throw badRequest('Token id is required');
  const { data, error } = await createServiceClient()
    .from('agent_tokens')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', tokenId)
    .eq('user_id', userId)
    .is('revoked_at', null)
    .select('id')
    .maybeSingle();
  if (error) throw new EdgeError(500, 'Could not revoke the token');
  if (!data) throw new EdgeError(404, 'Token not found', 'agent_token_not_found');
}
