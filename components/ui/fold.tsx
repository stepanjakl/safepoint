'use client';

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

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
  const measured = useRef(false);
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  useLayoutEffect(() => {
    if (!open && !measured.current) return;
    const outer = fold.current;
    const inner = body.current;
    if (!outer || !inner) return;
    measured.current = true;
    outer.style.setProperty('--fold-height', String(inner.offsetHeight));
  }, [open]);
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
          {mounted ? children : null}
        </div>
      </div>
    </div>
  );
}
