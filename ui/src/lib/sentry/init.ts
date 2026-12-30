import {
  createRoutesFromChildren,
  matchRoutes,
  useLocation,
  useNavigationType,
} from 'react-router-dom';

import * as Sentry from '@sentry/react';

import { detectAnalyticsEnvironment, detectAppTrack, isLoopbackHost } from '@/lib/posthog/env';
import { scrubRecord, scrubUrl } from '@/lib/telemetry/scrub';

/**
 * Browser Sentry initialisation.
 *
 * Sentry owns faults; PostHog owns outcomes (see `docs/architecture/observability.md`).
 * Unset or malformed `VITE_SENTRY_DSN` disables the whole thing: telemetry must never be a
 * reason a page fails to boot.
 *
 * Kept in one module so the SDK is imported exactly once — the bundle budget is enforced
 * in the build, and a second static import would defeat the chunk plan.
 */

const dsn = ((import.meta.env.VITE_SENTRY_DSN as string | undefined) ?? '').trim();

export const isSentrySdkEnabled = Boolean(dsn);

/** True once `initSentry` has run, so call sites can skip building payloads. */
let initialised = false;

export function isSentryInitialised(): boolean {
  return initialised;
}

/**
 * Production samples 5%, preview 20%, local nothing. An explicit
 * `VITE_SENTRY_TRACES_SAMPLE_RATE` wins so a drill can raise it without a rebuild.
 *
 * Exported with injectable inputs so the policy is testable without booting the SDK.
 */
export function resolveTracesSampleRate(
  raw: string | undefined = import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE as string | undefined,
  environment: string = detectAnalyticsEnvironment()
): number {
  const trimmed = (raw ?? '').trim();
  if (trimmed) {
    const parsed = Number(trimmed);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) return parsed;
  }
  if (environment === 'production') return 0.05;
  if (environment === 'preview') return 0.2;
  return 0;
}

/** Only our own edge functions get trace headers. Never third parties, never PostHog. */
export function resolveTracePropagationTargets(
  functionsUrl: string | undefined = import.meta.env.VITE_SUPABASE_URL as string | undefined
): string[] {
  const trimmed = (functionsUrl ?? '').trim();
  if (!trimmed) return [];
  try {
    return [new URL(trimmed).origin + '/functions/v1'];
  } catch {
    return [];
  }
}

export function scrubBreadcrumb(breadcrumb: Sentry.Breadcrumb): Sentry.Breadcrumb | null {
  const data = breadcrumb.data;
  if (!data || typeof data !== 'object') return breadcrumb;
  const nextData: Record<string, unknown> = { ...data };
  if (typeof nextData.url === 'string') nextData.url = scrubUrl(nextData.url);
  if (typeof nextData.from === 'string') nextData.from = scrubUrl(nextData.from);
  if (typeof nextData.to === 'string') nextData.to = scrubUrl(nextData.to);
  return { ...breadcrumb, data: nextData };
}

export function scrubEvent(event: Sentry.ErrorEvent): Sentry.ErrorEvent {
  if (event.request?.url) event.request.url = scrubUrl(event.request.url);
  if (event.tags && typeof event.tags.url === 'string') event.tags.url = scrubUrl(event.tags.url);
  if (event.extra) event.extra = scrubRecord(event.extra as Record<string, unknown>);

  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs
      .map(scrubBreadcrumb)
      .filter((crumb): crumb is Sentry.Breadcrumb => crumb !== null);
  }

  return event;
}

/**
 * Rejections raised by the browser or by an extension, never by our code. Matched on the whole
 * message. Grow this list from real Sentry data only.
 */
const NOISE_REJECTIONS = [
  /^Database deleted by request of the user\.?$/i,
  /^Object Not Found Matching Id:\d+, MethodName:update, ParamCount:4$/,
];

/** `webkit-masked-url` is how Safari hides an extension's own URL. */
const EXTENSION_URL = /^((chrome|moz|safari|safari-web)-extension|webkit-masked-url):/i;

/** True only for a known browser or extension rejection with no file of ours in its stack. */
export function isNoiseRejection(reason: unknown): boolean {
  const { message, stack } =
    typeof reason === 'string'
      ? { message: reason, stack: '' }
      : ((reason ?? {}) as { message?: unknown; stack?: unknown });
  if (typeof message !== 'string' || !NOISE_REJECTIONS.some((p) => p.test(message))) return false;
  // Read from the raw stack: Sentry's parser strips frames named like its own functions.
  // Native and anonymous frames have no URL.
  const files = typeof stack === 'string' ? (stack.match(/[a-z-]+:\/\/\S+/gi) ?? []) : [];
  return files.every((file) => EXTENSION_URL.test(file));
}

/**
 * Stops known noise before the SDK sees it, so this must run before `Sentry.init`. Dropping it
 * later (`ignoreErrors`, `beforeSend`, an integration) is too late: the SDK has already marked
 * the error object as captured, and a later report of it by the app would send nothing.
 */
export function installNoiseRejectionFilter(): void {
  window.addEventListener('unhandledrejection', (event) => {
    if (isNoiseRejection(event.reason)) event.stopImmediatePropagation();
  });
}

export function initSentry(): void {
  if (!dsn || initialised) return;

  // A production build served from a developer machine (`vite preview`, Playwright) must
  // never post to the production project: `import.meta.env.DEV` is false there, but the
  // traffic is still test noise. Real hosts are never loopback.
  if (typeof window !== 'undefined' && isLoopbackHost(window.location.hostname)) return;

  try {
    installNoiseRejectionFilter();
    Sentry.init({
      dsn,
      release: (import.meta.env.VITE_APP_VERSION as string | undefined) ?? undefined,
      environment: detectAnalyticsEnvironment(),
      // `sendDefaultPii` was removed from the JS SDK options; PII is controlled by our own
      // scrub list (beforeSend / beforeBreadcrumb) plus `user.id` being the only identity
      // we ever set. See docs/architecture/observability.md.
      maxBreadcrumbs: 50,
      initialScope: {
        tags: { app_track: detectAppTrack(), runtime: 'browser' },
      },
      integrations: [
        // Route-aware: transactions are named by route pattern
        // (`/org/:orgSlug/property/:propertySlug/bookings`), never by slug. A raw pathname
        // would create one transaction per tenant and make latency unreadable.
        Sentry.reactRouterBrowserTracingIntegration({
          useLocation,
          useNavigationType,
          createRoutesFromChildren,
          matchRoutes,
        }),
        // Console breadcrumbs are not an option in SDK 11; DOM/fetch/history carry the
        // useful trail without capturing arbitrary console output.
        Sentry.breadcrumbsIntegration({ dom: true, fetch: true, history: true }),
        Sentry.dedupeIntegration(),
        Sentry.httpContextIntegration(),
      ],
      tracesSampleRate: resolveTracesSampleRate(),
      tracePropagationTargets: resolveTracePropagationTargets(),
      // Browser extensions throw constantly and nothing in them is ours to fix.
      denyUrls: [
        /^chrome-extension:/,
        /^moz-extension:/,
        /^safari-extension:/,
        /^safari-web-extension:/,
      ],
      // Deliberately small. Grow it from real data, not from guesses.
      ignoreErrors: [
        'ResizeObserver loop limit exceeded',
        'ResizeObserver loop completed with undelivered notifications',
        'Non-Error promise rejection captured with value: undefined',
      ],
      beforeSend: scrubEvent,
      beforeBreadcrumb: scrubBreadcrumb,
    });
    initialised = true;
  } catch {
    // telemetry must never break the app
  }
}
