import { describe, expect, it } from 'vitest';

import {
  applyDesignAiPreferencesToTokens,
  DESIGN_AI_SUGGESTIONS_PREVIEW_COUNT,
  posterArchetypeForDesignLayout,
} from '@/features/dashboard/marketing/lib/designAiGenerateOptions';

describe('applyDesignAiPreferencesToTokens', () => {
  it('applyDesignAiPreferencesToTokens is exported', () => {
    expect(typeof applyDesignAiPreferencesToTokens).toBe('function');
  });
});

describe('posterArchetypeForDesignLayout', () => {
  it('maps the picked split panel to the poster layout and Auto to none', () => {
    expect(posterArchetypeForDesignLayout('split-panel')).toBe('split-panel');
    expect(posterArchetypeForDesignLayout('centered-card')).toBe('info-card');
    expect(posterArchetypeForDesignLayout('auto')).toBeNull();
  });
});

describe('DESIGN_AI_SUGGESTIONS_PREVIEW_COUNT', () => {
  it('is defined', () => {
    expect(DESIGN_AI_SUGGESTIONS_PREVIEW_COUNT).toBeDefined();
  });
});
