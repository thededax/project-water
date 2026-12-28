import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.error('[ErrorBoundary]', error.name, error.message);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-[60vh] items-center justify-center p-6">
        <div className="w-full max-w-md rounded-lg border border-border-hair bg-surface p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-amber-soft text-amber-text">
            <AlertTriangle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-bold text-ink">Something went wrong</h1>
          <p className="mt-2 text-sm text-ink-muted">
            The screen hit an unexpected error. Reload to try again or return home.
          </p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="tap-target inline-flex flex-1 items-center justify-center gap-2 rounded-md bg-petrol px-4 py-2.5 text-sm font-semibold text-white hover:bg-petrol-dark"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reload Page
            </button>
            <a
              href="/"
              className="tap-target inline-flex flex-1 items-center justify-center rounded-md border border-border-input bg-surface px-4 py-2.5 text-sm font-semibold text-ink hover:bg-porcelain"
            >
              Return Home
            </a>
          </div>
        </div>
      </div>
    );
  }
}
