import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AiSettingsUsageStat } from '@/features/dashboard/org/components/settings/AiSettingsChrome';

describe('AiSettingsUsageStat', () => {
  it('never cuts a value off with an ellipsis', () => {
    render(<AiSettingsUsageStat label="Today" value="1234 / 5000" />);

    expect(screen.getByText('1234 / 5000').classList).not.toContain('truncate');
  });
});
