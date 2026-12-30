import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DecisionCard } from '@/features/dashboard/agents/components/DecisionCard';
import type {
  Decision,
  MaintenanceDecision,
  MemoryDecision,
} from '@/features/dashboard/agents/lib/agentDecisionsApi';

function noteDecision(patch: Partial<MemoryDecision> = {}): MemoryDecision {
  return {
    id: 'n1',
    propertyId: 'p1',
    actionType: 'memory.remember',
    skillId: 'host_instruction',
    status: 'pending',
    title: 'Our plumber is Mang Jun.',
    summary: 'From what you told the AI',
    rationale: null,
    priority: 'normal',
    certainty: 'clear',
    payload: { content: 'Our plumber is Mang Jun.', kind: 'fact' },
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
    can: { decide: true, undo: true, openChat: false, messageGuest: true },
    ...patch,
  };
}

function renderCard(
  decision: Decision,
  canDecide = true,
  busyAction: 'approve' | 'undo' | null = null
) {
  const actions = {
    onApprove: vi.fn(),
    onEdit: vi.fn(),
    onRevise: vi.fn(),
    onDecline: vi.fn(),
    onUndo: vi.fn(),
  };
  render(
    <DecisionCard
      decision={decision}
      propertyName="Azure Tower"
      canDecide={canDecide}
      canUndoAction={canDecide}
      busyAction={busyAction}
      {...actions}
    />
  );
  return actions;
}

describe('DecisionCard for an AI note', () => {
  it('shows the note with save, edit and decline, and no Tell AI', () => {
    const decision = noteDecision();
    const actions = renderCard(decision);
    expect(
      screen.getByRole('heading', { name: 'Remember this: Our plumber is Mang Jun.' })
    ).toBeTruthy();
    expect(
      screen.getByRole('article', { name: 'Note for Azure Tower: Our plumber is Mang Jun.' })
    ).toBeTruthy();
    expect(screen.getByText('Our plumber is Mang Jun.')).toBeTruthy();
    expect(screen.getByText('Fact')).toBeTruthy();
    expect(screen.getByText('Azure Tower')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tell AI' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    fireEvent.click(screen.getByRole('button', { name: 'Decline' }));
    expect(actions.onApprove).toHaveBeenCalledWith(decision);
    expect(actions.onEdit).toHaveBeenCalledWith(decision);
    expect(actions.onDecline).toHaveBeenCalledWith(decision);
  });

  it('names each note card by its property and full text', () => {
    const long = 'Gate code changes on the first of every month, ask the guard at the lobby desk.';
    renderCard(noteDecision({ id: 'n2', payload: { content: long, kind: 'fact' } }));
    expect(screen.getByRole('article', { name: `Note for Azure Tower: ${long}` })).toBeTruthy();
  });

  it('hides the buttons for members who cannot save notes', () => {
    renderCard(noteDecision(), false);
    expect(screen.getByText('Our plumber is Mang Jun.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Save note' })).toBeNull();
  });

  it('spins only the button that is running', () => {
    renderCard(noteDecision(), true, 'approve');
    const save = screen.getByRole('button', { name: 'Save note' });
    expect(save.querySelector('.animate-spin')).toBeTruthy();
    expect((save as HTMLButtonElement).disabled).toBe(true);
    const edit = screen.getByRole('button', { name: 'Edit' });
    expect(edit.querySelector('.animate-spin')).toBeNull();
    expect((edit as HTMLButtonElement).disabled).toBe(true);
  });

  it('spins undo while a saved note is being undone', () => {
    renderCard(
      noteDecision({
        status: 'executed',
        decidedAt: new Date().toISOString(),
        undoUntil: new Date(Date.now() + 3600_000).toISOString(),
        result: { memory_id: 'm1' },
      }),
      true,
      'undo'
    );
    const undo = screen.getByRole('button', { name: 'Undo' });
    expect(undo.querySelector('.animate-spin')).toBeTruthy();
  });

  it('offers undo on a saved note inside the undo window', () => {
    const decision = noteDecision({
      status: 'executed',
      decidedAt: new Date().toISOString(),
      undoUntil: new Date(Date.now() + 3600_000).toISOString(),
      result: { memory_id: 'm1' },
    });
    const actions = renderCard(decision);
    expect(screen.queryByRole('button', { name: 'Save note' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(actions.onUndo).toHaveBeenCalledWith(decision);
  });
});

const GUEST_NOTE = "Thanks for letting us know. We've scheduled a fix for Sat, Jan 2.";

function maintenanceDecision(messageGuest: boolean, patch = {}): MaintenanceDecision {
  return {
    ...noteDecision(),
    actionType: 'maintenance.create_item',
    title: 'Plumbing issue reported by a guest',
    payload: {
      label: 'Plumbing issue reported by a guest',
      category: 'Plumbing',
      priority: 'high',
      scheduled_on: '2027-01-02',
      notes: 'From your notes: Call Mang Jun first.',
      conversation_id: 'c1',
      notify_guest: true,
      guest_note: GUEST_NOTE,
    },
    can: { decide: true, undo: true, openChat: true, messageGuest },
    ...patch,
  } as MaintenanceDecision;
}

describe('DecisionCard for a maintenance item', () => {
  it('shows the notes and the exact guest message before approval', () => {
    renderCard(maintenanceDecision(true));
    expect(screen.getByText('From your notes: Call Mang Jun first.')).toBeTruthy();
    expect(screen.getByText(GUEST_NOTE)).toBeTruthy();
  });

  it('shows every guest message merged into the card, with a count', () => {
    const evidence = ['The sink drips.', 'Now the toilet leaks too.'].map((excerpt, i) => ({
      kind: 'message' as const,
      messageId: `m${i}`,
      excerpt,
    }));
    renderCard(maintenanceDecision(true, { evidence }));
    expect(screen.getByText('2 guest messages')).toBeTruthy();
    expect(screen.getByText('The sink drips.')).toBeTruthy();
    expect(screen.getByText('Now the toilet leaks too.')).toBeTruthy();
  });

  it('tells members without Messages access how many there are, not the words', () => {
    const evidence = [0, 1].map((i) => ({
      kind: 'message' as const,
      messageId: `m${i}`,
      excerpt: null,
    }));
    renderCard(maintenanceDecision(false, { evidence }));
    expect(screen.getByText('2 guest messages')).toBeTruthy();
    expect(screen.queryByRole('blockquote')).toBeNull();
  });

  it('does not promise a guest message to someone who cannot send it', () => {
    renderCard(maintenanceDecision(false));
    expect(screen.queryByText(GUEST_NOTE)).toBeNull();
    expect(screen.getByText('Not sent. You cannot message guests.')).toBeTruthy();
  });

  it('says when the guest was not updated', () => {
    renderCard(
      maintenanceDecision(false, {
        status: 'executed',
        decidedAt: '2026-12-30T04:00:00Z',
        result: { guest_note: 'no_permission' },
      })
    );
    expect(screen.getByText(/Guest not updated/)).toBeTruthy();
  });
});
