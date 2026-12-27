import '../testSupabaseEnv.ts';
import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { AGENT_REVISE_PROMPT, buildRevisePrompt } from './agentRevise.ts';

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
  assertEquals(AGENT_REVISE_PROMPT.version, '2026-12-27.1');
});
