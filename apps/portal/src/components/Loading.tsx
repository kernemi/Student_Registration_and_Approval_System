import type { ReactNode } from 'react';

/** Shown while a stored session is being restored. */
export function LoadingScreen({ label = 'Loading…' }: { label?: string }) {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-3 p-8 text-slate-500"
      role="status"
    >
      <span
        className="h-4 w-4 animate-spin rounded-full border-2 border-slate-300 border-t-[#0D9488]"
        aria-hidden="true"
      />
      <span>{label}</span>
    </div>
  );
}

export type FullPageProps = { children: ReactNode };

export function CenteredPage({ children }: FullPageProps) {
  return <div className="flex min-h-screen items-center justify-center p-6">{children}</div>;
}

