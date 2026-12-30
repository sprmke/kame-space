import { useEffect, useMemo } from 'react';

import { isRouteErrorResponse, useRouteError } from 'react-router-dom';

import { RuntimeErrorFallback } from '@/components/error/RuntimeErrorFallback';
import { claimChunkError, resetAppShellAndReload } from '@/lib/chunkReload';
import { captureRenderError } from '@/lib/sentry/capture';

function toError(error: unknown): Error {
  if (error instanceof Error) return error;
  if (isRouteErrorResponse(error)) {
    return new Error(`${error.status} ${error.statusText}`);
  }
  return new Error(typeof error === 'string' ? error : 'Unknown route error');
}

/**
 * React Router data-router crash UI. Render errors inside `RouterProvider` are
 * caught by the route `errorElement`, not by an outer React error boundary —
 * without this, users see RR's default "Unexpected Application Error!" page.
 */
export function RouteErrorFallback() {
  const routeError = useRouteError();
  const error = useMemo(() => toError(routeError), [routeError]);

  useEffect(() => {
    console.error('[RouteErrorFallback]', error);
    if (claimChunkError(error)) return;
    // A 404 is a user outcome, not a fault. The router already renders its own page for
    // it, and paging on every bad link trains people to ignore alerts.
    const isNotFound = isRouteErrorResponse(routeError) && routeError.status === 404;
    if (!isNotFound) captureRenderError(error, null);
  }, [error, routeError]);

  return (
    <RuntimeErrorFallback
      error={error}
      onReload={() => {
        resetAppShellAndReload();
      }}
    />
  );
}
