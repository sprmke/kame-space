import { describe, expect, it } from 'vitest';

import {
  extractPlaceholderKey,
  isKnownTemplatePlaceholderToken,
  highlightPlaceholdersInHtml,
  TEMPLATE_PLACEHOLDER_HIGHLIGHT_CLASS,
  TEMPLATE_PLACEHOLDER_HIGHLIGHT_CLASS_PREVIEW,
  TEMPLATE_PLACEHOLDER_HIGHLIGHT_CLASS_EDIT,
  TEMPLATE_PLACEHOLDER_TOKEN_PATTERN,
} from '@/features/dashboard/bookings/lib/templatePlaceholderTokens';

describe('extractPlaceholderKey', () => {
  it('reads the key and normalizes dashes', () => {
    expect(extractPlaceholderKey('{{guest-name}}')).toBe('guest_name');
  });

  it('rejects text that is not a single token', () => {
    expect(extractPlaceholderKey('hello {{guest_name}}')).toBeNull();
  });
});

describe('isKnownTemplatePlaceholderToken', () => {
  it('accepts any well-formed token when no keys are given', () => {
    expect(isKnownTemplatePlaceholderToken('{{anything}}')).toBe(true);
  });

  it('checks the key against the valid set', () => {
    const keys = new Set(['guest_name']);
    expect(isKnownTemplatePlaceholderToken('{{guest-name}}', keys)).toBe(true);
    expect(isKnownTemplatePlaceholderToken('{{unknown}}', keys)).toBe(false);
  });
});

describe('highlightPlaceholdersInHtml', () => {
  it('wraps known tokens and leaves unknown ones', () => {
    const html = highlightPlaceholdersInHtml(
      '<p>Hi {{guest_name}}, {{nope}}</p>',
      new Set(['guest_name'])
    );
    expect(html).toBe(
      `<p>Hi <mark class="${TEMPLATE_PLACEHOLDER_HIGHLIGHT_CLASS}">{{guest_name}}</mark>, {{nope}}</p>`
    );
  });
});

describe('TEMPLATE_PLACEHOLDER_TOKEN_PATTERN', () => {
  it('matches every token in a string', () => {
    expect('{{a}} and {{b}}'.match(TEMPLATE_PLACEHOLDER_TOKEN_PATTERN)).toEqual(['{{a}}', '{{b}}']);
  });
});

describe('TEMPLATE_PLACEHOLDER_HIGHLIGHT_CLASS_PREVIEW', () => {
  it('is defined', () => {
    expect(TEMPLATE_PLACEHOLDER_HIGHLIGHT_CLASS_PREVIEW).toBeDefined();
  });
});

describe('TEMPLATE_PLACEHOLDER_HIGHLIGHT_CLASS_EDIT', () => {
  it('is defined', () => {
    expect(TEMPLATE_PLACEHOLDER_HIGHLIGHT_CLASS_EDIT).toBeDefined();
  });
});
