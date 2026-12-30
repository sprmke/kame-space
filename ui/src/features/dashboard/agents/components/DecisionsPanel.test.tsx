import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { DecisionsPanel } from '@/features/dashboard/agents/components/DecisionsPanel';
import { DECISIONS_KEY } from '@/features/dashboard/agents/hooks/useDecisions';
import {
  decide,
  type Decision,
  fetchDecisions,
} from '@/features/dashboard/agents/lib/agentDecisionsApi';

import { useConnectivityStore } from '@/lib/pwa/connectivity';

vi.mock('@/features/dashboard/agents/lib/agentDecisionsApi', async (original) => ({
  ...(await original<object>()),
  fetchDecisions: vi.fn(),
  decide: vi.fn(),
}));

function note(id: string, payloadVersion = 1, content = 'Gate code is at the lobby.'): Decision {
  return {
    id,
    propertyId: 'p1',
    actionType: 'memory.remember',
    skillId: 'host_instruction',
    status: 'pending',
    title: content,
    summary: null,
    rationale: null,
    priority: 'normal',
    certainty: 'clear',
    payload: { content, kind: 'fact' },
    payloadVersion,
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
    can: { decide: true, undo: true, openChat: false, messageGuest: false },
  };
}

function renderPanel(propertyFilter: string | null = null) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <DecisionsPanel
          scope={{ orgSlug: 'acme' }}
          filter="pending"
          onFilterChange={vi.fn()}
          propertyFilter={propertyFilter}
          agentsEnabled
          threadHref={() => null}
        />
      </MemoryRouter>
    </QueryClientProvider>
  );
  return client;
}

async function editNote(text: string) {
  fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
  fireEvent.change(await screen.findByLabelText('Note'), { target: { value: text } });
}

const saveDialog = () =>
  fireEvent.click(
    screen
      .getAllByRole('button', { name: 'Save note' })
      .find((button) => button.closest('[role="dialog"]')) as HTMLElement
  );

describe('DecisionsPanel', () => {
  beforeEach(() => vi.resetAllMocks());

  it('saves a note against the version the draft was opened from', async () => {
    vi.mocked(fetchDecisions).mockResolvedValue({ decisions: [note('n1')], nextCursor: null });
    vi.mocked(decide).mockRejectedValue(new Error('This decision changed.'));
    const client = renderPanel();
    await editNote('My older draft.');

    // Someone else edits the note while this draft is open.
    vi.mocked(fetchDecisions).mockResolvedValue({
      decisions: [note('n1', 2, 'Newer text.')],
      nextCursor: null,
    });
    await client.refetchQueries({ queryKey: DECISIONS_KEY });
    await waitFor(() => expect(screen.getAllByText('Newer text.').length).toBeGreaterThan(0));

    saveDialog();
    await waitFor(() => expect(decide).toHaveBeenCalled());
    expect(vi.mocked(decide).mock.calls[0][0]).toMatchObject({ expectedVersion: 1 });
  });

  it('moves on to the version the server saved for this draft', async () => {
    vi.mocked(fetchDecisions).mockResolvedValue({ decisions: [note('n1')], nextCursor: null });
    vi.mocked(decide).mockRejectedValue(
      Object.assign(new Error('You can keep up to 200 notes.'), { details: { payloadVersion: 2 } })
    );
    renderPanel();
    await editNote('My draft.');
    saveDialog();
    await waitFor(() => expect(decide).toHaveBeenCalledTimes(1));
    await waitFor(() => {
      saveDialog();
      expect(decide).toHaveBeenCalledTimes(2);
    });
    expect(vi.mocked(decide).mock.calls[1][0]).toMatchObject({ expectedVersion: 2 });
  });

  it('asks the server for one property and for the next page', async () => {
    vi.mocked(fetchDecisions).mockImplementation(async (_scope, _filter, options) =>
      options?.cursor
        ? { decisions: [note('n2', 1, 'Second page note.')], nextCursor: null }
        : { decisions: [note('n1')], nextCursor: 'c1' }
    );
    renderPanel('p1');
    fireEvent.click(await screen.findByRole('button', { name: 'Show more' }));
    await screen.findAllByText('Second page note.');
    expect(vi.mocked(fetchDecisions).mock.calls.map((call) => call[2])).toEqual([
      { propertyId: 'p1', cursor: null },
      { propertyId: 'p1', cursor: 'c1' },
    ]);
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('sends the date and message on the card, and asks for another look when they moved', async () => {
    const guestNote = "Thanks for letting us know. We've scheduled a fix for Sat, Jan 2.";
    const card = {
      ...note('d1'),
      actionType: 'maintenance.create_item',
      title: 'Faucet issue',
      payload: {
        label: 'Faucet issue',
        category: 'Plumbing',
        priority: 'high',
        scheduled_on: '2027-01-02',
        conversation_id: 'c1',
        notify_guest: true,
        guest_note: guestNote,
      },
      can: { decide: true, undo: true, openChat: true, messageGuest: true },
    } as Decision;
    vi.mocked(fetchDecisions).mockResolvedValue({ decisions: [card], nextCursor: null });
    vi.mocked(decide).mockRejectedValue(
      Object.assign(new Error('This changed. Look again before approving.'), { code: 'changed' })
    );
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('This changed. Look again.')).toBeTruthy();
    expect(vi.mocked(decide).mock.calls[0][0]).toMatchObject({
      shown: { scheduled_on: '2027-01-02', guest_note: guestNote },
    });
  });

  it('keeps the loaded cards and says so when the next page fails', async () => {
    vi.mocked(fetchDecisions).mockImplementation(async (_scope, _filter, options) => {
      if (options?.cursor) throw new Error('offline');
      return { decisions: [note('n1')], nextCursor: 'c1' };
    });
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Show more' }));
    expect(await screen.findByText('Could not load more.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.getAllByTestId('decision-card')).toHaveLength(1);
  });

  it('turns every write off while offline', async () => {
    vi.mocked(fetchDecisions).mockResolvedValue({ decisions: [note('n1')], nextCursor: null });
    useConnectivityStore.setState({ status: 'offline' });
    try {
      renderPanel();
      await screen.findByText('You are offline.');
      for (const name of ['Save note', 'Edit', 'Decline']) {
        expect(screen.getByRole('button', { name })).toHaveProperty('disabled', true);
      }
    } finally {
      useConnectivityStore.setState({ status: 'online' });
    }
  });

  it('keeps a card busy until its own request ends', async () => {
    vi.mocked(fetchDecisions).mockResolvedValue({
      decisions: [note('n1'), note('n2')],
      nextCursor: null,
    });
    const fail: Record<string, () => void> = {};
    vi.mocked(decide).mockImplementation(
      ({ suggestionId }) =>
        new Promise((_resolve, reject) => {
          fail[suggestionId] = () => reject(new Error('no'));
        })
    );
    renderPanel();
    const [first, second] = await screen.findAllByRole('button', { name: 'Save note' });
    fireEvent.click(first);
    fireEvent.click(second);
    await waitFor(() => expect(Object.keys(fail)).toEqual(['n1', 'n2']));
    expect(first).toHaveProperty('disabled', true);
    fail.n2();
    await waitFor(() => expect(second).toHaveProperty('disabled', false));
    expect(first).toHaveProperty('disabled', true);
  });
});
