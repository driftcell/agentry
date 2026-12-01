import type { ReactNode } from "react";

/** Shared page rhythm keeps content stationary during route view transitions. */
export function PageShell({ children }: { children: ReactNode }) {
  return <div className="space-y-5">{children}</div>;
}

export function PageHeader({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
      {children}
    </div>
  );
}

export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-base font-semibold tracking-tight text-ink">{children}</h1>;
}

export function PageHeaderActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}
