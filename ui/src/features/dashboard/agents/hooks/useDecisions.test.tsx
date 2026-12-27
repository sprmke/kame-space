import type { ReactNode } from 'react';

import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DECISIONS_KEY, useDecide } from '@/features/dashboard/agents/hooks/useDecisions';
import { decide } from '@/features/dashboard/agents/lib/agentDecisionsApi';

vi.mock('@/features/dashboard/agents/lib/agentDecisionsApi', () => ({ decide: vi.fn() }));

const LIST_KEY = [...DECISIONS_KEY, 'p:p1', 'pending'];

describe('useDecide', () => {
  it('rejects only after the decisions list has the new version', async () => {
    let serverVersion = 1;
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(
      () => ({
        list: useQuery({
          queryKey: LIST_KEY,
          queryFn: async () => {
            await new Promise((resolve) => setTimeout(resolve, 20));
            return [{ id: 'n1', payloadVersion: serverVersion }];
          },
        }),
        decide: useDecide(),
      }),
      { wrapper }
    );
    await waitFor(() => expect(result.current.list.data?.[0].payloadVersion).toBe(1));

    vi.mocked(decide).mockImplementation(async () => {
      serverVersion = 2;
      throw new Error('You can keep up to 200 notes.');
    });
    await expect(
      result.current.decide.mutateAsync({
        action: 'approve',
        suggestionId: 'n1',
        expectedVersion: 1,
        payload: { content: 'Our plumber is Mang Jun.', kind: 'fact' },
      })
    ).rejects.toThrow('You can keep up to 200 notes.');

    expect(client.getQueryData<{ payloadVersion: number }[]>(LIST_KEY)?.[0].payloadVersion).toBe(2);
  });
});
