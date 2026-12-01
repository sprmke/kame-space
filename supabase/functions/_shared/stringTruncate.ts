/**
 * Truncate a string to at most `maxUnits` UTF-16 code units without splitting a
 * surrogate pair. `String.prototype.slice` counts UTF-16 units, so cutting an
 * emoji or Mathematical Bold letter mid-pair leaves an unpaired surrogate.
 * `JSON.stringify` then emits a lone `\ud800`-range escape that PostgREST
 * rejects as PGRST102 "Empty or invalid json" when the body is an RPC arg.
 */
export function truncateUtf16Safe(value: string, maxUnits: number): string {
  if (maxUnits <= 0) return '';
  if (value.length <= maxUnits) return value;
  let end = maxUnits;
  const last = value.charCodeAt(end - 1);
  // High surrogate (U+D800–U+DBFF) with its low pair cut off.
  if (last >= 0xd800 && last <= 0xdbff) end -= 1;
  return value.slice(0, end);
}
