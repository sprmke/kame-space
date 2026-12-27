import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AgentHealthCard } from '@/features/dashboard/super-admin/components/super-admin-ai/AgentHealthCard';
import type { AgentHealth } from '@/features/dashboard/super-admin/hooks/useSuperAdminAiUsage';


const empty: AgentHealth = {
  runs: 0,
  modelRuns: 0,
  failedRuns: 0,
  failureRatePct: null,
  latencyP50Ms: null,
  latencyP95Ms: null,
  credits: 0,
  skipReasons: [],
  errorCodes: [],
  prepared: 0,
  waiting: 0,
  approved: 0,
  approvedEdited: 0,
  declined: 0,
  autoDone: 0,
  undone: 0,
  expired: 0,
  acceptRatePct: null,
  editRatePct: null,
  deadEvents: 0,
  queuedEvents: 0,
};

describe('AgentHealthCard', () => {
  it('says when the numbers could not load', () => {
    render(<AgentHealthCard health={null} />);
    expect(screen.getByText('Could not load agent numbers.')).toBeTruthy();
  });

  it('shows an empty line and no rows before any run', () => {
    render(<AgentHealthCard health={empty} />);
    expect(screen.getByText('No agent runs yet')).toBeTruthy();
    expect(screen.queryByText('Failed runs')).toBeNull();
  });

  it('flags a high failure rate and low host agreement, not healthy numbers', () => {
    const { rerender } = render(
      <AgentHealthCard
        health={{
          ...empty,
          runs: 10,
          modelRuns: 10,
          failedRuns: 1,
          failureRatePct: 10,
          acceptRatePct: 70,
        }}
      />
    );
    expect(screen.getByText('1 (10%)').className).toContain('text-destructive-strong');
    expect(screen.getByText('70%').className).toContain('text-destructive-strong');

    rerender(
      <AgentHealthCard
        health={{
          ...empty,
          runs: 10,
          modelRuns: 10,
          failedRuns: 0,
          failureRatePct: 0,
          acceptRatePct: 90,
        }}
      />
    );
    expect(screen.getByText('0 (0%)').className).not.toContain('text-destructive-strong');
    expect(screen.getByText('90%').className).not.toContain('text-destructive-strong');
  });

  it('labels known skip reasons and keeps unknown keys readable', () => {
    render(
      <AgentHealthCard
        health={{
          ...empty,
          runs: 3,
          skipReasons: [
            { key: 'trivial', count: 2 },
            { key: 'something_new', count: 1 },
          ],
        }}
      />
    );
    expect(screen.getByText('Thanks or greetings')).toBeTruthy();
    expect(screen.getByText('something_new')).toBeTruthy();
  });
});
