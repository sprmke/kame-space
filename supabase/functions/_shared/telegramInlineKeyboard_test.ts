import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  isTelegramHttpUrl,
  stripTrailingMatchingUrl,
  telegramReplyMarkup,
} from './telegramInlineKeyboard.ts';

Deno.test('telegramReplyMarkup builds a single URL row', () => {
  const markup = telegramReplyMarkup([
    { text: 'Open booking', url: 'https://kamespace.com/org/demo/bookings/1' },
  ]);
  assertEquals(markup, {
    inline_keyboard: [
      [{ text: 'Open booking', url: 'https://kamespace.com/org/demo/bookings/1' }],
    ],
  });
});

Deno.test('telegramReplyMarkup skips invalid buttons', () => {
  assertEquals(telegramReplyMarkup([{ text: '', url: 'https://x.com' }]), undefined);
  assertEquals(telegramReplyMarkup([{ text: 'Open', url: 'not-a-url' }]), undefined);
  assertEquals(isTelegramHttpUrl('https://ok.com'), true);
});

Deno.test('stripTrailingMatchingUrl removes only the trailing CTA URL', () => {
  const url = 'https://kamespace.com/bookings/abc';
  const body = `Guest: Juan\n\n${url}`;
  assertEquals(stripTrailingMatchingUrl(body, url), 'Guest: Juan');
  assertEquals(stripTrailingMatchingUrl('Guest: Juan', url), 'Guest: Juan');
});
