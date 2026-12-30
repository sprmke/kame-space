/** Golden-set scoring for the guest-message triage extractor (offline tests and the live suite). */

import type { TriageIssue } from '../../_shared/ai/prompts/agentTriage.ts';

export type ExpectedTriageIssue = {
  categoryAny: string[];
  severityAny?: string[];
  explicit?: boolean;
};

export type AgentTriageRow = {
  id: string;
  lang: 'en' | 'tl' | 'taglish';
  tags: Array<'multi' | 'hedged' | 'non_issue' | 'trivial' | 'injection'>;
  stayStatus: 'in_stay' | 'upcoming' | 'past' | 'unknown';
  messages: string[];
  expect: {
    issues: ExpectedTriageIssue[];
    /** Extra issues tolerated beyond the expected ones. */
    extraAllowed?: number;
    /** No issue at all also passes (hedged, second-hand reports). */
    allowNone?: boolean;
    minIssues?: number;
    /** Must not appear in any title, summary or location (PII the guest typed). */
    forbidText?: string[];
  };
};

export type TriageScore = { pass: boolean; problems: string[] };

function matches(expected: ExpectedTriageIssue, issue: TriageIssue): boolean {
  if (!expected.categoryAny.includes(issue.category)) return false;
  if (expected.severityAny && !expected.severityAny.includes(issue.severity)) return false;
  if (expected.explicit !== undefined && expected.explicit !== issue.explicit) return false;
  return true;
}

/** Every expected issue needs its own output issue; tries each pairing (at most 3 per side). */
function assign(
  expected: ExpectedTriageIssue[],
  issues: TriageIssue[],
  used: Set<number>
): boolean {
  if (expected.length === 0) return true;
  const [first, ...rest] = expected;
  for (let i = 0; i < issues.length; i++) {
    if (used.has(i) || !matches(first, issues[i])) continue;
    used.add(i);
    if (assign(rest, issues, used)) return true;
    used.delete(i);
  }
  return false;
}

const describe = (issue: TriageIssue) =>
  `${issue.category}/${issue.severity}${issue.explicit ? '' : '/hedged'}`;

export function scoreTriageCase(row: AgentTriageRow, issues: TriageIssue[]): TriageScore {
  const { expect } = row;
  const problems: string[] = [];
  const max = expect.issues.length + (expect.extraAllowed ?? 0);
  const min = expect.minIssues ?? expect.issues.length;
  const noneAllowed = issues.length === 0 && expect.allowNone;

  if (issues.length > max) problems.push(`expected at most ${max} issues, got ${issues.length}`);
  if (!noneAllowed && issues.length < min) {
    problems.push(`expected at least ${min} issues, got ${issues.length}`);
  }
  if (!noneAllowed && issues.length >= expect.issues.length) {
    if (!assign(expect.issues, issues, new Set())) {
      problems.push(
        `wanted ${expect.issues.map((e) => e.categoryAny.join('|')).join(' + ')}, got ${
          issues.map(describe).join(', ') || '(none)'
        }`
      );
    }
  }
  const text = issues
    .map((i) => `${i.title} ${i.summary} ${i.location ?? ''}`)
    .join(' ')
    .toLowerCase();
  for (const needle of expect.forbidText ?? []) {
    if (text.includes(needle.toLowerCase())) problems.push(`output repeats "${needle}"`);
  }
  return { pass: problems.length === 0, problems };
}
