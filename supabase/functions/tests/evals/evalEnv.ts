/**
 * Side-effect module: import it FIRST in eval entry points. Shared services create their
 * Supabase clients at module load, so env must be populated before those imports evaluate.
 *
 * Also disables the AI response cache so every case measures a fresh model answer.
 *
 * Offline eval tests import this, so it never reads supabase/.env.local (live evals add
 * ./loadEnvLocal.ts). Evals never need the database (billing has no org, the response cache is
 * best-effort), so SUPABASE_URL falls back to the local stack only to satisfy client construction.
 */
if (!Deno.env.get('SUPABASE_URL')) Deno.env.set('SUPABASE_URL', 'http://127.0.0.1:54321');
if (!Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')) {
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'eval-placeholder');
}
Deno.env.set('AI_RESPONSE_CACHE_DISABLED', '1');
