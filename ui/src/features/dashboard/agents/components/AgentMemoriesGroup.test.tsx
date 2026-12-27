import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type {
  AgentMemoriesResponse,
  AgentMemory,
} from '@/features/dashboard/agents/lib/agentMemoriesApi';

let agentsEnabled = true;
let memories: AgentMemoriesResponse | undefined;
const mutateAsync = vi.fn();

vi.mock('@/features/dashboard/org/lib/adminApiScope', () => ({ useOrgSlugParam: () => 'org-a' }));
vi.mock('@/features/dashboard/agents/hooks/useAgentSettings', () => ({
  useAgentSettings: () => ({
    data: { settings: { enabled: agentsEnabled }, planEligible: true },
  }),
}));
vi.mock('@/features/dashboard/agents/hooks/useAgentMemories', () => ({
  useAgentMemories: () => ({
    data: memories,
    isLoading: !memories,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  }),
  useAgentMemoryMutation: () => ({ mutateAsync, isPending: false }),
}));
vi.mock('@/hooks/useMediaQuery', () => ({ useIsBelowLg: () => false }));

const { AgentMemoriesGroup } =
  await import('@/features/dashboard/agents/components/AgentMemoriesGroup');

const PROPERTIES = [
  { id: 'p1', name: 'Azure Tower' },
  { id: 'p2', name: 'Beach House' },
  { id: 'p3', name: 'Zebra Villa' },
];

function memory(partial: Partial<AgentMemory>): AgentMemory {
  return {
    id: crypto.randomUUID(),
    scope: 'organization',
    propertyId: null,
    conversationId: null,
    kind: 'fact',
    content: 'A note',
    createdAt: '2026-12-27T00:00:00Z',
    updatedAt: '2026-12-27T00:00:00Z',
    ...partial,
  };
}

describe('AgentMemoriesGroup', () => {
  beforeEach(() => {
    agentsEnabled = true;
    memories = {
      memories: [],
      atLimit: false,
      limit: 200,
      editablePropertyIds: ['p1', 'p2', 'p3'],
      canEdit: true,
    };
    mutateAsync.mockReset();
  });

  it('stays hidden while AI agents are off', () => {
    agentsEnabled = false;
    const { container } = render(<AgentMemoriesGroup properties={PROPERTIES} />);
    expect(container.innerHTML).toBe('');
  });

  it('groups notes: all properties first, then each property and its guests', () => {
    memories = {
      atLimit: false,
      limit: 200,
      editablePropertyIds: ['p1', 'p2', 'p3'],
      canEdit: true,
      memories: [
        memory({ scope: 'property', propertyId: 'p3', content: 'Zebra gate sticks' }),
        memory({ scope: 'property', propertyId: 'p2', content: 'Beach plumber is Ana' }),
        memory({ scope: 'property', propertyId: 'p1', content: 'Azure lobby closes at 10' }),
        memory({ content: 'Photos after every repair', kind: 'procedure' }),
        memory({
          scope: 'guest',
          propertyId: 'p1',
          conversationId: 'c1',
          content: 'Prefers mornings',
          kind: 'preference',
        }),
      ],
    };
    render(<AgentMemoriesGroup properties={PROPERTIES} />);
    const sections = screen.getAllByRole('region').map((s) => s.getAttribute('aria-label'));
    expect(sections).toEqual([
      'All properties',
      'Azure Tower',
      'Guests at Azure Tower',
      'Beach House',
      'Zebra Villa',
    ]);
    expect(
      within(screen.getByRole('region', { name: 'All properties' })).getByText('How to')
    ).toBeTruthy();
  });

  it('read-only members see notes without add, edit or remove', () => {
    memories = {
      atLimit: false,
      limit: 200,
      editablePropertyIds: ['p1', 'p2', 'p3'],
      canEdit: false,
      memories: [memory({ content: 'Gate code is 1234' })],
    };
    render(<AgentMemoriesGroup properties={PROPERTIES} />);
    expect(screen.getByText('Gate code is 1234')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add note' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit note' })).toBeNull();
  });

  it('adds an all-properties note with the chosen type', async () => {
    mutateAsync.mockResolvedValue({ memory: memory({}) });
    render(<AgentMemoriesGroup properties={PROPERTIES} />);
    expect(screen.getByText('No notes yet')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    fireEvent.change(await screen.findByLabelText('Note'), {
      target: { value: '  Call Mang Jun first for leaks  ' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'How to' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save note' }));

    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        kind: 'create',
        input: {
          scope: 'organization',
          propertyId: null,
          kind: 'procedure',
          content: 'Call Mang Jun first for leaks',
        },
      })
    );
  });

  it('edits a note and ignores changes that only add spaces', async () => {
    const note = memory({ scope: 'property', propertyId: 'p1', content: 'Gate code is 1234' });
    memories = {
      atLimit: false,
      limit: 200,
      editablePropertyIds: ['p1', 'p2', 'p3'],
      canEdit: true,
      memories: [note],
    };
    mutateAsync.mockResolvedValue({ memory: note });
    render(<AgentMemoriesGroup properties={PROPERTIES} />);
    fireEvent.click(screen.getByRole('button', { name: 'Edit note' }));
    const field = await screen.findByLabelText('Note');
    const save = screen.getByRole('button', { name: 'Save note' });

    fireEvent.change(field, { target: { value: 'Gate code is 1234  ' } });
    expect(save.hasAttribute('disabled')).toBe(true);

    fireEvent.change(field, { target: { value: 'Gate code is 5678' } });
    fireEvent.click(screen.getByRole('radio', { name: 'Preference' }));
    fireEvent.click(save);
    await waitFor(() =>
      expect(mutateAsync).toHaveBeenCalledWith({
        kind: 'update',
        id: note.id,
        patch: { content: 'Gate code is 5678', kind: 'preference' },
      })
    );
  });

  it('hides Add note when the org is at the cap, counting notes this member cannot see', () => {
    memories = {
      atLimit: true,
      limit: 200,
      editablePropertyIds: ['p1'],
      canEdit: true,
      memories: [memory({ content: 'Gate code is 1234' })],
    };
    render(<AgentMemoriesGroup properties={PROPERTIES} />);
    expect(screen.queryByRole('button', { name: 'Add note' })).toBeNull();
    expect(
      screen.getByText('Your organization has 200 notes. Remove one to add another.')
    ).toBeTruthy();
  });

  it('hides edit and remove on notes for listings the member cannot work on', () => {
    memories = {
      atLimit: false,
      limit: 200,
      canEdit: true,
      editablePropertyIds: ['p1'],
      memories: [
        memory({ scope: 'property', propertyId: 'p2', content: 'Beach plumber is Ana' }),
        memory({ scope: 'property', propertyId: 'p1', content: 'Azure lobby closes at 10' }),
      ],
    };
    render(<AgentMemoriesGroup properties={PROPERTIES} />);
    expect(
      within(screen.getByRole('region', { name: 'Beach House' })).queryByRole('button', {
        name: 'Edit note',
      })
    ).toBeNull();
    expect(
      within(screen.getByRole('region', { name: 'Azure Tower' })).getByRole('button', {
        name: 'Edit note',
      })
    ).toBeTruthy();
  });

  it('keeps Save off until the note has three characters', async () => {
    render(<AgentMemoriesGroup properties={PROPERTIES} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    fireEvent.change(await screen.findByLabelText('Note'), { target: { value: 'ok' } });
    expect(screen.getByRole('button', { name: 'Save note' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('At least 3 characters')).toBeTruthy();
  });

  it('counts an emoji as one character, like the server', async () => {
    render(<AgentMemoriesGroup properties={PROPERTIES} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add note' }));
    fireEvent.change(await screen.findByLabelText('Note'), { target: { value: '👍a' } });
    expect(screen.getByRole('button', { name: 'Save note' }).hasAttribute('disabled')).toBe(true);
    expect(screen.getByText('2/500')).toBeTruthy();
  });

  it('at the cap with nothing this member can remove, says who can', () => {
    memories = {
      atLimit: true,
      limit: 200,
      editablePropertyIds: ['p1'],
      canEdit: true,
      memories: [],
    };
    render(<AgentMemoriesGroup properties={PROPERTIES} />);
    expect(screen.queryByText('No notes yet')).toBeNull();
    expect(
      screen.getByText('Your organization has 200 notes. Ask an admin to remove one.')
    ).toBeTruthy();
  });

  it('removes a note after the confirm', async () => {
    const note = memory({ content: 'Old wifi password' });
    memories = {
      atLimit: false,
      limit: 200,
      editablePropertyIds: ['p1', 'p2', 'p3'],
      canEdit: true,
      memories: [note],
    };
    mutateAsync.mockResolvedValue({ memory: note });
    render(<AgentMemoriesGroup properties={PROPERTIES} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove note' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Remove' }));
    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ kind: 'archive', id: note.id }));
  });
});
