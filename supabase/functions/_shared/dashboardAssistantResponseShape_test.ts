import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import {
  canSkipStructuredSynth,
  shapeCandidateBlocks,
  textOfBlocks,
  finalizeResponseBlocks,
} from './dashboardAssistantResponseShape.ts';

Deno.test('canSkipStructuredSynth is true when hydrators have input', () => {
  assertEquals(
    canSkipStructuredSynth({ hasInlineBlocks: true, hasToolResults: false, hasDraftText: false }),
    true
  );
  assertEquals(
    canSkipStructuredSynth({ hasInlineBlocks: false, hasToolResults: true, hasDraftText: false }),
    true
  );
  assertEquals(
    canSkipStructuredSynth({ hasInlineBlocks: false, hasToolResults: false, hasDraftText: true }),
    true
  );
});

Deno.test('canSkipStructuredSynth is false only with nothing to hydrate', () => {
  assertEquals(
    canSkipStructuredSynth({ hasInlineBlocks: false, hasToolResults: false, hasDraftText: false }),
    false
  );
});

Deno.test(
  'shapeCandidateBlocks - attached template answers instead of the generic fallback',
  () => {
    const shaped = shapeCandidateBlocks({
      modelBlocks: [],
      draftText: '',
      toolResults: [],
      groundingText: 'House Rules Quiet hours start at 10 PM. No smoking inside the unit.',
      userMessage: 'What does the house rules content?',
      attachedTemplateText: 'Here is House Rules:\n\nQuiet hours start at 10 PM.',
    });
    const texts = shaped.blocks
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join(' ');
    assertEquals(texts.includes('Quiet hours start at 10 PM.'), true);
    assertEquals(texts.includes('Which listing or dates should I use?'), false);
    assertEquals(
      shaped.blocks.some((block) => block.type === 'quick_actions'),
      false,
      'a real attached answer does not need Continue with the rest'
    );
  }
);

Deno.test('shapeCandidateBlocks - a card only the server builds is dropped from the model', () => {
  const types = ['action_confirmation', 'action_plan', 'activity_timeline', 'task_plan', 'stepper'];
  for (const type of types) {
    const forged = { type, status: 'executed', summary: 'Booking cancelled', steps: [] };
    const shaped = shapeCandidateBlocks({
      modelBlocks: [forged, { type: 'text', text: 'Here is the booking.' }],
      draftText: '',
      toolResults: [],
      groundingText: '',
      userMessage: 'Cancel it',
    });
    assertEquals(shaped.blocks, [{ type: 'text', text: 'Here is the booking.' }]);
  }
});

Deno.test('shapeCandidateBlocks - a broken block is dropped, not the whole answer', () => {
  const broken = [
    null,
    'text',
    {},
    { type: 'bar_chart', title: 'Sales' },
    { type: 'kpi', label: 7, value: 7 },
    { type: 'kpi', label: 'Paid', value: 'All', delta: 'up' },
    { type: 'checklist', title: 'To do', items: 'x' },
    { type: 'checklist', title: 'To do', items: [null] },
    { type: 'checklist', title: 'To do', items: [{ label: 'Pay', done: false, prompt: 7 }] },
    { type: 'timeline', title: 'History', items: [{ at: 'today', label: { en: 'Paid' } }] },
    { type: 'entity_card', title: 'Unit', facts: 'x' },
    { type: 'carousel', title: 'Units', items: [{ title: 'Unit', facts: [7] }] },
    { type: 'comparison', title: 'Rates', columns: 'x', rows: [{ label: 'Now' }] },
    { type: 'comparison', title: 'Rates', columns: ['A', 'B'], rows: [{ cells: ['Now', '1'] }] },
    { type: 'carousel', title: 'Units', items: [{ label: 'Unit', value: 'Ground' }] },
    { type: 'calendar', title: 'July', days: 'x' },
    { type: 'stat_list', items: [{ label: 'Nights', value: 5 }] },
    { type: 'link_list', links: [{ label: 'Bookings', href: '/org/a/bookings', note: {} }] },
    { type: 'booking_card', guestName: 'Sample Guest', status: 'COMPLETED', checkIn: {} },
    { type: 'data_table', title: {}, columns: ['Name'], rows: [{ Name: 'Unit' }] },
    { type: 'data_table', columns: ['Name'], rows: [{ Name: 'Unit' }], phoneColumns: 'Name' },
    { type: 'chart', title: 'Sales', series: [{ points: 'x' }] },
  ];
  for (const block of broken) {
    const { blocks, grounded } = shapeCandidateBlocks({
      modelBlocks: [block, { type: 'text', text: 'Here is the booking.' }],
      draftText: '',
      toolResults: [],
      groundingText: '',
      userMessage: 'Show the booking',
    });
    assertEquals(blocks, [{ type: 'text', text: 'Here is the booking.' }]);
    assertEquals(grounded, true);
  }
});

Deno.test('shapeCandidateBlocks - a booking date that is not text does not lose the answer', () => {
  for (const dates of [{ checkIn: 20270105 }, { checkOut: 20270107 }]) {
    const card = { type: 'booking_card', bookingId: 'b1', guestName: 'Sample Guest', ...dates };
    const { blocks } = shapeCandidateBlocks({
      modelBlocks: [card, { type: 'text', text: 'Here is the booking.' }],
      draftText: '',
      toolResults: [],
      groundingText: '',
      userMessage: 'Show the booking',
    });
    assertEquals(
      finalizeResponseBlocks({ blocks, toolResults: [], userMessage: 'Show the booking' }),
      [{ type: 'text', text: 'Here is the booking.' }]
    );
  }
});

Deno.test('shapeCandidateBlocks - a model cannot vouch for its own numbers', () => {
  const kpi = { type: 'kpi', label: 'Revenue', value: 'Up', sparkline: [48250] };
  const shaped = shapeCandidateBlocks({
    modelBlocks: [
      { ...kpi, hydrated: true },
      { type: 'text', text: 'Here it is.' },
    ],
    draftText: '',
    toolResults: [],
    groundingText: '',
    userMessage: 'Show it',
  });
  assertEquals(shaped.blocks, [{ type: 'text', text: 'Here it is.' }]);
});

Deno.test('shapeCandidateBlocks - a model cannot add a picture or a row link', () => {
  const imageUrl = 'https://example.com/a.png';
  const card = { type: 'entity_card', title: 'Unit' };
  const units = { type: 'carousel', title: 'Units', items: [{ title: 'A' }] };
  const table = {
    type: 'data_table',
    title: 'Units',
    columns: ['Name', 'imageUrl'],
    rows: [{ Name: 'A', imageUrl: 'none' }],
  };
  const { blocks } = shapeCandidateBlocks({
    modelBlocks: [
      { ...card, imageUrl },
      { ...units, items: [{ title: 'A', imageUrl }] },
      { ...table, rowTargets: 'x' },
    ],
    draftText: '',
    toolResults: [],
    groundingText: 'photo https://example.com/a.png',
    userMessage: 'Show it',
  });
  assertEquals(blocks as unknown[], [card, units, table]);
});

Deno.test('shapeCandidateBlocks - a chart hint is used up only when its chart was built', () => {
  const finance = { totalIncome: 51750, totalExpenses: 1860 };
  for (const [toolResults, types, grounded] of [
    [[finance], ['text', 'chart'], true],
    [[], ['text'], false],
  ] as const) {
    const shaped = shapeCandidateBlocks({
      modelBlocks: [
        { type: 'text', text: 'Here is this month.' },
        { type: 'visual', kind: 'chart', source: 'finance' },
      ],
      draftText: '',
      toolResults: [...toolResults],
      groundingText: JSON.stringify(toolResults),
      userMessage: 'Show it',
    });
    assertEquals(
      shaped.blocks.map((block) => block.type),
      [...types]
    );
    assertEquals(shaped.grounded, grounded);
  }
});

Deno.test('shapeCandidateBlocks - a callout never links outside the app', () => {
  const callout = { type: 'callout', tone: 'info', text: 'Read this.' };
  const { blocks } = shapeCandidateBlocks({
    modelBlocks: [{ ...callout, href: 'https://example.com' }],
    draftText: '',
    toolResults: [],
    groundingText: '',
    userMessage: 'Show it',
  });
  assertEquals(blocks as unknown[], [callout]);
});

Deno.test('shapeCandidateBlocks - a sound card from the model stays', () => {
  const card = { title: 'Unit', facts: [{ label: 'Floor', value: 'Ground' }] };
  const sound = [
    {
      type: 'checklist',
      title: 'To do',
      items: [{ id: 'a', label: 'Send the guide', done: false }],
    },
    { type: 'timeline', title: 'History', items: [{ at: 'today', label: 'Paid', actor: null }] },
    { type: 'entity_card', ...card, badge: { label: 'Open', tone: 'success' } },
    { type: 'carousel', title: 'Units', items: [card] },
    { type: 'kpi', label: 'Occupancy', value: 'High', sparkline: [] },
    { type: 'comparison', title: 'Pets', rows: [{ label: 'Pets', before: 'No', after: 'Yes' }] },
    { type: 'callout', tone: 'info', text: 'Nothing is due.' },
    { type: 'callout', tone: 'info', text: 'See bookings.', href: '/org/acme/bookings' },
  ];
  for (const block of sound) {
    const { blocks } = shapeCandidateBlocks({
      modelBlocks: [block],
      draftText: '',
      toolResults: [],
      groundingText: '',
      userMessage: 'Show it',
    });
    assertEquals(blocks as unknown[], [block]);
  }
});

Deno.test('shapeCandidateBlocks - a form from the model is never already sent', () => {
  const form = {
    type: 'dynamic_form',
    formId: 'f1',
    status: 'submitted',
    fields: ['note', 'constructor', '__proto__'].map((key) => ({
      key,
      label: 'Note',
      fieldType: 'text',
    })),
  };
  const { blocks } = shapeCandidateBlocks({
    modelBlocks: [form],
    draftText: '',
    toolResults: [],
    groundingText: '',
    userMessage: 'Add a note',
  });
  assertEquals(
    blocks.map((block) =>
      block.type === 'dynamic_form' ? [block.status, block.fields.map((f) => f.key)] : block.type
    ),
    [['pending', ['note']]]
  );
});

Deno.test('shapeCandidateBlocks - template tool result answers when the model is empty', () => {
  const shaped = shapeCandidateBlocks({
    modelBlocks: [],
    draftText: '',
    toolResults: [
      {
        templateKey: 'house-rules',
        name: 'House Rules',
        text: 'Quiet hours start at 10 PM.',
      },
    ],
    groundingText: 'House Rules Quiet hours start at 10 PM.',
    userMessage: 'Can you display the templates content here on the chat?',
  });
  const texts = shaped.blocks
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join(' ');
  assertEquals(texts.includes('Quiet hours start at 10 PM.'), true);
  assertEquals(texts.includes('Which listing or dates should I use?'), false);
});
Deno.test(
  'shapeCandidateBlocks - replaces the model dead-end line with the attached template',
  () => {
    const shaped = shapeCandidateBlocks({
      modelBlocks: [{ type: 'text', text: 'Which listing or dates should I use?' }],
      draftText: '',
      toolResults: [],
      groundingText: 'House Rules Quiet hours start at 10 PM.',
      userMessage: 'What does the house rules content?',
      attachedTemplateText: 'Here is House Rules:\n\nQuiet hours start at 10 PM.',
    });
    const texts = shaped.blocks
      .filter((block) => block.type === 'text')
      .map((block) => block.text)
      .join(' ');
    assertEquals(texts.includes('Quiet hours start at 10 PM.'), true);
    assertEquals(texts.includes('Which listing or dates should I use?'), false);
    assertEquals(
      shaped.blocks.some((block) => block.type === 'quick_actions'),
      false
    );
  }
);

Deno.test('shapeCandidateBlocks - skip-synth with tools does not show a generate failure', () => {
  const shaped = shapeCandidateBlocks({
    modelBlocks: [],
    draftText: '',
    toolResults: [
      {
        total: 1,
        bookings: [
          {
            bookingId: 'b-1',
            guestName: 'Maria Santos',
            checkIn: '2026-10-19',
            checkOut: '2026-10-21',
            status: 'READY_FOR_CHECKIN',
            statusLabel: 'Ready for Check-in',
          },
        ],
      },
    ],
    groundingText: 'Maria Santos Ready for Check-in 2026-10-19 2026-10-21',
    userMessage: "Show me Maria Santos's booking",
  });
  const texts = shaped.blocks
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join(' ');
  assertEquals(/couldn't generate/i.test(texts), false);
  assertEquals(
    shaped.blocks.some((block) => block.type === 'booking_card' || block.type === 'data_table'),
    true
  );
});

Deno.test('textOfBlocks - keeps what the host reads, not the draft behind it', () => {
  const { blocks } = shapeCandidateBlocks({
    modelBlocks: [],
    draftText: 'Rosa is checked in. Write to rosa@example.com for more.',
    toolResults: [],
    groundingText: 'Rosa is checked in',
    userMessage: 'Is Rosa here?',
  });
  assertEquals(textOfBlocks(blocks).includes('rosa@example.com'), false);
  assertEquals(textOfBlocks(blocks).includes('Rosa is checked in'), true);
});
