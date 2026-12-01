import type { ReactNode } from 'react';

import { cx } from '@/lib/ui/cx';

import { NotchSnap } from './notch-snap';

export function Notch({
  children,
  className,
  side = 'right',
}: {
  children: ReactNode;
  className?: string;
  side?: 'left' | 'right';
}) {
  return (
    <div className={cx('notch', className)} data-side={side}>
      <span aria-hidden="true" className="notch-shape">
        <span className="notch-paint notch-face" />
        <span className="notch-at" data-k="1">
          <span className="notch-at" data-k="soft">
            <span className="notch-paint notch-lining" />
          </span>
          <span className="notch-at" data-k="2">
            <span className="notch-paint notch-under" />
            <span className="notch-paint notch-sheen" />
          </span>
        </span>
        <span className="notch-at" data-k="soft">
          <span className="notch-paint notch-edge notch-edge-soft" />
        </span>
        <span className="notch-at" data-k="solid">
          <span className="notch-paint notch-edge" />
        </span>
      </span>
      <NotchSnap />
      {children}
    </div>
  );
}
