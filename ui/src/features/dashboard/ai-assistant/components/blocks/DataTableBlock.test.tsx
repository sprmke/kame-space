import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';

import { DataTableBlock } from '@/features/dashboard/ai-assistant/components/blocks/DataTableBlock';

describe('DataTableBlock', () => {
  it('renders statuses named like built-in object properties', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <DataTableBlock
            type="data_table"
            title="Bookings"
            columns={['Status']}
            rows={[{ Status: 'constructor' }, { Status: 'toString' }]}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(screen.getByText('constructor')).toBeTruthy();
    expect(screen.getByText('toString')).toBeTruthy();
  });
});
