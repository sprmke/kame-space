import { describe, expect, it } from 'vitest';

import type { SetupGuidePersistedState } from '@/features/dashboard/setup-guide/lib/setupGuideTypes';

import {
  readSetupGuidePersistedState,
  mergeSetupGuidePersistedState,
  setupGuidePatchFromWriteResult,
  nextSetupGuideAfterWrite,
  setupGuideSessionSnoozeKey,
  isSetupGuideSessionSnoozed,
  setSetupGuideSessionSnoozed,
} from '@/features/dashboard/setup-guide/lib/setupGuideState';
import { EMPTY_SETUP_GUIDE_STATE } from '@/features/dashboard/setup-guide/lib/setupGuideTypes';

describe('readSetupGuidePersistedState', () => {
  it('readSetupGuidePersistedState is exported', () => {
    expect(typeof readSetupGuidePersistedState).toBe('function');
  });
});

describe('mergeSetupGuidePersistedState', () => {
  it('merges a partial patch over the empty state', () => {
    expect(
      mergeSetupGuidePersistedState(EMPTY_SETUP_GUIDE_STATE, { dismissedAt: '2026-01-01' })
    ).toMatchObject({ dismissedAt: '2026-01-01', completedAt: null });
  });
});

describe('setupGuidePatchFromWriteResult', () => {
  it('returns an empty patch when the response has no setupGuide', () => {
    expect(setupGuidePatchFromWriteResult(undefined)).toEqual({});
    expect(setupGuidePatchFromWriteResult(null)).toEqual({});
    expect(setupGuidePatchFromWriteResult({})).toEqual({});
    expect(setupGuidePatchFromWriteResult({ setupGuide: [] })).toEqual({});
  });

  it('returns the setupGuide patch when present', () => {
    expect(
      setupGuidePatchFromWriteResult({ setupGuide: { dismissedAt: '2026-01-02T00:00:00.000Z' } })
    ).toEqual({ dismissedAt: '2026-01-02T00:00:00.000Z' });
  });

  it('survives a success response with no setupGuide payload', () => {
    const current: SetupGuidePersistedState = {
      version: 1,
      dismissedAt: '2026-01-01T00:00:00.000Z',
      completedAt: null,
      lastStepId: 'listing',
      skippedSteps: [],
      reviewedSteps: [],
    };
    expect(mergeSetupGuidePersistedState(current, undefined)).toEqual(current);
    expect(mergeSetupGuidePersistedState(current, null)).toEqual(current);
  });
});

describe('nextSetupGuideAfterWrite', () => {
  const current: SetupGuidePersistedState = {
    version: 1,
    dismissedAt: '2026-01-01T00:00:00.000Z',
    completedAt: null,
    lastStepId: 'listing',
    skippedSteps: [],
    reviewedSteps: ['profile'],
  };

  it('keeps the cached state when the response has no setupGuide', () => {
    expect(nextSetupGuideAfterWrite(current, undefined)).toEqual(current);
    expect(nextSetupGuideAfterWrite(current, {})).toEqual(current);
  });

  it('replaces the state from a valid setupGuide response', () => {
    const next = nextSetupGuideAfterWrite(current, {
      setupGuide: { completedAt: '2026-01-03T00:00:00.000Z' },
    });
    expect(next.completedAt).toBe('2026-01-03T00:00:00.000Z');
    expect(next.version).toBe(1);
  });
});

describe('setupGuideSessionSnoozeKey', () => {
  it('setupGuideSessionSnoozeKey is exported', () => {
    expect(typeof setupGuideSessionSnoozeKey).toBe('function');
  });
});

describe('isSetupGuideSessionSnoozed', () => {
  it('isSetupGuideSessionSnoozed is exported', () => {
    expect(typeof isSetupGuideSessionSnoozed).toBe('function');
  });
});

describe('setSetupGuideSessionSnoozed', () => {
  it('setSetupGuideSessionSnoozed is exported', () => {
    expect(typeof setSetupGuideSessionSnoozed).toBe('function');
  });
});
