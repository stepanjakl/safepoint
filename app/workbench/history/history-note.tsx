import type { ReactNode } from 'react';

export function HistoryNote({
  made,
  children,
}: {
  made: string;
  children: ReactNode;
}) {
  return (
    <aside
      aria-label="About this page"
      className="enclosure text-meta text-muted grid max-w-3xl gap-1 p-4"
    >
      <p>
        <span className="text-primary font-medium">History.</span> {children}
      </p>
      <p>
        Made {made}. Preserved as it was, not maintained: it may drift from the
        product it came from, and what it calls current is not.
      </p>
    </aside>
  );
}
