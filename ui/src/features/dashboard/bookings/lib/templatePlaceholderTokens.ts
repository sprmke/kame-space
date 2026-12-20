/** Match Telegram template editor highlight styling. */
export const TEMPLATE_PLACEHOLDER_HIGHLIGHT_CLASS = 'template-token-highlight';

export const TEMPLATE_PLACEHOLDER_HIGHLIGHT_CLASS_PREVIEW =
  'rounded-sm bg-primary/15 font-medium text-primary';

export const TEMPLATE_PLACEHOLDER_HIGHLIGHT_CLASS_EDIT =
  'rounded-sm bg-primary/15 font-medium text-primary [box-decoration-break:clone]';

export const TEMPLATE_PLACEHOLDER_TOKEN_PATTERN = /\{\{[^}]+\}\}/g;
const TOKEN_TEST = /^\{\{[\w-]+\}\}$/;

export function extractPlaceholderKey(token: string): string | null {
  if (!TOKEN_TEST.test(token)) return null;
  return token.slice(2, -2).trim().replace(/-/g, '_');
}

export function isKnownTemplatePlaceholderToken(
  token: string,
  validKeys?: ReadonlySet<string>
): boolean {
  const key = extractPlaceholderKey(token);
  if (!key) return false;
  if (!validKeys || validKeys.size === 0) return true;
  return validKeys.has(key);
}

/** Wrap `{{tokens}}` in HTML for read-only display (standard template preview). */
export function highlightPlaceholdersInHtml(html: string, validKeys?: ReadonlySet<string>): string {
  return html.replace(TEMPLATE_PLACEHOLDER_TOKEN_PATTERN, (match) => {
    if (!isKnownTemplatePlaceholderToken(match, validKeys)) return match;
    return `<mark class="${TEMPLATE_PLACEHOLDER_HIGHLIGHT_CLASS}">${match}</mark>`;
  });
}
