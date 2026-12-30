import { describe, expect, it } from 'vitest';

import type {
  Decision,
  MaintenanceDecision,
} from '@/features/dashboard/agents/lib/agentDecisionsApi';
import {
  canUndo,
  declineReasonOptions,
  guestNoteOutcomeLabel,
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
    can: { decide: true, undo: true, openChat: true, messageGuest: true },
    ...patch,
  };
}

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

describe('guestNoteOutcomeLabel', () => {
  it('says when a requested guest update was sent, failed or skipped', () => {
    const label = (guest_note: string) =>
      guestNoteOutcomeLabel(decision({ result: { guest_note } }));
    expect(label('sent')).toBe('Guest updated');
    expect(label('failed')).toBe('Guest update did not send');
    expect(label('no_permission')).toBe('Guest not updated');
    expect(label('not_requested')).toBeNull();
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
