import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button, Card } from './ui';

interface State {
  error: Error | null;
}

/** Top-level fallback so an unexpected render error offers recovery instead of a blank screen. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-md items-center justify-center px-4">
        <Card className="w-full text-center">
          <h1 className="text-xl font-bold">Something went wrong</h1>
          <p className="mt-2 text-sm text-muted">
            Your logged data is saved locally and in Firestore. Reload the app to continue.
          </p>
          <p className="mt-3 rounded-xl bg-surface-2/60 p-3 font-mono text-xs text-muted break-words">
            {this.state.error.message || 'Unexpected error'}
          </p>
          <div className="mt-4 flex flex-col gap-2">
            <Button block onClick={() => window.location.reload()}>
              Reload app
            </Button>
            <Button variant="secondary" block onClick={() => this.setState({ error: null })}>
              Try again
            </Button>
          </div>
        </Card>
      </main>
    );
  }
}
