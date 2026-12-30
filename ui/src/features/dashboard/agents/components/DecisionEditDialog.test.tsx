import type { InputHTMLAttributes } from 'react';

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DecisionEditDialog } from '@/features/dashboard/agents/components/DecisionEditDialog';
import type { MaintenanceDecision } from '@/features/dashboard/agents/lib/agentDecisionsApi';

vi.mock('@/lib/date/manilaPeriod', async (original) => ({
  ...(await original<object>()),
  manilaTodayIso: () => '2026-12-30',
}));

// The real field opens a calendar popover; a plain input keeps these tests on the dialog's own rules.
vi.mock('@/components/ui/iso-date-input', () => ({
  IsoDateInput: (props: InputHTMLAttributes<HTMLInputElement>) => <input {...props} />,
}));

const NOTE = "Thanks for letting us know. We've scheduled a fix for Sat, Jan 2.";

function renderDialog(messageGuest = true) {
  const onApprove = vi.fn().mockResolvedValue(true);
  const decision = {
    id: 'd1',
    actionType: 'maintenance.create_item',
    payload: {
      label: 'Fix sink',
      category: 'Plumbing',
      priority: 'high',
      scheduled_on: '2027-01-02',
      notes: null,
      conversation_id: 'c1',
      notify_guest: true,
      guest_note: NOTE,
    },
    can: { decide: true, undo: true, openChat: true, messageGuest },
  } as unknown as MaintenanceDecision;
  render(
    <DecisionEditDialog
      decision={decision}
      onOpenChange={vi.fn()}
      onApprove={onApprove}
      saving={false}
    />
  );
  return onApprove;
}

const approveButton = () =>
  screen.getByRole('button', { name: 'Approve with changes' }) as HTMLButtonElement;

describe('DecisionEditDialog', () => {
  it('shows and sends the guest message for the new date', () => {
    const onApprove = renderDialog();
    expect(screen.getByText(NOTE)).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2027-01-04' } });
    const updated = "Thanks for letting us know. We've scheduled a fix for Mon, Jan 4.";
    expect(screen.getByText(updated)).toBeTruthy();
    fireEvent.click(approveButton());
    expect(onApprove.mock.calls[0][1]).toMatchObject({
      scheduled_on: '2027-01-04',
      guest_note: updated,
    });
  });

  it('does not accept a past date', () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText('Date'), { target: { value: '2026-12-29' } });
    expect(approveButton().disabled).toBe(true);
  });

  it('hides the guest message from someone who cannot send it', () => {
    renderDialog(false);
    expect(screen.queryByText('Let the guest know')).toBeNull();
    expect(screen.queryByText(NOTE)).toBeNull();
  });
});
