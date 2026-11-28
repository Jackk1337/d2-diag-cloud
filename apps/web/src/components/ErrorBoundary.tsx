import { Component, type ErrorInfo, type ReactNode } from "react";
import { Button } from "./common";

interface State {
  error: Error | null;
}

/** Global error boundary so a render crash shows a recoverable screen, not a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }
  override componentDidCatch(error: Error, info: ErrorInfo) {
    // eslint-disable-next-line no-console
    console.error("UI crash:", error, info.componentStack);
  }

  override render() {
    if (this.state.error) {
      return (
        <div className="grid h-full place-items-center p-6">
          <div className="max-w-md rounded-2xl border border-danger/40 bg-danger/10 p-6 text-center">
            <div className="text-xl font-bold text-danger">Something went wrong</div>
            <p className="mt-2 text-sm text-ink-dim">{this.state.error.message}</p>
            <div className="mt-5 flex justify-center gap-3">
              <Button variant="neutral" onClick={() => this.setState({ error: null })}>
                Try again
              </Button>
              <Button variant="primary" onClick={() => location.reload()}>
                Reload app
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
