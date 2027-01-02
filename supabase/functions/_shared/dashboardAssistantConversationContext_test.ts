import { updateActionPlanBlock } from './dashboardAssistantConfirmBlocks.ts';
import {
  assistantBlocksToSnippet,
  buildConversationSummary,
  collectKnownFacts,
  conversationContextPromptSection,
  loadConversationContext,
  openPlanStepsFromLastAssistantMessage,
  priorMessagesToGeminiHistory,
  type ConversationMessageRow,
} from './dashboardAssistantConversationContext.ts';

function assertEqual(actual: unknown, expected: unknown, label: string): void {
  if (actual !== expected) {
    throw new Error(
      `${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
    );
  }
}

Deno.test('buildConversationSummary keeps host and assistant turns', () => {
  const messages: ConversationMessageRow[] = [
    { id: '1', role: 'user', content_text: 'Show Jane bookings' },
    {
      id: '2',
      role: 'assistant',
      content_text: null,
      blocks: [
        { type: 'text', text: 'Found two stays for Jane.' },
        {
          type: 'quick_actions',
          actions: [{ label: 'Jane · Aug 19–Aug 20 · Pending Review', prompt: 'x' }],
        },
      ],
    },
    { id: '3', role: 'user', content_text: 'Jane · Aug 19–Aug 20 · Pending Review' },
  ];
  const summary = buildConversationSummary(messages);
  assertEqual(summary.includes('Host: Show Jane bookings'), true, 'user line');
  assertEqual(summary.includes('Assistant: Found two stays for Jane.'), true, 'assistant line');
  assertEqual(summary.includes('Jane · Aug 19–Aug 20'), true, 'chip context');
});

Deno.test('priorMessagesToGeminiHistory starts with user and merges same roles', () => {
  const history = priorMessagesToGeminiHistory([
    { id: 'a', role: 'assistant', content_text: 'orphan' },
    { id: 'b', role: 'user', content_text: 'first' },
    { id: 'c', role: 'user', content_text: 'second' },
    {
      id: 'd',
      role: 'assistant',
      content_text: 'reply',
      blocks: [{ type: 'text', text: 'reply' }],
    },
  ]);
  assertEqual(history[0]?.role, 'user', 'starts with user');
  assertEqual(
    history[0] && 'text' in history[0].parts[0] ? history[0].parts[0].text : '',
    'first\nsecond',
    'merged consecutive users'
  );
  assertEqual(history[1]?.role, 'model', 'model turn');
});

Deno.test('a stored draft the host never saw does not reach a later turn', () => {
  const messages: ConversationMessageRow[] = [
    { id: '1', role: 'user', content_text: 'Who is staying?' },
    {
      id: '2',
      role: 'assistant',
      content_text: 'A draft with a guest phone number',
      blocks: [
        { type: 'text', text: "I can't share that response." },
        { type: 'quick_actions', actions: [{ label: 'An unchecked label' }] },
      ],
    },
    { id: '3', role: 'user', content_text: 'Then add two reminders' },
    {
      id: '4',
      role: 'assistant',
      content_text: 'Another draft with a guest phone number',
      blocks: [
        {
          type: 'action_plan',
          status: 'proposed',
          steps: [{ summary: 'Add a filter reminder', status: 'proposed' }],
        },
      ],
    },
    {
      id: '5',
      role: 'assistant',
      content_text: 'A third draft with a guest phone number',
      blocks: [{ type: 'activity', items: [] }],
    },
  ];
  const sent = JSON.stringify([
    buildConversationSummary(messages),
    priorMessagesToGeminiHistory(messages),
  ]);
  assertEqual(sent.includes('phone number'), false, 'draft is not sent');
  assertEqual(sent.includes("I can't share that response."), true, 'shown text is sent');
  assertEqual(sent.includes('Add a filter reminder'), true, 'shown plan is sent');
  assertEqual(sent.includes('unchecked label'), false, 'button label is not sent');
});

Deno.test('a stored draft without blocks is not sent, since the chat never showed it', () => {
  const messages: ConversationMessageRow[] = [
    { id: '1', role: 'user', content_text: 'Who is staying?' },
    { id: '2', role: 'assistant', content_text: 'A draft with a guest phone number', blocks: [] },
    { id: '3', role: 'user', content_text: 'And now?' },
  ];
  const sent = JSON.stringify([
    buildConversationSummary(messages),
    priorMessagesToGeminiHistory(messages),
  ]);
  assertEqual(sent.includes('phone number'), false, 'draft is not sent');
  assertEqual(sent.includes('And now?'), true, 'host text is sent');
});

Deno.test('a plan is quoted as offered, never as done', () => {
  const snippet = assistantBlocksToSnippet([
    {
      type: 'action_plan',
      status: 'completed',
      steps: [
        { summary: `Add a filter reminder ${'x'.repeat(300)}`, status: 'executed' },
        { summary: 'Send the guest a message', status: 'denied' },
      ],
    },
    { type: 'text', text: 'Completed 1 of 2 steps, 1 skipped.' },
  ]);
  assertEqual(snippet.startsWith('Offered for review: Add a filter reminder'), true, 'first step');
  assertEqual(snippet.includes('; Send the guest a message.'), true, 'second step');
  assertEqual(/executed|denied/.test(snippet), false, 'no step status');
  assertEqual(snippet.includes('Completed 1 of 2 steps, 1 skipped.'), true, 'outcome kept');
});

Deno.test('a plan the host cancelled is quoted as cancelled', () => {
  const plan = {
    type: 'action_plan',
    planId: 'p1',
    status: 'proposed',
    steps: [{ stepId: 's1', summary: 'Send the guest a message', status: 'proposed' }],
  };
  const blocks = updateActionPlanBlock([plan], 'p1', {
    status: 'cancelled',
    steps: [{ stepId: 's1', status: 'denied' }],
  });
  assertEqual(
    assistantBlocksToSnippet(blocks),
    'Cancelled by the host: Send the guest a message.',
    'cancelled plan'
  );
});

Deno.test('a plan card without a plan behind it is not quoted', async () => {
  const card = (planId: string, summary: string) => ({
    type: 'action_plan',
    planId,
    status: 'proposed',
    steps: [{ summary }],
  });
  const tables: Record<string, unknown[]> = {
    ai_dashboard_assistant_messages: [
      {
        id: 'm2',
        role: 'assistant',
        blocks: [card('p1', 'Send the guest a message'), card('made-up', 'Delete the listing')],
      },
      { id: 'm1', role: 'user', content_text: 'Tell the guest' },
    ],
    ai_dashboard_assistant_action_plans: [{ id: 'p1' }],
  };
  const sb = (plansFail: boolean) => ({
    from(table: string) {
      const failed = plansFail && table === 'ai_dashboard_assistant_action_plans';
      const answer = failed
        ? { data: null, error: { message: 'timeout' } }
        : { data: tables[table], error: null };
      const query = Object.assign(Promise.resolve(answer), {
        select: () => query,
        eq: () => query,
        order: () => query,
        limit: () => query,
      });
      return query;
    },
  });
  const { summary } = await loadConversationContext(sb(false), 'c1');
  assertEqual(summary.includes('Offered for review: Send the guest a message.'), true, 'real plan');
  assertEqual(summary.includes('Delete the listing'), false, 'made-up plan');
  const unchecked = await loadConversationContext(sb(true), 'c1');
  assertEqual(unchecked.summary, 'Host: Tell the guest', 'plans that cannot be checked');
});

Deno.test('the result of a plan is never cut off by the texts before it', () => {
  const summary = buildConversationSummary([
    {
      id: '1',
      role: 'assistant',
      content_text: null,
      blocks: [
        {
          type: 'action_plan',
          status: 'completed',
          steps: Array.from({ length: 10 }, (_, i) => ({ summary: `Step ${i} ${'x'.repeat(80)}` })),
        },
        { type: 'text', text: `Also still to do: ${'y'.repeat(400)}` },
        { type: 'text', text: 'Completed 9 of 10 steps, 1 failed.' },
      ],
    },
  ]);
  assertEqual(summary.includes('Completed 9 of 10 steps, 1 failed.'), true, 'result');
});

Deno.test('assistantBlocksToSnippet prefers text then titles', () => {
  const snippet = assistantBlocksToSnippet([
    { type: 'stat_list', title: 'This month' },
    { type: 'text', text: 'Net profit is ₱12,000.' },
  ]);
  assertEqual(snippet.includes('This month'), true, 'title');
  assertEqual(snippet.includes('Net profit'), true, 'text');
});

Deno.test('assistantBlocksToSnippet includes flow diagram and map context', () => {
  const snippet = assistantBlocksToSnippet([
    { type: 'flow', title: 'Check-in flow', steps: ['Confirm guest', 'Send guide'] },
    { type: 'diagram', format: 'mermaid', source: 'graph TD;A-->B' },
    {
      type: 'map',
      href: 'https://maps.google.com/?q=14.5995,120.9842',
      lat: 14.5995,
      lng: 120.9842,
      label: 'Makati',
    },
  ]);
  assertEqual(snippet.includes('Check-in flow'), true, 'flow title');
  assertEqual(snippet.includes('Shared a diagram'), true, 'diagram fallback summary');
  assertEqual(snippet.includes('Location: Makati'), true, 'map label');
});

Deno.test('conversationContextPromptSection empty when no summary', () => {
  assertEqual(conversationContextPromptSection(''), '', 'empty');
  assertEqual(
    conversationContextPromptSection('Host: hi').includes('Conversation so far'),
    true,
    'section header'
  );
});

Deno.test('collectKnownFacts flattens entity_refs across recent turns, freshest wins', () => {
  const messages: ConversationMessageRow[] = [
    {
      id: '1',
      role: 'assistant',
      content_text: null,
      entity_refs: [{ kind: 'booking', id: 'b1', label: 'Juan (first mention)' }],
    },
    {
      id: '2',
      role: 'assistant',
      content_text: null,
      entity_refs: [{ kind: 'booking', id: 'b1', label: 'Juan (later mention)' }],
    },
  ];
  const facts = collectKnownFacts(messages);
  assertEqual(facts.length, 1, 'one entity after dedupe');
  assertEqual(facts[0]?.label, 'Juan (later mention)', 'freshest mention wins');
});

Deno.test('collectKnownFacts with no entity_refs anywhere returns []', () => {
  const messages: ConversationMessageRow[] = [
    { id: '1', role: 'user', content_text: 'hi' },
    { id: '2', role: 'assistant', content_text: 'hello' },
  ];
  assertEqual(collectKnownFacts(messages).length, 0, 'empty');
});

Deno.test(
  'openPlanStepsFromLastAssistantMessage returns steps when the last turn left work open',
  () => {
    const messages: ConversationMessageRow[] = [
      { id: '1', role: 'user', content_text: 'do two things' },
      {
        id: '2',
        role: 'assistant',
        content_text: 'I gathered part of that.',
        blocks: [
          { type: 'text', text: 'I gathered part of that.' },
          {
            type: 'task_plan',
            title: 'Working on your request',
            steps: [
              { id: 'g0', label: 'First', status: 'done' },
              { id: 'g1', label: 'Second', status: 'pending' },
            ],
          },
        ],
      },
    ];
    const steps = openPlanStepsFromLastAssistantMessage(messages);
    assertEqual(steps?.length, 2, 'both steps carried');
    assertEqual(steps?.[0]?.status, 'done', 'done step stays done');
    assertEqual(steps?.[1]?.status, 'pending', 'open step stays pending');
  }
);

Deno.test(
  'openPlanStepsFromLastAssistantMessage returns null when the last plan fully completed',
  () => {
    const messages: ConversationMessageRow[] = [
      {
        id: '1',
        role: 'assistant',
        content_text: 'Done.',
        blocks: [
          {
            type: 'task_plan',
            title: 'Working on your request',
            steps: [
              { id: 'g0', label: 'First', status: 'done' },
              { id: 'g1', label: 'Second', status: 'done' },
            ],
          },
        ],
      },
    ];
    assertEqual(openPlanStepsFromLastAssistantMessage(messages), null, 'nothing to resume');
  }
);

Deno.test(
  'openPlanStepsFromLastAssistantMessage returns null when the last assistant turn has no plan block',
  () => {
    const messages: ConversationMessageRow[] = [
      {
        id: '1',
        role: 'assistant',
        content_text: 'Sure, done.',
        blocks: [{ type: 'text', text: 'Sure, done.' }],
      },
    ];
    assertEqual(openPlanStepsFromLastAssistantMessage(messages), null, 'no plan block');
  }
);

Deno.test(
  'openPlanStepsFromLastAssistantMessage only looks at the most recent assistant turn',
  () => {
    const messages: ConversationMessageRow[] = [
      {
        id: '1',
        role: 'assistant',
        content_text: 'Still working.',
        blocks: [
          {
            type: 'task_plan',
            title: 'Working on your request',
            steps: [{ id: 'g0', label: 'Older open step', status: 'pending' }],
          },
        ],
      },
      { id: '2', role: 'user', content_text: 'thanks' },
      {
        id: '3',
        role: 'assistant',
        content_text: 'You are welcome.',
        blocks: [{ type: 'text', text: 'ok' }],
      },
    ];
    assertEqual(
      openPlanStepsFromLastAssistantMessage(messages),
      null,
      'the latest assistant turn has no plan, the older one does not count'
    );
  }
);
