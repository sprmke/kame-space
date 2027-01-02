import React from 'react';

import ReactDOM from 'react-dom/client';

import { createBrowserRouter, RouterProvider } from 'react-router-dom';

import { PostHogProvider } from '@posthog/react';

import { AppErrorBoundary } from '@/components/error/AppErrorBoundary';
import { RouteErrorFallback } from '@/components/error/RouteErrorFallback';
import { AppShell } from '@/components/routing/AppShell';
import { installChunkErrorRecovery, withChunkRecovery } from '@/lib/chunkReload';
import { markBoot } from '@/lib/perf/bootMarks';
import { bootstrapPostHogTelemetry } from '@/lib/posthog/bootstrapTelemetry';
import { posthog } from '@/lib/posthog/client';
import { installCspViolationReporter } from '@/lib/security/cspViolationReporter';
import { reactRootErrorHandlers } from '@/lib/sentry/capture';
import { initSentry } from '@/lib/sentry/init';
import { wrapRouterForSentry } from '@/lib/sentry/router';
import { installServiceWorkerErrorBridge } from '@/lib/sentry/swBridge';

import { ThemeProvider } from './components/theme/ThemeProvider';
import '@/lib/pwa/installPrompt'; // capture beforeinstallprompt early
import 'react-day-picker/dist/style.css';
import './index.css';

// First, so the mark is the earliest possible measurement of the session, and so
// an error thrown while the rest of the app boots is still reported.
markBoot('app:script-start');
// Before Sentry: its rejection handler must not see errors chunk recovery owns.
installChunkErrorRecovery();
initSentry();

bootstrapPostHogTelemetry();
installCspViolationReporter();
installServiceWorkerErrorBridge();
// Structured data is not needed for first paint, and importing it eagerly would pull the
// whole SEO schema module into the entry bundle.
void import('@/lib/seo/organizationJsonLd').then((module) => module.installOrganizationJsonLd());

/**
 * Data router (not `<BrowserRouter>`) so `useBlocker` works for the global
 * unsaved-changes guard. One splat route keeps `<Routes>` in `AppRoutes` as-is.
 * `errorElement` is required: createBrowserRouter catches route render errors
 * itself and does not bubble them to the outer `AppErrorBoundary`.
 */
const router = wrapRouterForSentry(createBrowserRouter)([
  { path: '*', element: <AppShell />, errorElement: <RouteErrorFallback /> },
]);

ReactDOM.createRoot(
  document.getElementById('root')!,
  withChunkRecovery(reactRootErrorHandlers())
).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <PostHogProvider client={posthog}>
        <ThemeProvider>
          <RouterProvider router={router} />
        </ThemeProvider>
      </PostHogProvider>
    </AppErrorBoundary>
  </React.StrictMode>
);
