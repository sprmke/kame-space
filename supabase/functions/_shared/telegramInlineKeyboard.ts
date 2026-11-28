/**
 * Telegram Bot API inline URL buttons for host notification CTAs.
 * Keep labels short; URL must be http(s).
 */

export type TelegramUrlButton = {
  text: string;
  url: string;
};

const HTTP_URL = /^https?:\/\/\S+/i;

export function isTelegramHttpUrl(url: string): boolean {
  return HTTP_URL.test(url.trim());
}

/** Build `reply_markup` for sendMessage. Returns undefined when no valid buttons. */
export function telegramReplyMarkup(
  buttons: TelegramUrlButton[] | null | undefined
): { inline_keyboard: Array<Array<{ text: string; url: string }>> } | undefined {
  if (!buttons?.length) return undefined;
  const row = buttons
    .map((b) => ({
      text: String(b.text ?? '')
        .trim()
        .slice(0, 64),
      url: String(b.url ?? '').trim(),
    }))
    .filter((b) => b.text.length > 0 && isTelegramHttpUrl(b.url));
  if (!row.length) return undefined;
  return { inline_keyboard: [row] };
}

/**
 * Drop a trailing bare URL line that matches the CTA URL so legacy templates
 * that still embed `{{booking_link}}` do not duplicate the inline button.
 */
export function stripTrailingMatchingUrl(text: string, url: string): string {
  const trimmedUrl = url.trim();
  if (!trimmedUrl) return text;
  const escaped = trimmedUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(`(?:\\n|\\r\\n)*${escaped}\\s*$`), '').trimEnd();
}
