import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { RichTextDisplay } from '@/features/dashboard/bookings/components/property-templates/RichTextDisplay';

vi.mock('@tiptap/core', () => {
  throw new Error('RichTextDisplay must not load @tiptap/core');
});
vi.mock('@tiptap/pm/state', () => {
  throw new Error('RichTextDisplay must not load @tiptap/pm');
});
vi.mock('@tiptap/pm/view', () => {
  throw new Error('RichTextDisplay must not load @tiptap/pm');
});

describe('RichTextDisplay', () => {
  it('highlights known placeholders without loading the editor library guest chat must not pull in', () => {
    const { container } = render(
      <RichTextDisplay
        content="<p>Hi {{guest_name}}, {{nope}}</p>"
        validPlaceholderKeys={new Set(['guest_name'])}
      />
    );

    expect(container.querySelector('mark.template-token-highlight')?.textContent).toBe(
      '{{guest_name}}'
    );
    expect(container.querySelectorAll('mark')).toHaveLength(1);
    expect(container.textContent).toContain('{{nope}}');
  });
});
