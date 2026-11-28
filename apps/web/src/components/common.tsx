import type { ButtonHTMLAttributes, ReactNode } from "react";

/** Big, touch-friendly surface card. */
export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <div className={`rounded-2xl border border-border bg-surface ${className}`}>{children}</div>
  );
}

type BtnVariant = "primary" | "neutral" | "danger" | "ghost";
const BTN: Record<BtnVariant, string> = {
  primary: "bg-brand text-white active:bg-brand-dim",
  neutral: "bg-surface-2 text-ink border border-border active:bg-surface",
  danger: "bg-danger text-white active:opacity-80",
  ghost: "bg-transparent text-ink-dim active:text-ink",
};

export function Button({
  variant = "neutral",
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant }) {
  return (
    <button
      {...rest}
      className={`min-h-12 rounded-xl px-5 text-base font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${BTN[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "ok" | "warn" | "danger" | "info" | "brand";
  children: ReactNode;
}) {
  const tones: Record<string, string> = {
    neutral: "bg-surface-2 text-ink-dim",
    ok: "bg-ok/15 text-ok",
    warn: "bg-warn/15 text-warn",
    danger: "bg-danger/15 text-danger",
    info: "bg-info/15 text-info",
    brand: "bg-brand/15 text-info",
  };
  return (
    <span className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-bold uppercase tracking-wide ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function Dot({ tone = "neutral" }: { tone?: "ok" | "warn" | "danger" | "neutral" }) {
  const c = { ok: "bg-ok", warn: "bg-warn", danger: "bg-danger", neutral: "bg-ink-dim" }[tone];
  return <span className={`inline-block h-2.5 w-2.5 rounded-full ${c}`} />;
}

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <span
      className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-ink-dim border-t-transparent ${className}`}
    />
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="grid place-items-center rounded-2xl border border-dashed border-border py-16 text-center">
      <div className="text-lg font-semibold text-ink">{title}</div>
      {hint && <div className="mt-1 max-w-md px-6 text-sm text-ink-dim">{hint}</div>}
    </div>
  );
}
