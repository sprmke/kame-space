import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { CONTINUE_REST_ACTION } from '../../_shared/dashboardAssistantResponseShape.ts';
import { getMountedEdgeHandler } from '../../_shared/serveEdge.ts';
import { authenticatedPostContract } from '../harness/authenticatedPostContract.ts';

const FN = 'dashboard-assistant-chat';

authenticatedPostContract(FN);

const USER = '11111111-1111-4111-8111-111111111111';
const ORG = { id: 'org-1', owner_id: USER, name: 'Own', slug: 'own', settings: {} };

/** The rows the handler needs to get to the model call; every other table is empty. */
const ROWS: Record<string, unknown> = {
  organizations: ORG,
  ai_dashboard_assistant_global_settings: { enabled: true },
  ai_dashboard_assistant_org_settings: { enabled: true },
  properties: { id: 'property-1' },
  pricing_plans: { id: 'plan-1', code: 'plan', features: { aiDashboardAssistant: true } },
  ai_dashboard_assistant_conversations: { id: 'conversation-1', user_id: USER },
  ai_dashboard_assistant_messages: { id: 'message-1' },
};

/** The chat's earlier messages. The database client is cached, so every mock shares this. */
let earlier: Record<string, unknown>[] = [];
// deno-lint-ignore no-explicit-any
let savedAnswer: any = null;

async function tableResponse(url: URL, request: Request): Promise<Response> {
  const table = url.pathname.replace('/rest/v1/', '');
  const row = ROWS[table];
  if (table === 'ai_dashboard_assistant_messages' && request.method === 'POST') {
    const message = await request.json();
    if (message.role === 'assistant') savedAnswer = message;
  }
  if (request.headers.get('accept')?.includes('vnd.pgrst.object'))
    return Response.json(row ?? null);
  if (table === 'ai_dashboard_assistant_messages') return Response.json(earlier);
  return Response.json(row ? [row] : []);
}

Deno.test(`${FN} answers 499 when a JSON request is cancelled`, async () => {
  await import(`../../${FN}/index.ts`);
  const cancel = new AbortController();
  const contractFetch = globalThis.fetch;
  const key = Deno.env.get('GEMINI_API_KEY');
  let modelCalls = 0;
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.hostname === 'generativelanguage.googleapis.com') {
      modelCalls++;
      cancel.abort();
      return Promise.reject(new DOMException('cancelled', 'AbortError'));
    }
    if (url.pathname === '/auth/v1/user') {
      return Promise.resolve(Response.json({ id: USER, email: 'owner@example.test' }));
    }
    return tableResponse(url, request);
  }) as typeof fetch;
  Deno.env.set('GEMINI_API_KEY', 'test-key');
  try {
    const response = await getMountedEdgeHandler(FN)!(
      new Request(`http://127.0.0.1:54321/${FN}`, {
        method: 'POST',
        headers: { authorization: 'Bearer session', 'content-type': 'application/json' },
        body: JSON.stringify({ orgSlug: 'own', message: 'Which bookings need my review?' }),
        signal: cancel.signal,
      })
    );
    const body = await response.json();
    assertEquals([modelCalls, response.status, body.error], [1, 499, 'Request cancelled']);
  } finally {
    globalThis.fetch = contractFetch;
    if (key) Deno.env.set('GEMINI_API_KEY', key);
    else Deno.env.delete('GEMINI_API_KEY');
  }
});

type ToolCall = { name: string; args: Record<string, unknown> };
const plan = (...goals: string[]): ToolCall => ({ name: 'plan_task', args: { goals } });

/** One streamed turn: Gemini makes these calls, one a round, then goes down and Claude answers. */
async function streamedTurn(calls: ToolCall[], message = 'List what is open') {
  await import(`../../${FN}/index.ts`);
  const contractFetch = globalThis.fetch;
  const keys = { GEMINI_API_KEY: 'k', GEMINI_API_KEYS: '', ANTHROPIC_API_KEY: 'k' };
  const before = Object.keys(keys).map((name) => [name, Deno.env.get(name)] as const);
  let geminiCalls = 0;
  let prompts = '';
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.hostname === 'generativelanguage.googleapis.com') {
      const functionCall = calls[geminiCalls++];
      const content = { parts: [{ functionCall }] };
      return Promise.resolve(
        functionCall
          ? Response.json({ candidates: [{ content, finishReason: 'STOP' }] })
          : Response.json({ error: { message: 'down' } }, { status: 503 })
      );
    }
    if (url.hostname === 'api.anthropic.com') {
      prompts += String(init?.body);
      const content = [{ type: 'text', text: 'You have nothing open.' }];
      return Promise.resolve(Response.json({ stop_reason: 'end_turn', content }));
    }
    if (url.pathname === '/auth/v1/user') {
      return Promise.resolve(Response.json({ id: USER, email: 'owner@example.test' }));
    }
    return tableResponse(url, request);
  }) as typeof fetch;
  for (const [name, value] of Object.entries(keys)) Deno.env.set(name, value);
  try {
    const response = await getMountedEdgeHandler(FN)!(
      new Request(`http://127.0.0.1:54321/${FN}`, {
        method: 'POST',
        headers: { authorization: 'Bearer session', 'content-type': 'application/json' },
        body: JSON.stringify({ orgSlug: 'own', message, stream: true }),
      })
    );
    const events = (await response.text()).split('\n\n').filter((line) => line);
    const answer = events.find((line) => line.includes('"type":"blocks"')) ?? '';
    return {
      answer,
      prompts,
      live: events.filter((line) => line !== answer).join('\n'),
    };
  } finally {
    globalThis.fetch = contractFetch;
    for (const [name, value] of before) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

Deno.test(`${FN}: Claude finishes a turn when Gemini goes down after its plan`, async () => {
  const goals = ['Look at bookings', 'Look at repairs'];
  const { live, answer } = await streamedTurn([plan(...goals)]);
  assert(answer.includes('You have nothing open.'));
  // The names the model gave its steps wait for the check of the answer.
  assert(live.includes('"label":"Step 1"') && !live.includes('Look at'));
  assert(goals.every((goal) => answer.includes(goal)));
});

const RISKY = 'Refund 98765';
const block = (fields: Record<string, unknown>) => ({
  name: 'respond_with_blocks',
  args: { blocks: [{ type: 'text', text: 'You have nothing open.' }, fields] },
});
const OUT_OF_ROUNDS: ToolCall[] = Array(12).fill(plan('Look at bookings', RISKY));
const NOTHING_OPEN = 'You have nothing open.';
for (const [name, calls, text] of [
  ['of a finished turn', [plan('Look at bookings', RISKY)], NOTHING_OPEN],
  [
    'of a turn that runs out of rounds',
    OUT_OF_ROUNDS,
    "I didn't finish every step of your request.",
  ],
  [
    'in a plan card the model wrote',
    [block({ type: 'task_plan', steps: [{ label: RISKY }] })],
    NOTHING_OPEN,
  ],
] as Array<[string, ToolCall[], string]>) {
  Deno.test(`${FN}: a step name ${name} never shows when it needs a check`, async () => {
    const { live, answer } = await streamedTurn(calls);
    assert(answer.includes(text));
    const { content_text, blocks } = savedAnswer;
    assert(!`${live}${answer}${JSON.stringify([content_text, blocks])}`.includes('98765'));
  });
}

Deno.test(
  `${FN}: "Continue with the rest" gives the model the goals behind its numbered steps`,
  async () => {
    await streamedTurn(OUT_OF_ROUNDS);
    // What the select in loadConversationContext reads from the saved row.
    const goal_steps = savedAnswer.tool_calls[0].goalSteps;
    earlier = [{ ...savedAnswer, id: 'message-0', goal_steps }];
    const { live, answer, prompts } = await streamedTurn([], CONTINUE_REST_ACTION.prompt);
    earlier = [];
    assert(prompts.includes(RISKY));
    assert(live.includes('"label":"Step 2"') && !`${live}${answer}`.includes('98765'));
  }
);
