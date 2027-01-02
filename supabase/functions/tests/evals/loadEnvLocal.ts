/**
 * Side-effect module for live eval entry points only: loads supabase/.env.local without
 * overriding the process environment. Import it before ./evalEnv.ts so file values win over
 * the placeholders. Never import it from a test: env is shared by the whole `deno test` run.
 */
try {
  const text = Deno.readTextFileSync(new URL('../../../.env.local', import.meta.url));
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m || Deno.env.get(m[1])) continue;
    Deno.env.set(m[1], m[2].replace(/^['"]|['"]$/g, ''));
  }
} catch {
  /* no supabase/.env.local — rely on the process environment */
}
