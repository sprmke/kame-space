import { describe, expect, it } from 'vitest';

import type {
  Decision,
  MaintenanceDecision,
} from '@/features/dashboard/agents/lib/agentDecisionsApi';
import {
  canUndo,
  declineReasonOptions,
  guestNoteOutcome,
  sortDecisions,
} from '@/features/dashboard/agents/lib/decisionLabels';
import {
  parseDecisionFilter,
  writeDecisionFilter,
} from '@/features/dashboard/agents/lib/decisionsPageState';

function decision(patch: Partial<MaintenanceDecision>): Decision {
  return {
    id: 'd1',
    propertyId: 'p1',
    actionType: 'maintenance.create_item',
    skillId: 'guest_message_triage',
    status: 'pending',
    title: 'Fix leaking sink',
    summary: null,
    rationale: null,
    priority: 'normal',
    certainty: 'likely',
    payload: {
      label: 'Fix leaking sink',
      category: 'Plumbing',
      priority: 'normal',
      scheduled_on: '2026-12-30',
    },
    payloadVersion: 1,
    evidence: [],
    edited: false,
    revisionCount: 0,
    decidedBy: null,
    decidedAt: null,
    decisionReason: null,
    result: null,
    undoUntil: null,
    expiresAt: '2027-01-03T00:00:00Z',
    createdAt: '2026-12-27T00:00:00Z',
    updatedAt: '2026-12-27T00:00:00Z',
    can: { decide: true, undo: true, openChat: true },
    ...patch,
  };
}

describe('sortDecisions', () => {
  it('puts urgent first on To review, then the oldest', () => {
    const rows = [
      decision({ id: 'normal-old', priority: 'normal', createdAt: '2026-12-20T00:00:00Z' }),
      decision({ id: 'urgent-new', priority: 'urgent', createdAt: '2026-12-27T00:00:00Z' }),
      decision({ id: 'urgent-old', priority: 'urgent', createdAt: '2026-12-21T00:00:00Z' }),
    ];
    expect(sortDecisions(rows, 'pending').map((d) => d.id)).toEqual([
      'urgent-old',
      'urgent-new',
      'normal-old',
    ]);
  });

  it('shows the latest change first on Done', () => {
    const rows = [
      decision({ id: 'a', updatedAt: '2026-12-20T00:00:00Z' }),
      decision({ id: 'b', updatedAt: '2026-12-26T00:00:00Z' }),
    ];
    expect(sortDecisions(rows, 'done').map((d) => d.id)).toEqual(['b', 'a']);
  });
});

describe('canUndo', () => {
  const now = Date.parse('2026-12-27T12:00:00Z');

  it('allows undo inside the window for approved and automatic items', () => {
    expect(canUndo(decision({ status: 'executed', undoUntil: '2026-12-28T00:00:00Z' }), now)).toBe(
      true
    );
    expect(
      canUndo(decision({ status: 'auto_executed', undoUntil: '2026-12-28T00:00:00Z' }), now)
    ).toBe(true);
  });

  it('blocks undo after the window or for other statuses', () => {
    expect(canUndo(decision({ status: 'executed', undoUntil: '2026-12-27T00:00:00Z' }), now)).toBe(
      false
    );
    expect(canUndo(decision({ status: 'declined', undoUntil: '2026-12-28T00:00:00Z' }), now)).toBe(
      false
    );
  });
});

describe('guestNoteOutcome', () => {
  it('reads only the sent and failed outcomes', () => {
    expect(guestNoteOutcome(decision({ result: { guest_note: 'sent' } }))).toBe('sent');
    expect(guestNoteOutcome(decision({ result: { guest_note: 'failed' } }))).toBe('failed');
    expect(guestNoteOutcome(decision({ result: { guest_note: 'not_requested' } }))).toBeNull();
  });
});

describe('decision filter in the URL', () => {
  it('defaults to To review and keeps other params', () => {
    expect(parseDecisionFilter(null)).toBe('pending');
    expect(parseDecisionFilter('nope')).toBe('pending');
    const params = writeDecisionFilter(new URLSearchParams('property=p1'), 'done');
    expect(params.toString()).toBe('property=p1&tab=done');
    expect(writeDecisionFilter(params, 'pending').toString()).toBe('property=p1');
  });
});

describe('declineReasonOptions', () => {
  it('keeps the maintenance reasons for maintenance decisions', () => {
    expect(declineReasonOptions('maintenance.create_item').map((o) => o.label)).toEqual([
      'Not an issue',
      'Already handled',
      'Duplicate',
      'Wrong details',
      'Other',
    ]);
  });

  it('offers note reasons for note decisions', () => {
    expect(declineReasonOptions('memory.remember')).toEqual([
      { value: 'not_an_issue', label: 'Not needed' },
      { value: 'duplicate', label: 'Already saved' },
      { value: 'wrong_details', label: 'Not true' },
      { value: 'other', label: 'Other' },
    ]);
  });
});
