import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { normalizeUpstreamHtmlError } from './upstreamHtmlError.ts';

Deno.test('normalizeUpstreamHtmlError condenses a 522 HTML page to its title', () => {
  const html = `<!DOCTYPE html>
<!--[if lt IE 7]> <html class="no-js ie6 oldie" lang="en-US"> <![endif]-->
<html lang="en-US">
<head>
<title>supabase.co | 522: Connection timed out</title>
</head>
<body><h1>Connection timed out</h1>${'x'.repeat(2000)}</body>
</html>`;
  const error = normalizeUpstreamHtmlError(new Error(html));
  assertEquals(error.message, 'Upstream gateway error: supabase.co | 522: Connection timed out');
});

Deno.test('normalizeUpstreamHtmlError leaves ordinary errors alone', () => {
  const original = new Error('duplicate key value violates unique constraint');
  assertEquals(normalizeUpstreamHtmlError(original), original);
  assertEquals(normalizeUpstreamHtmlError('').message, 'Upstream request failed');
});
