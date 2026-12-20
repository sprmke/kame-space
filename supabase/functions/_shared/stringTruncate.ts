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
  const end = isHighSurrogate(value.charCodeAt(maxUnits - 1)) ? maxUnits - 1 : maxUnits;
  return value.slice(0, end);
}

function isHighSurrogate(code: number): boolean {
  return code >= 0xd800 && code <= 0xdbff;
}
