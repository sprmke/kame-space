import '../testSupabaseEnv.ts';
import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  AGENT_REVISE_PROMPT,
  buildRevisePrompt,
  rememberFromInstruction,
  revisableSchema,
} from './agentRevise.ts';

Deno.test('buildRevisePrompt: asks for a lasting fact and keeps guest fields out', () => {
  const prompt = buildRevisePrompt({
    todayYmd: '2026-12-27',
    current: {
      label: 'Fix leaking sink',
      conversation_id: 'c1',
      guest_note: 'Thanks for letting us know.',
      notify_guest: true,
    },
    instruction: "Call Mang Jun, he's our plumber",
  });
  assertStringIncludes(prompt.system, '"remember"');
  assertStringIncludes(prompt.user, 'Host instruction: "Call Mang Jun, he\'s our plumber"');
  assertEquals(prompt.user.includes('conversation_id'), false);
  assertEquals(prompt.user.includes('Thanks for letting us know'), false);
  assertEquals(AGENT_REVISE_PROMPT.version, '2026-12-27.2');
});

Deno.test('rememberFromInstruction: keeps a fact the host typed', () => {
  assertEquals(
    rememberFromInstruction('  Our plumber is Mang Jun.  ', "Call Mang Jun, he's our plumber"),
    'Our plumber is Mang Jun.'
  );
});

Deno.test('rememberFromInstruction: drops a note taken from the guest text in the draft', () => {
  // The draft notes quote the guest ("the wifi password is guest1234"); the host only moved the date.
  assertEquals(
    rememberFromInstruction('The wifi password is guest1234.', 'Move it to Monday'),
    null
  );
  assertEquals(
    rememberFromInstruction('The wifi password is 1234', 'Call the guest about the wifi'),
    null,
    'one shared word out of three is not enough'
  );
  assertEquals(rememberFromInstruction(null, 'Move it to Monday'), null);
  assertEquals(rememberFromInstruction('   ', 'Call Mang Jun'), null);
});

Deno.test('rememberFromInstruction: guest details never ride along with host words', () => {
  // The host asked to remember the gate code; the code itself only appears in the guest's text.
  assertEquals(rememberFromInstruction('The gate code is 4821', 'Remember the gate code'), null);
  assertEquals(rememberFromInstruction('The PIN is 12', 'remember the pin'), null);
  assertEquals(
    rememberFromInstruction(
      'Maria from unit 5 has the spare key',
      'remember who has the spare key'
    ),
    null
  );
  assertEquals(
    rememberFromInstruction('The gate code is 4821', 'Remember the gate code is 4821'),
    'The gate code is 4821'
  );
});

Deno.test('rememberFromInstruction: keeps the host meaning and short names', () => {
  assertEquals(rememberFromInstruction('Call Mang Jun', 'Do not call Mang Jun'), null);
  assertEquals(rememberFromInstruction("Don't call Mang Jun", 'Call Mang Jun for leaks'), null);
  assertEquals(
    rememberFromInstruction('Jo has the spare key', 'remember who has the spare key'),
    null
  );
  assertEquals(
    rememberFromInstruction('Never call Mang Jun after 9pm', 'Never call Mang Jun after 9pm'),
    'Never call Mang Jun after 9pm'
  );
  assertEquals(
    rememberFromInstruction('Jo is our plumber', "Call Jo, she's our plumber"),
    'Jo is our plumber'
  );
});

Deno.test('revise output without remember still parses (a model may leave it out)', () => {
  const parsed = revisableSchema.safeParse({
    label: 'Fix the leak',
    category: 'Plumbing',
    priority: 'high',
    scheduled_on: '2026-12-28',
    notes: null,
    recurrence_interval: null,
  });
  assertEquals(parsed.success, true);
});

Deno.test('rememberFromInstruction: contractions count as negations', () => {
  assertEquals(
    rememberFromInstruction('Mang Jun can fix the aircon', "Mang Jun can't fix the aircon"),
    null
  );
  assertEquals(
    rememberFromInstruction('Pedro should call first', "Pedro shouldn't call first"),
    null
  );
  assertEquals(
    rememberFromInstruction("Mang Jun can't fix the aircon", "Mang Jun can't fix the aircon"),
    "Mang Jun can't fix the aircon"
  );
});
