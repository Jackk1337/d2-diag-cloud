import { useState } from "react";
import { useApp } from "../state";
import { Button, Card } from "./common";
import { useToast } from "./Toast";

export function Login() {
  const { backend } = useApp();
  const toast = useToast();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "in") await backend.signIn(email, password);
      else await backend.signUp(email, password);
    } catch (err) {
      toast.error((err as Error).message || "Sign-in failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid h-full place-items-center p-6">
      <Card className="w-full max-w-sm p-7">
        <div className="mb-1 text-center text-3xl font-black tracking-tight">
          D2<span className="text-info">Diag</span>
        </div>
        <div className="mb-6 text-center text-sm text-ink-dim">Discovery 2 Td5 diagnostics</div>

        {backend.kind === "mock" && (
          <div className="mb-4 rounded-xl border border-info/30 bg-info/10 p-3 text-center text-xs text-info">
            Demo mode — any email &amp; password works.
          </div>
        )}

        <form onSubmit={submit} className="space-y-3">
          <input
            type="email"
            required
            autoComplete="email"
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-border bg-surface-2 px-4 py-3 text-base outline-none focus:border-brand"
          />
          <input
            type="password"
            required
            autoComplete={mode === "in" ? "current-password" : "new-password"}
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-xl border border-border bg-surface-2 px-4 py-3 text-base outline-none focus:border-brand"
          />
          <Button type="submit" variant="primary" className="w-full" disabled={busy}>
            {busy ? "Please wait…" : mode === "in" ? "Sign in" : "Create account"}
          </Button>
        </form>

        <button
          className="mt-4 w-full text-center text-sm text-ink-dim active:text-ink"
          onClick={() => setMode((m) => (m === "in" ? "up" : "in"))}
        >
          {mode === "in" ? "Need an account? Sign up" : "Have an account? Sign in"}
        </button>
      </Card>
    </div>
  );
}
