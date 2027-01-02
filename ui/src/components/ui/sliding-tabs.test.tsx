import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SlidingTabs, SlidingTabsList, SlidingTabsTrigger } from '@/components/ui/sliding-tabs';

function Tabs({ value, keys }: { value?: string; keys: string[] }) {
  return (
    <SlidingTabs value={value} defaultValue="members">
      <SlidingTabsList aria-label="Team sections">
        {keys.map((key) => (
          <SlidingTabsTrigger key={key} value={key}>
            {key}
          </SlidingTabsTrigger>
        ))}
      </SlidingTabsList>
    </SlidingTabs>
  );
}

const tabStops = () =>
  screen
    .getAllByRole('tab')
    .filter((tab) => tab.tabIndex === 0)
    .map((tab) => tab.textContent);

describe('SlidingTabs keyboard access', () => {
  it('puts only the selected tab in the tab order and moves with the arrow keys', () => {
    render(<Tabs keys={['members', 'invitations', 'permissions']} />);
    expect(tabStops()).toEqual(['members']);
    screen.getByText('members').focus();
    fireEvent.keyDown(screen.getByText('members'), { key: 'ArrowRight' });
    expect(document.activeElement?.textContent).toBe('invitations');
    expect(tabStops()).toEqual(['invitations']);
  });

  it('stays reachable when the selected tab is no longer rendered', () => {
    const { rerender } = render(
      <Tabs value="invitations" keys={['members', 'invitations', 'permissions']} />
    );
    rerender(<Tabs value="invitations" keys={['members', 'permissions']} />);
    expect(tabStops()).toEqual(['members']);
  });
});
