import { Component, type ErrorInfo, type ReactNode } from 'react';

import { RuntimeErrorFallback } from '@/components/error/RuntimeErrorFallback';
import { claimChunkError, resetAppShellAndReload } from '@/lib/chunkReload';
import { captureRenderError } from '@/lib/sentry/capture';

type Props = { children: ReactNode };
type State = { error: Error | null };

/**
 * Top-level render-error catch-all for trees outside the data router.
 * Route render errors inside `RouterProvider` use `RouteErrorFallback` instead.
 */
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[AppErrorBoundary]', error, info.componentStack);
    if (!claimChunkError(error)) captureRenderError(error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;

    return (
      <RuntimeErrorFallback
        error={this.state.error}
        onReload={() => {
          this.setState({ error: null });
          resetAppShellAndReload();
        }}
      />
    );
  }
}
