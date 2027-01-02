import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const idb = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
  clear: vi.fn(),
  createStore: vi.fn(() => ({})),
}));
const captureError = vi.hoisted(() => vi.fn());

vi.mock('idb-keyval', () => idb);
vi.mock('@/lib/sentry/capture', () => ({ captureError }));

const refusal = Object.assign(new Error('Database deleted by request of the user'), {
  name: 'UnknownError',
});

async function renderDraftFromFreshModule(onRestore = vi.fn(), onRestoreFiles = vi.fn()) {
  const { useOfflineFormDraft } = await import('@/hooks/useOfflineFormDraft');
  return renderHook(
    ({ guestName }) =>
      useOfflineFormDraft({
        key: 'parking:test',
        values: { guestName },
        files: {},
        onRestore,
        onRestoreFiles,
      }),
    { initialProps: { guestName: '' } }
  );
}

const settle = () => act(() => vi.advanceTimersByTimeAsync(1000));

const reportedSteps = () => captureError.mock.calls.map(([, options]) => options.tags.draft_step);

beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  idb.get.mockReset().mockResolvedValue(undefined);
  idb.set.mockReset().mockResolvedValue(undefined);
  idb.del.mockReset().mockResolvedValue(undefined);
  captureError.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('useOfflineFormDraft when the browser refuses storage', () => {
  it('reports a failed save once, without form values', async () => {
    idb.set.mockRejectedValue(refusal);
    const { rerender } = await renderDraftFromFreshModule();
    await settle();
    rerender({ guestName: 'Seed Guest' });
    await settle();

    expect(captureError).toHaveBeenCalledTimes(1);
    expect(captureError).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Offline draft save failed', cause: refusal }),
      {
        level: 'warning',
        tags: { feature: 'offline-form-draft', draft_step: 'save' },
        fingerprint: ['offline-form-draft', 'save'],
      }
    );
  });

  it('gives each step its own error when the browser hands them one', async () => {
    idb.get.mockRejectedValue(refusal);
    idb.set.mockRejectedValue(refusal);
    await renderDraftFromFreshModule();
    await settle();

    const errors = captureError.mock.calls.map(([error]) => error);
    expect(reportedSteps().sort()).toEqual(['restore', 'save']);
    expect(new Set([refusal, ...errors]).size).toBe(3);
  });

  it('reports a failed restore', async () => {
    idb.get.mockRejectedValue(refusal);
    const onRestore = vi.fn();
    await renderDraftFromFreshModule(onRestore);
    await settle();

    expect(onRestore).not.toHaveBeenCalled();
    expect(reportedSteps()).toEqual(['restore']);
  });

  it('reports a failed clear', async () => {
    idb.del.mockRejectedValue(refusal);
    const { result } = await renderDraftFromFreshModule();
    act(() => result.current.clear());
    await settle();

    expect(reportedSteps()).toEqual(['clear']);
  });

  it('still restores files when reading the text values fails', async () => {
    const files = { orcr: null };
    idb.get
      .mockRejectedValueOnce(refusal)
      .mockResolvedValueOnce({ savedAt: Date.now(), values: files });
    const onRestore = vi.fn();
    const onRestoreFiles = vi.fn();
    await renderDraftFromFreshModule(onRestore, onRestoreFiles);
    await settle();

    expect(onRestore).not.toHaveBeenCalled();
    expect(onRestoreFiles).toHaveBeenCalledWith(files, expect.any(Number));
    expect(reportedSteps()).toEqual(['restore']);
  });

  it('still restores files when dropping an expired draft fails', async () => {
    const files = { orcr: null };
    idb.get
      .mockResolvedValueOnce({ savedAt: 0, values: {} })
      .mockResolvedValueOnce({ savedAt: Date.now(), values: files });
    idb.del.mockRejectedValue(refusal);
    const onRestoreFiles = vi.fn();
    await renderDraftFromFreshModule(vi.fn(), onRestoreFiles);
    await settle();

    expect(onRestoreFiles).toHaveBeenCalledWith(files, expect.any(Number));
    expect(reportedSteps()).toEqual(['clear']);
  });

  it('does not report an error from onRestore as a storage failure', async () => {
    const appError = new Error('restore callback broke');
    const escaped: unknown[] = [];
    const runnerListeners = process.listeners('unhandledRejection');
    process.removeAllListeners('unhandledRejection');
    process.on('unhandledRejection', (reason) => escaped.push(reason));
    try {
      idb.get.mockResolvedValue({ savedAt: Date.now(), values: {} });
      await renderDraftFromFreshModule(
        vi.fn(() => {
          throw appError;
        })
      );
      await settle();
    } finally {
      process.removeAllListeners('unhandledRejection');
      for (const listener of runnerListeners) process.on('unhandledRejection', listener);
    }

    expect(escaped).toEqual([appError]);
    expect(captureError).not.toHaveBeenCalled();
  });

  it('keeps clear() from throwing when IndexedDB is missing altogether', async () => {
    // idb-keyval opens the database lazily, so without `indexedDB` the calls throw
    // synchronously instead of rejecting.
    const missing = () => {
      throw new ReferenceError('indexedDB is not defined');
    };
    idb.get.mockImplementation(missing);
    idb.set.mockImplementation(missing);
    idb.del.mockImplementation(missing);
    const { result } = await renderDraftFromFreshModule();
    await settle();

    expect(() => act(() => result.current.clear())).not.toThrow();
    await settle();
    expect(reportedSteps().sort()).toEqual(['clear', 'restore', 'save']);
  });
});
