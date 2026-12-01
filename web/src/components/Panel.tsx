import type { ReactNode } from "react";

export function PanelStack({ children }: { children: ReactNode }) {
  return <div className="space-y-4">{children}</div>;
}

export function PanelToolbar({ children }: { children: ReactNode }) {
  return <div className="flex justify-end">{children}</div>;
}
