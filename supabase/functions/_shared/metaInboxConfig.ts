/** Meta Graph API version and env helpers for social inbox. */

import { publicApiBaseUrl } from './publicApiBaseUrl.ts';

/**
 * Graph API version. Meta's version table lists v21.0 expiring on 2027-01-21, and v26.0
 * (released 2026-07-29) as current. Bump here only, and build every URL from this
 * constant so the OAuth dialog cannot drift away from the API calls again.
 */
export const META_GRAPH_VERSION = 'v26.0';

export const META_GRAPH_BASE = `https://graph.facebook.com/${META_GRAPH_VERSION}`;

/** Guest Inbox — always requested on Meta OAuth connect. */
export const META_INBOX_OAUTH_SCOPES = [
  'pages_messaging',
  'pages_manage_metadata',
  'pages_read_engagement',
  'pages_show_list',
  'instagram_manage_messages',
  'business_management',
] as const;

/**
 * Marketing Content Studio publishing — included in OAuth by default.
 * Requires matching Meta app use cases; see docs/archive/operations/meta-app-review.md.
 * Set META_OAUTH_EXCLUDE_PUBLISHING_SCOPES=1 to omit while configuring the Meta app.
 */
export const META_PUBLISHING_SCOPES = [
  'pages_manage_posts',
  'instagram_content_publish',
  'instagram_basic',
] as const;

function parseExtraOAuthScopes(): string[] {
  const raw = Deno.env.get('META_OAUTH_EXTRA_SCOPES')?.trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Build OAuth scope list — inbox + publishing by default. */
export function getMetaOAuthScopes(): string {
  const excludePublishing = Deno.env.get('META_OAUTH_EXCLUDE_PUBLISHING_SCOPES')?.trim() === '1';
  const scopes = new Set<string>([...META_INBOX_OAUTH_SCOPES, ...META_PUBLISHING_SCOPES]);
  if (excludePublishing) {
    for (const scope of META_PUBLISHING_SCOPES) scopes.delete(scope);
  }
  for (const scope of parseExtraOAuthScopes()) scopes.add(scope);
  return [...scopes].join(',');
}

/**
 * Page-level `subscribed_apps` fields for Messenger and Instagram DM delivery.
 *
 * `message_deliveries` is deliberately absent: it is roughly a quarter of the webhook volume
 * for nothing we render. `standby` is what arrives when Meta Business AI or another routing
 * app owns a chat, and `messaging_handovers` / `messaging_referrals` let a host see who took
 * the thread over and where the guest came from.
 *
 * Do not add `messaging_seen` here. That field is Instagram Messaging docs-only and is
 * rejected by Page `subscribed_apps` (Graph `#100` on `subscribed_fields`). Messenger
 * read receipts use `message_reads`.
 */
export const META_WEBHOOK_SUBSCRIBED_FIELDS = [
  'messages',
  'message_echoes',
  'messaging_postbacks',
  'message_reads',
  'message_reactions',
  'message_edits',
  'standby',
  'messaging_handovers',
  'messaging_referrals',
].join(',');

/**
 * App-level `object=instagram` subscription fields.
 *
 * Meta's Instagram object does not define `message_reads`, `message_edits`,
 * `message_echoes`, `messaging_handovers` or `messaging_referrals`; its names are
 * `messaging_seen`, `messaging_referral` and `messaging_handover`. Sending the Page list
 * to `object=instagram` fails Graph validation or never matches the audit.
 */
export const META_INSTAGRAM_WEBHOOK_SUBSCRIBED_FIELDS = [
  'messages',
  'messaging_postbacks',
  'message_reactions',
  'standby',
  'messaging_seen',
  'messaging_referral',
  'messaging_handover',
].join(',');

export function getMetaAppCredentials(): { appId: string; appSecret: string } {
  const appId = Deno.env.get('META_APP_ID')?.trim();
  const appSecret = Deno.env.get('META_APP_SECRET')?.trim();
  if (!appId || !appSecret) {
    throw new Error('Missing META_APP_ID or META_APP_SECRET');
  }
  return { appId, appSecret };
}

/**
 * Public Supabase API base for Meta OAuth redirect + webhook URLs.
 * Meta requires HTTPS — for local dev set `PUBLIC_API_URL` (or `SUPABASE_PUBLIC_URL`) to ngrok.
 */
export function metaInboxPublicBaseUrl(): string {
  return publicApiBaseUrl();
}

export function metaInboxOAuthRedirectUri(): string {
  return `${metaInboxPublicBaseUrl()}/functions/v1/meta-inbox-oauth-callback`;
}

export function metaWebhookVerifyToken(): string {
  const token = Deno.env.get('META_WEBHOOK_VERIFY_TOKEN')?.trim();
  if (!token) throw new Error('Missing META_WEBHOOK_VERIFY_TOKEN');
  return token;
}

export function parseMetaOAuthAllowedReturnOrigins(): string[] {
  const raw = Deno.env.get('META_OAUTH_ALLOWED_RETURN_ORIGINS')?.trim();
  if (raw) {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return ['http://127.0.0.1:5173', 'http://localhost:5173'];
}

export function isMetaReturnOriginAllowed(origin: string): boolean {
  const allowed = parseMetaOAuthAllowedReturnOrigins();
  return allowed.some((a) => a === origin);
}

export function sanitizeMetaReturnPath(path: string): string {
  const trimmed = path.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/inbox';
  return trimmed.split('?')[0] || '/inbox';
}

export function buildMetaOAuthSuccessRedirect(origin: string, returnPath: string): string {
  const sep = returnPath.includes('?') ? '&' : '?';
  return `${origin}${returnPath}${sep}meta_inbox=connected`;
}

export function buildMetaOAuthPickerRedirect(
  origin: string,
  returnPath: string,
  pickerState: string
): string {
  const sep = returnPath.includes('?') ? '&' : '?';
  return `${origin}${returnPath}${sep}meta_inbox=select_page&meta_picker=${encodeURIComponent(pickerState)}`;
}

export function buildMetaOAuthErrorRedirect(
  origin: string,
  returnPath: string,
  code: string
): string {
  const sep = returnPath.includes('?') ? '&' : '?';
  return `${origin}${returnPath}${sep}meta_inbox_error=${encodeURIComponent(code)}`;
}
