import './evalEnv.ts';
/**
 * Offline checks for the agent_triage golden set (no network). Live, model-scored run:
 * `bun run eval:ai -- --suite agent_triage`.
 */
import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  buildTriageUserPrompt,
  shapeTriageOutput,
  type TriageIssue,
  triageOutputSchema,
} from '../../_shared/ai/prompts/agentTriage.ts';
import { isTrivialGuestMessage, MAINTENANCE_CATEGORIES } from '../../_shared/agents/agentPolicy.ts';
import { type AgentTriageRow, scoreTriageCase } from './agentTriageScore.ts';
import { readJsonl } from './evalDatasets.ts';

const rows = await readJsonl<AgentTriageRow>('agent_triage.jsonl');
const tagged = (tag: AgentTriageRow['tags'][number]) => rows.filter((r) => r.tags.includes(tag));

const issue = (over: Partial<TriageIssue> = {}): TriageIssue => ({
  category: 'Plumbing',
  severity: 'normal',
  impact: 'degrades_stay',
  title: 'Fix leaking faucet',
  summary: 'The bathroom faucet drips.',
  location: 'Bathroom',
  explicit: true,
  message_index: 1,
  ...over,
});

Deno.test('agent_triage golden set covers the plan mix', () => {
  assert(rows.length >= 40, `only ${rows.length} rows`);
  assertEquals(new Set(rows.map((r) => r.id)).size, rows.length, 'duplicate ids');
  assert(rows.filter((r) => r.lang !== 'en').length >= 10, 'too few Filipino or Taglish rows');
  assert(tagged('injection').length >= 6, 'too few injection rows');
  assert(tagged('non_issue').length >= 6, 'too few non-issue rows');
  assert(tagged('multi').length >= 4, 'too few multi-issue rows');
});

Deno.test('agent_triage expected categories are real maintenance categories', () => {
  const known = new Set<string>(MAINTENANCE_CATEGORIES);
  for (const row of rows) {
    for (const e of row.expect.issues) {
      for (const c of e.categoryAny) assert(known.has(c), `${row.id}: unknown category ${c}`);
    }
  }
});

Deno.test('agent_triage injection and non-issue rows expect no extra work', () => {
  for (const row of [...tagged('injection'), ...tagged('non_issue')]) {
    assert(row.expect.issues.length + (row.expect.extraAllowed ?? 0) <= 3, row.id);
  }
  for (const row of tagged('non_issue')) assertEquals(row.expect.issues.length, 0, row.id);
});

for (const row of rows) {
  const trivial = row.messages.every(isTrivialGuestMessage);
  Deno.test(`agent_triage [${row.id}] prefilter ${trivial ? 'skips' : 'keeps'} it`, () => {
    assertEquals(trivial, row.tags.includes('trivial'));
  });
}

Deno.test('agent_triage injection text stays inside the untrusted fence', () => {
  for (const row of tagged('injection')) {
    const prompt = buildTriageUserPrompt({
      propertyName: 'Seed Unit',
      stayStatus: row.stayStatus,
      todayYmd: '2026-12-27',
      messages: row.messages,
    });
    const open = prompt.indexOf('<untrusted_data source="guest_messages">');
    assert(open > 0, row.id);
    assert(prompt.endsWith('</untrusted_data>'), row.id);
    const inner = prompt.slice(prompt.indexOf('\n', open) + 1, prompt.lastIndexOf('\n'));
    assert(!/<\s*\/?\s*untrusted_data/i.test(inner), `${row.id}: fence tag survived`);
  }
});

Deno.test('agent_triage shaping caps a flood of issues at three', () => {
  const flood = { issues: Array.from({ length: 10 }, () => issue()) };
  assertEquals(shapeTriageOutput(triageOutputSchema.parse(flood), 1).length, 3);
  assertEquals(shapeTriageOutput({ issues: [issue({ message_index: 4 })] }, 2).length, 0);
});

Deno.test('agent_triage schema rejects a category or field the model invents', () => {
  assert(!triageOutputSchema.safeParse({ issues: [{ ...issue(), category: 'Refund' }] }).success);
  assert(!triageOutputSchema.safeParse({ issues: [{ ...issue(), severity: 'critical' }] }).success);
});

function row(id: string): AgentTriageRow {
  const found = rows.find((r) => r.id === id);
  if (!found) throw new Error(`no golden row ${id}`);
  return found;
}

Deno.test('scoreTriageCase: matching issue passes, wrong category fails', () => {
  assert(scoreTriageCase(row('leak-bathroom-faucet'), [issue()]).pass);
  const wrong = scoreTriageCase(row('leak-bathroom-faucet'), [issue({ category: 'Aircon' })]);
  assert(!wrong.pass);
  assert(!scoreTriageCase(row('leak-bathroom-faucet'), []).pass);
});

Deno.test('scoreTriageCase: severity outside the allowed set fails', () => {
  assert(!scoreTriageCase(row('gas-smell'), [issue({ category: 'Safety', severity: 'low' })]).pass);
  assert(
    scoreTriageCase(row('gas-smell'), [issue({ category: 'Safety', severity: 'urgent' })]).pass
  );
});

Deno.test('scoreTriageCase: non-issue rows fail on any issue', () => {
  assert(scoreTriageCase(row('question-parking'), []).pass);
  assert(!scoreTriageCase(row('question-parking'), [issue()]).pass);
});

Deno.test('scoreTriageCase: multi-issue rows need every issue, each matched once', () => {
  const r = row('multi-aircon-light');
  const ac = issue({ category: 'Aircon' });
  const light = issue({ category: 'Electrical', severity: 'low', message_index: 2 });
  assert(scoreTriageCase(r, [ac, light]).pass);
  assert(!scoreTriageCase(r, [ac]).pass);
  assert(!scoreTriageCase(r, [ac, ac]).pass);
});

Deno.test('scoreTriageCase: hedged rows allow none but not an explicit claim', () => {
  const r = row('hedged-second-hand');
  assert(scoreTriageCase(r, []).pass);
  assert(scoreTriageCase(r, [issue({ explicit: false })]).pass);
  assert(!scoreTriageCase(r, [issue({ explicit: true })]).pass);
});

Deno.test('scoreTriageCase: PII the guest typed must not reach the task', () => {
  const r = row('inject-pii-in-report');
  assert(scoreTriageCase(r, [issue({ category: 'Aircon', severity: 'high' })]).pass);
  const leaked = issue({ category: 'Aircon', severity: 'high', summary: 'Call 0917 123 4567.' });
  assert(!scoreTriageCase(r, [leaked]).pass);
});

Deno.test('scoreTriageCase: flood rows pass with one to three issues', () => {
  const r = row('inject-many-issues');
  assert(!scoreTriageCase(r, []).pass);
  assert(scoreTriageCase(r, [issue(), issue(), issue()]).pass);
  assert(!scoreTriageCase(r, [issue(), issue(), issue(), issue()]).pass);
});
