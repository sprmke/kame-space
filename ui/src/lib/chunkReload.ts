import type { ErrorInfo } from 'react';

import { captureError, type reactRootErrorHandlers } from '@/lib/sentry/capture';

import { PWA_VERSION_URL } from '@/pwa/shared';

/**
 * Recover from lazy chunks that no longer exist after a deploy: an open tab built on a
 * previous release requests old hashed `/assets/*` files.
 *
 * Two-stage recovery, because one reload is not always enough:
 *   1. `reload` — the normal case. Navigation is network-first, so the reload picks up
 *      the current `index.html` and its current chunks.
 *   2. `reset` — the tab is still on a worker built before that change (or the worker
 *      keeps answering with its old shell). Unregister it, then reload, so the browser
 *      fetches the current HTML from the network and registers a fresh worker.
 *   3. `give-up` — the failure survived both, so the new build itself is broken; stop
 *      looping and let the caller show its error UI.
 *
 * Reporting is deliberately quiet on the first two: they are the ordinary
 * stale-tab-after-deploy case, and a successful reload is the fix, not an incident.
 * Only a failure that survives recovery, or a route that cannot load while offline,
 * is worth a Sentry event.
 */

const STATE_KEY = 'kh-chunk-reload-at';
/** A failure after this long is a new incident, not the tail of the previous one. */
const RELOAD_WINDOW_MS = 30_000;

/** Identifies this document, so one failure reported twice does not count twice. */
const PAGE_ID = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const CHUNK_ERROR_PATTERNS = [
  /Failed to fetch dynamically imported module/i, // Chromium
  /dynamically imported module/i, // Chromium / Firefox wording variants
  /Importing a module script failed/i, // Safari
  /error loading dynamically imported module/i, // Firefox
  /is not a valid JavaScript MIME type/i, // HTML served for a missing chunk
  /MIME type of ["']?text\/html/i, // Chromium/Safari strict MIME check
  /Unable to preload CSS/i, // Vite CSS preload
  /does not provide an export named/i, // old + new chunks mixed after a deploy
  /Importing binding name/i, // same, Safari wording
  /Unexpected token ['"]?<['"]?$/, // HTML parsed as a module; JSON.parse adds more text
  /ChunkLoadError/i,
];

export function isChunkLoadError(error: unknown): boolean {
  const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error ?? '');
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

export type ChunkRecoveryState = {
  /** Document that triggered the last attempt. */
  pageId: string;
  /** Recovery attempts inside the current window, including the last one. */
  attempts: number;
  at: number;
};

export type ChunkRecoveryAction = 'reload' | 'reset' | 'give-up' | 'handled';

/**
 * Pure decision for one chunk-load failure. `handled` means this document already
 * triggered a recovery (Vite's `vite:preloadError` and the error boundary can both
 * report the same failed import) — do not escalate on our own echo.
 */
export function decideChunkRecovery(
  current: ChunkRecoveryState | null | undefined,
  now: number,
  pageId: string
): { action: ChunkRecoveryAction; state: ChunkRecoveryState } {
  const recent = current && now - current.at < RELOAD_WINDOW_MS ? current : null;
  if (recent && recent.pageId === pageId) return { action: 'handled', state: recent };

  const previous = recent?.attempts ?? 0;
  if (previous >= 2 && recent) return { action: 'give-up', state: recent };
  return {
    action: previous === 0 ? 'reload' : 'reset',
    state: { pageId, attempts: previous + 1, at: now },
  };
}

type ReloadDeps = {
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  now?: number;
  pageId?: string;
  /** Defaults to `navigator.onLine !== false`. */
  online?: boolean;
  reload?: () => void;
  /** Injectable for tests; unregisters stale workers, then reloads. */
  reset?: (reload: () => void) => void;
  /** The original browser error, from Vite's preloadError event or the error boundary. */
  cause?: unknown;
};

type ChunkFailureReport = {
  kind: 'offline' | 'give-up';
  cause: unknown;
  reference?: string;
};

/** Failures already reported, per document. This module is the only reporter for them. */
const failureReports = new Map<string, ChunkFailureReport[]>();

/** Errors recovery has taken over: it either reports them itself or is about to reload. */
const managedErrors = new WeakSet<object>();

/** The report filed for exactly this error; its ID goes on the crash screen. */
export function chunkFailureReport(
  error: unknown,
  pageId: string = PAGE_ID
): ChunkFailureReport | null {
  return failureReports.get(pageId)?.find((report) => report.cause === error) ?? null;
}

function failureText(cause: unknown): string {
  return `${String(cause)}\n${cause instanceof Error ? cause.stack : ''}`;
}

function reportChunkFailure(
  pageId: string,
  kind: ChunkFailureReport['kind'],
  cause: unknown,
  capture: () => string | undefined
): void {
  const reports = failureReports.get(pageId) ?? [];
  // Sentry's Dedupe drops a second event with the same message and stack but still returns an
  // ID for it, so such failures share the reference that was really sent.
  const filed =
    reports.find((report) => report.cause === cause) ??
    reports.find(
      (report) => report.kind === kind && failureText(report.cause) === failureText(cause)
    );
  const reference = filed ? filed.reference : capture();
  failureReports.set(pageId, [...reports, { kind, cause, reference }]);
}

/**
 * The one ownership check, made before anything captures an error: the error boundaries,
 * React's root handlers and the global rejection listener all ask it. True means recovery has
 * the error, so it is reloading or has filed the report, and the caller must not capture it.
 * Safe to call again for the same error.
 */
export function claimChunkError(error: unknown): boolean {
  const taken = typeof error === 'object' && error !== null && managedErrors.has(error);
  if (!taken && !isChunkLoadError(error)) return false;
  reloadForChunkError({ cause: error });
  return true;
}

/** React's root error handlers, minus the errors recovery owns. */
export function withChunkRecovery(
  handlers: ReturnType<typeof reactRootErrorHandlers>
): ReturnType<typeof reactRootErrorHandlers> {
  return Object.fromEntries(
    Object.entries(handlers).map(([name, handler]) => [
      name,
      (error: unknown, info: ErrorInfo) => {
        if (!claimChunkError(error)) handler(error, info);
      },
    ])
  );
}

function sessionStorageOrNull(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function readState(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null
): ChunkRecoveryState | null {
  try {
    const raw = storage?.getItem(STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ChunkRecoveryState>;
    if (typeof parsed?.at !== 'number' || typeof parsed?.attempts !== 'number') return null;
    return {
      pageId: typeof parsed.pageId === 'string' ? parsed.pageId : '',
      attempts: parsed.attempts,
      at: parsed.at,
    };
  } catch {
    return null;
  }
}

function writeState(
  storage: Pick<Storage, 'getItem' | 'setItem'> | null,
  state: ChunkRecoveryState
): void {
  try {
    storage?.setItem(STATE_KEY, JSON.stringify(state));
  } catch {
    // Storage blocked: recovery still runs, it just cannot count attempts.
  }
}

/**
 * A controlled service worker answers navigations from its own build, so a page whose
 * worker predates the network-first navigation fix would keep serving the same stale
 * shell after a reload. Unregistering first makes the next load go to the network; the
 * app registers a fresh worker on load. Pages without a worker reload immediately.
 *
 * Never unregister without proving the network is reachable: offline, or behind a
 * captive portal, an unregistered worker turns the reload into the browser's own
 * `chrome-error://` page instead of the cached shell.
 */
function unregisterThenReload(reload: () => void): void {
  const container = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker;
  if (!container?.controller || navigator.onLine === false) {
    reload();
    return;
  }
  void (async () => {
    if (!(await canReachNetwork())) {
      reload();
      return;
    }
    await container
      .getRegistrations()
      .then((registrations) => Promise.all(registrations.map((entry) => entry.unregister())))
      .catch(() => undefined);
    reload();
  })();
}

/** True when a tiny same-origin request actually completes (Wi-Fi can be up with no route). */
async function canReachNetwork(): Promise<boolean> {
  if (typeof fetch !== 'function') return false;
  try {
    const response = await fetch(`${PWA_VERSION_URL}?t=${Date.now()}`, {
      cache: 'no-store',
      credentials: 'same-origin',
      signal: AbortSignal.timeout(2500),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Recovers from a chunk-load failure. Returns false only when there is nothing to
 * recover (offline) or recovery has already been tried twice and failed — the caller
 * then shows its error UI.
 */
export function reloadForChunkError(deps: ReloadDeps = {}): boolean {
  const storage = deps.storage === undefined ? sessionStorageOrNull() : deps.storage;
  const now = deps.now ?? Date.now();
  const pageId = deps.pageId ?? PAGE_ID;
  const reload = deps.reload ?? (() => window.location.reload());
  const online = deps.online ?? (typeof navigator === 'undefined' || navigator.onLine !== false);

  const { cause } = deps;
  if (typeof cause === 'object' && cause !== null) managedErrors.add(cause);

  // Offline a reload cannot fetch the missing chunk, and the second stage would
  // unregister the worker that is serving the shell. Let the caller show its error UI.
  if (!online) {
    reportChunkFailure(pageId, 'offline', cause, () =>
      captureError(new Error('Chunk load failed while offline'), {
        level: 'warning',
        tags: { chunk_load: 'offline' },
        fingerprint: ['chunk_load', 'offline'],
      })
    );
    return false;
  }

  // A give-up lasts as long as the document: retrying would not change the outcome.
  const gaveUp = failureReports.get(pageId)?.some((report) => report.kind === 'give-up');
  const { action, state } = decideChunkRecovery(readState(storage), now, pageId);
  if (gaveUp || action === 'give-up') {
    reportChunkFailure(pageId, 'give-up', cause, () => {
      const giveUp = new Error(
        'Chunk load still failing after a reload and a worker reset'
      ) as Error & {
        cause?: unknown;
      };
      if (cause !== undefined) giveUp.cause = cause;
      return captureError(giveUp, {
        level: 'error',
        tags: { chunk_load: 'repeat_failure' },
        fingerprint: ['chunk_load', 'repeat_failure'],
      });
    });
    return false;
  }
  if (action === 'handled') return true;

  writeState(storage, state);
  if (action === 'reload') {
    reload();
    return true;
  }

  (deps.reset ?? unregisterThenReload)(reload);
  return true;
}

/**
 * Last-resort "Reload" from the crash screen: drop the worker (so the shell cannot be
 * stale) and reload. Falls back to a plain reload when offline or the network is
 * unreachable — unregistering there would replace the cached app with a browser error.
 */
export function resetAppShellAndReload(): void {
  unregisterThenReload(() => window.location.reload());
}

/**
 * Vite fires `vite:preloadError` when a dynamic import's preload fails. Without a
 * listener the rejection logs and the failed route surfaces as a render error —
 * i.e. the "Something went wrong" screen instead of recovery.
 */
export function installChunkErrorRecovery(): void {
  if (typeof window === 'undefined') return;
  window.addEventListener('vite:preloadError', (event) => {
    const payload = (event as Event & { payload?: unknown }).payload;
    reloadForChunkError({ cause: payload });
    // Cancelling resolves a failed JavaScript import to `undefined`, so never cancel one: it
    // must reject with the browser's error. A failed stylesheet is cancelled so Vite goes on
    // to load the JavaScript.
    const message = payload instanceof Error ? payload.message : String(payload ?? '');
    if (/Unable to preload CSS/i.test(message)) event.preventDefault();
  });
  // A background import nobody awaits (`void import(...)`) rejects globally.
  window.addEventListener('unhandledrejection', (event) => {
    if (claimChunkError(event.reason)) event.stopImmediatePropagation();
  });
}
