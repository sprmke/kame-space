import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { AUTONOMY_OPTIONS } from '@/features/dashboard/agents/lib/decisionLabels';

vi.mock('@/hooks/useMediaQuery', () => ({ useIsBelowLg: () => true }));

const { ChoicePicker } = await import('@/features/dashboard/agents/components/ChoicePicker');

describe('ChoicePicker below lg', () => {
  it('opens a bottom sheet and picks a mode', async () => {
    const onChange = vi.fn();
    render(
      <ChoicePicker
        id="agent-autonomy-test"
        label="Maintenance items from guest reports"
        value="suggest"
        options={AUTONOMY_OPTIONS}
        disabled={false}
        onChange={onChange}
      />
    );
    const trigger = screen.getByRole('button', { name: /Ask me/ });
    expect(trigger.className).toContain('min-h-[44px]');
    fireEvent.click(trigger);
    expect(
      await screen.findByRole('listbox', { name: 'Maintenance items from guest reports' })
    ).toBeTruthy();
    fireEvent.click(screen.getByText('Do it automatically'));
    expect(onChange).toHaveBeenCalledWith('auto');
  });
});
