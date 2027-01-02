import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PlannerModal } from '@/features/dashboard/marketing/components/planner/PlannerModal';
import {
  resetMarketingRenderGate,
  whenMarketingRendersAllowed,
} from '@/features/dashboard/marketing/lib/marketingRenderGate';

vi.mock('@/features/dashboard/marketing/components/planner/PlannerHome', () => ({
  PlannerHome: () => null,
}));

describe('PlannerModal', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetMarketingRenderGate();
  });
  afterEach(() => {
    resetMarketingRenderGate();
    vi.useRealTimers();
  });

  it('holds background marketing renders while open and lets them resume after close', async () => {
    vi.advanceTimersByTime(5000);
    const { rerender } = render(<PlannerModal open onOpenChange={() => {}} />);

    let allowed = false;
    void whenMarketingRendersAllowed().then(() => {
      allowed = true;
    });
    await vi.advanceTimersByTimeAsync(5000);
    expect(allowed).toBe(false);

    rerender(<PlannerModal open={false} onOpenChange={() => {}} />);
    await vi.advanceTimersByTimeAsync(1200);
    expect(allowed).toBe(true);
  });
});
