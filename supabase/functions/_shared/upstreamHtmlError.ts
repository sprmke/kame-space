/**
 * Turn a gateway's HTML error page (for example Supabase's 522 timeout page) into a
 * short, readable Error message so Sentry and logs do not store the whole HTML document.
 */
export function normalizeUpstreamHtmlError(error: unknown): Error {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  const trimmed = raw.trim();
  if (!/^(?:<!doctype\s+html|<html\b)/i.test(trimmed)) {
    return error instanceof Error ? error : new Error(raw || 'Upstream request failed');
  }
  const titleMatch = trimmed.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch?.[1]?.replace(/\s+/g, ' ').trim().slice(0, 160) ?? '';
  if (title) return new Error(`Upstream gateway error: ${title}`);
  const status = trimmed.match(/\b(5\d\d)\b/)?.[1];
  return new Error(status ? `Upstream gateway error ${status}` : 'Upstream gateway error');
}
