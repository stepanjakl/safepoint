import type { ReactNode } from 'react';

import { cx } from '@/lib/ui/cx';

export function SectionBand({
  title,
  meta,
  id,
  as: Heading = 'h3',
  className,
}: {
  title: string;
  meta?: ReactNode;
  id?: string;
  as?: 'h2' | 'h3' | 'h4';
  className?: string;
}) {
  return (
    <div
      className={cx(
        'rule-below bg-surface-inset flex min-h-8 items-center justify-between gap-4 px-4 py-1.5',
        className,
      )}
    >
      <Heading id={id} className="readout text-muted">
        {title}
      </Heading>
      {meta ? (
        <div className="readout text-muted text-right">{meta}</div>
      ) : null}
    </div>
  );
}
