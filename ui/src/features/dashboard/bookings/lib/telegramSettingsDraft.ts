/** Value equality for Telegram draft fields; objects compare by JSON shape. */
function valuesEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null) return false;
  if (typeof a !== 'object') return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Merge a refreshed server payload into a dirty draft: fields the user edited
 * (draft differs from the previous baseline) stay local, untouched fields pick
 * up the refreshed value so a full-draft save cannot overwrite newer data.
 */
export function rebaseTelegramDraft<T extends object>(draft: T, baseline: T, refreshed: T): T {
  const draftRecord = draft as Record<string, unknown>;
  const baselineRecord = baseline as Record<string, unknown>;
  const result: Record<string, unknown> = { ...(refreshed as Record<string, unknown>) };
  const keys = new Set([
    ...Object.keys(refreshed),
    ...Object.keys(draft),
    ...Object.keys(baseline),
  ]);
  for (const key of keys) {
    if (!valuesEqual(draftRecord[key], baselineRecord[key])) {
      result[key] = draftRecord[key];
    }
  }
  return result as T;
}

/** True when a Telegram settings PATCH committed but scheduler sync did not acknowledge it. */
export function telegramCronSyncFailed(result: unknown): boolean {
  const { cronSync } = (result ?? {}) as { cronSync?: { ok?: boolean } };
  return Boolean(cronSync && cronSync.ok !== true);
}
