import type { ReactNode } from 'react';

export function ThreadPage({
  label,
  eyebrow,
  title,
  primary = true,
  children,
}: {
  label?: string;
  eyebrow?: string;
  title?: string;
  primary?: boolean;
  children: ReactNode;
}) {
  return (
    <main
      id={primary ? 'main' : undefined}
      tabIndex={-1}
      className="thread-page mx-auto w-[min(100%,760px)] flex-1 px-6 pt-10 max-sm:px-4 max-sm:pt-7"
    >
      {title ? (
        <div className="mb-8 max-sm:mb-6">
          {eyebrow ? <p className="text-meta text-muted">{eyebrow}</p> : null}
          <h1 className="font-display text-display mt-1.5 [font-weight:550]">
            {title}
          </h1>
        </div>
      ) : label ? (
        <h1 className="sr-only">{label}</h1>
      ) : null}
      {children}
    </main>
  );
}

export { RequestBubble } from './request-bubble';

export function ResponseSection({ children }: { children: ReactNode }) {
  return <section aria-label="Safepoint response">{children}</section>;
}
