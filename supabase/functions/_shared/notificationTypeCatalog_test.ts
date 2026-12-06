import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { NOTIFICATION_TYPES } from './notificationService.ts';

/**
 * The DB CHECK constraint drifted behind this union once already: parking cancellation,
 * refund-due and cancellation-request notifications were silently rejected. The migration is
 * the source of truth for the constraint; this test fails when a type is added without it.
 *
 * Reads the **latest** migration that defines the catalog, so a new migration that re-adds
 * the constraint does not leave the test pinned to an old file.
 */
Deno.test('every notification type is allowed by the latest catalog migration', async () => {
  const migrationsUrl = new URL('../../migrations/', import.meta.url);
  const candidates: string[] = [];
  for await (const entry of Deno.readDir(migrationsUrl)) {
    if (!entry.isFile || !entry.name.endsWith('.sql')) continue;
    const sql = await Deno.readTextFile(new URL(entry.name, migrationsUrl));
    if (sql.includes('notifications_type_check')) candidates.push(entry.name);
  }
  candidates.sort();
  const latest = candidates[candidates.length - 1];
  assert(latest, 'no migration defines notifications_type_check');

  const sql = await Deno.readTextFile(new URL(latest, migrationsUrl));
  const inMigration = new Set([...sql.matchAll(/'([a-z0-9_]+)'/g)].map((match) => match[1]));
  for (const type of NOTIFICATION_TYPES) {
    assert(inMigration.has(type), `notification type "${type}" is missing from ${latest}`);
  }
  assertEquals(NOTIFICATION_TYPES.length, new Set(NOTIFICATION_TYPES).size);
});
