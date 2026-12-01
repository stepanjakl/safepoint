'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

import { cx } from '@/lib/ui/cx';

export function Fold({
  open,
  id,
  divider,
  className,
  children,
}: {
  open: boolean;
  id?: string;
  divider?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const fold = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const outer = fold.current;
    const inner = body.current;
    if (!outer || !inner) return;
    const observer = new ResizeObserver(() =>
      outer.style.setProperty('--fold-height', String(inner.offsetHeight)),
    );
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);
  return (
    <div
      ref={fold}
      id={id}
      className="fold"
      data-open={open || undefined}
      data-divider={divider || undefined}
      inert={!open}
    >
      <div className="fold-clip">
        <div ref={body} className={cx('fold-body', className)}>
          {children}
        </div>
      </div>
    </div>
  );
}
