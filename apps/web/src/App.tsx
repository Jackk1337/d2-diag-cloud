import { useApp } from "./state";
import { LiveProvider } from "./live";
import { ConnectProvider } from "./connect";
import { ToastProvider } from "./components/Toast";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { Shell } from "./components/Shell";
import { Spinner } from "./components/common";

export function App() {
  const { authReady } = useApp();

  return (
    <ErrorBoundary>
      <ToastProvider>
        {!authReady ? (
          <div className="grid h-full place-items-center text-ink-dim">
            <span className="flex items-center gap-2">
              <Spinner /> Starting…
            </span>
          </div>
        ) : (
          <LiveProvider>
            <ConnectProvider>
              <Shell />
            </ConnectProvider>
          </LiveProvider>
        )}
      </ToastProvider>
    </ErrorBoundary>
  );
}
