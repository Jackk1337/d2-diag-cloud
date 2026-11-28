import { useApp } from "../state";
import { useLive } from "../live";
import { useCommand, useSessions } from "../hooks";
import { Badge, Button, Card, EmptyState, Spinner } from "../components/common";
import { useToast } from "../components/Toast";

function duration(s: { startedAt: number; endedAt?: number }): string {
  const end = s.endedAt ?? Date.now();
  const sec = Math.round((end - s.startedAt) / 1000);
  const m = Math.floor(sec / 60);
  return m > 0 ? `${m}m ${sec % 60}s` : `${sec}s`;
}

export function Logging() {
  const { backend, user } = useApp();
  const { snapshot, connection } = useLive();
  const { run, state } = useCommand();
  const sessions = useSessions();
  const toast = useToast();

  const recording = snapshot?.logging?.recording ?? false;
  const busy = state.status === "queued" || state.status === "acked" || state.status === "running";

  const toggle = async () => {
    const action = recording ? "stop_logging" : "start_logging";
    const r = await run(action);
    if (r.error) toast.error(r.error);
    else toast.ok(recording ? "Recording stopped" : "Recording started");
  };

  const download = async (sessionId: string | undefined) => {
    const s = sessions.find((x) => x.id === sessionId);
    if (!s || !user) return;
    const url = await backend.getLogDownloadUrl(user.uid, s);
    if (!url) {
      toast.info("No downloadable file for this session (demo mode).");
      return;
    }
    window.open(url, "_blank");
  };

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {recording ? (
              <span className="flex items-center gap-2 text-danger">
                <span className="pulse text-xl">⏺</span>
                <span className="font-bold">Recording…</span>
              </span>
            ) : (
              <span className="font-semibold text-ink-dim">Not recording</span>
            )}
          </div>
          <Button
            variant={recording ? "danger" : "primary"}
            disabled={busy || connection === "offline"}
            onClick={toggle}
          >
            {busy ? <Spinner /> : recording ? "Stop recording" : "Start recording"}
          </Button>
        </div>
        <p className="mt-3 text-sm text-ink-dim">
          Recording captures every raw K-line frame (timestamped) to a log the connector uploads
          when the session ends. Use it to diagnose intermittent faults or share a capture.
        </p>
      </Card>

      <Card className="p-4">
        <h2 className="mb-3 text-lg font-bold">Saved sessions</h2>
        {sessions.length === 0 ? (
          <EmptyState title="No sessions yet" hint="Start a recording to create your first session." />
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => (
              <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-2 px-3 py-2">
                <div>
                  <div className="text-sm font-semibold">{new Date(s.startedAt).toLocaleString()}</div>
                  <div className="text-xs text-ink-dim">
                    {s.module.toUpperCase()} · {duration(s)} {s.frameCount ? `· ${s.frameCount} frames` : ""}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={s.endedAt ? "neutral" : "danger"}>{s.endedAt ? "complete" : "live"}</Badge>
                  <Badge tone={s.mode === "live" ? "ok" : "warn"}>{s.mode}</Badge>
                  <Button variant="neutral" className="px-3" onClick={() => download(s.id)}>
                    Download
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
